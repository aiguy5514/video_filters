import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
} from 'mediabunny';
import type { EditorState, FaceAnchors, VideoMetadata } from '../types/editor';
import { getOutputDimensions, renderFrame } from './compositor';
import { FaceAnchorTracker, smoothAnchors } from './faceTracker';
import { SceneAnalyzer, isAdaptiveLayoutMode, type SceneStats } from './sceneAnalyzer';

export type ExportEngineKind = 'webcodecs-mp4' | 'mediarecorder';

export interface ExportProgress {
  phase: 'preparing' | 'encoding' | 'audio' | 'finalizing' | 'done';
  progress: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  engine: ExportEngineKind;
  etaSeconds: number | null;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  engine: ExportEngineKind;
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
  fps: number;
  frameCount: number;
}

export function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function makeOutputName(originalName: string, ext: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').replace(/[^\w\-]+/g, '_') || 'video';
  return `${base}-frame2x2.${ext}`;
}

async function acquireWakeLock(): Promise<WakeLockSentinel | null> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> };
    };
    if (nav.wakeLock) {
      return await nav.wakeLock.request('screen');
    }
  } catch {
    // Ignore when Wake Lock is unsupported or denied
  }
  return null;
}

export async function exportVideo(
  videoMeta: VideoMetadata,
  state: EditorState,
  lockedAnchors: FaceAnchors,
  tracker: FaceAnchorTracker | null,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal,
  targetFpsOverride?: number,
): Promise<ExportResult> {
  const { width, height } = getOutputDimensions(
    state.layout.aspectRatio,
    videoMeta.width,
    videoMeta.height,
    state.exportResolution,
  );
  const fps = Math.max(15, Math.min(60, Math.round(targetFpsOverride ?? videoMeta.fps ?? 30)));
  const mobile = isLikelyMobileDevice();
  const bitrate =
    state.exportResolution === '1080p'
      ? mobile
        ? 6_000_000
        : 8_000_000
      : mobile
        ? 3_600_000
        : 4_500_000;

  const wakeLock = await acquireWakeLock();
  try {
    // PRIMARY PATH: Mediabunny true sequential packet demux -> WebCodecs VideoDecoder
    // -> Canvas renderFrame() -> WebCodecs VideoEncoder -> MP4 mux (+ lossless audio passthrough!).
    // Zero <video> seeking, zero stale/duplicated frames, exact original timestamps, 10x+ faster on phones!
    if (typeof VideoDecoder !== 'undefined' && typeof VideoEncoder !== 'undefined') {
      const accelAttempts: Array<'no-preference' | 'prefer-software'> = [
        'no-preference',
        'prefer-software',
      ];
      let lastErr: unknown = null;

      for (let attempt = 0; attempt < accelAttempts.length; attempt++) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        const accel = accelAttempts[attempt];
        try {
          return await exportWithMediabunny({
            videoMeta,
            state,
            lockedAnchors,
            tracker,
            width,
            height,
            fps,
            bitrate,
            hardwareAcceleration: accel,
            onProgress,
            signal,
          });
        } catch (err) {
          if (signal.aborted) throw err;
          lastErr = err;
          console.warn(
            `[Exporter] Mediabunny export failed/stalled with hardwareAcceleration='${accel}', trying next mode:`,
            err,
          );
        }
      }
      console.warn('[Exporter] Falling back to MediaRecorder after Mediabunny attempts failed:', lastErr);
    }

    return await exportWithMediaRecorder({
      videoMeta,
      state,
      lockedAnchors,
      tracker,
      width,
      height,
      fps,
      onProgress,
      signal,
    });
  } finally {
    wakeLock?.release().catch(() => {});
  }
}

interface InternalExportArgs {
  videoMeta: VideoMetadata;
  state: EditorState;
  lockedAnchors: FaceAnchors;
  tracker: FaceAnchorTracker | null;
  width: number;
  height: number;
  fps: number;
  bitrate?: number;
  hardwareAcceleration?: 'no-preference' | 'prefer-hardware' | 'prefer-software';
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}

async function exportWithMediabunny(args: InternalExportArgs): Promise<ExportResult> {
  const {
    videoMeta,
    state,
    lockedAnchors,
    tracker,
    width,
    height,
    fps,
    bitrate = 5_000_000,
    hardwareAcceleration = 'no-preference',
    onProgress,
    signal,
  } = args;
  const duration = Math.max(0.1, videoMeta.duration);
  const estimatedFrames = Math.max(1, Math.round(duration * fps));

  onProgress({
    phase: 'preparing',
    progress: 0,
    currentFrame: 0,
    totalFrames: estimatedFrames,
    engine: 'webcodecs-mp4',
    etaSeconds: null,
  });

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(videoMeta.file),
  });

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target,
  });

  // Reusable offscreen source & destination canvases (zero per-frame allocations)
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = Math.max(2, videoMeta.width);
  srcCanvas.height = Math.max(2, videoMeta.height);
  const srcCtx = srcCanvas.getContext('2d', { alpha: false, willReadFrequently: false });

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d', { alpha: false, willReadFrequently: false });

  if (!srcCtx || !outCtx) {
    throw new Error('Could not acquire 2D canvas context for export.');
  }

  let currentAnchors: FaceAnchors = { ...lockedAnchors };
  let currentSceneStats: SceneStats | null = null;
  const sceneAnalyzer = isAdaptiveLayoutMode(state.layout.layoutMode) ? new SceneAnalyzer() : null;
  let framesProcessed = 0;
  let lastTrackTime = -1;
  let startWall = performance.now();
  let lastActivityMs = performance.now();
  const useLiveSmooth =
    state.tracking.enabled && state.tracking.mode === 'smooth' && tracker?.isLoaded();

  const conversion = await Conversion.init({
    input,
    output,
    video: {
      codec: 'avc',
      bitrate,
      frameRate: fps,
      hardwareAcceleration,
      processedWidth: width,
      processedHeight: height,
      allowRotationMetadata: false,
      forceTranscode: true,
      process: async (sample) => {
        lastActivityMs = performance.now();
        const sw = Math.max(2, Math.round(sample.displayWidth || videoMeta.width));
        const sh = Math.max(2, Math.round(sample.displayHeight || videoMeta.height));

        if (srcCanvas.width !== sw || srcCanvas.height !== sh) {
          srcCanvas.width = sw;
          srcCanvas.height = sh;
        }
        sample.draw(srcCtx, 0, 0, sw, sh);

        const timeSec = Math.max(0, sample.timestamp);
        if (useLiveSmooth && tracker && (lastTrackTime < 0 || timeSec - lastTrackTime >= 0.08)) {
          lastTrackTime = timeSec;
          const detected = tracker.detectFrame(srcCanvas, timeSec);
          if (detected) {
            currentAnchors = smoothAnchors(currentAnchors, detected, state.tracking.smoothing);
          }
        }

        if (sceneAnalyzer) {
          currentSceneStats = sceneAnalyzer.analyze(srcCanvas, sw, sh, currentAnchors, timeSec);
        }

        renderFrame(
          outCtx,
          srcCanvas,
          sw,
          sh,
          state,
          currentAnchors,
          width,
          height,
          { timeSec, sceneStats: currentSceneStats },
        );

        framesProcessed += 1;

        // Periodically yield to mobile event loop/GC so GPU textures drain cleanly
        // and prevent Android MediaCodec surface-pool deadlocks around frame ~300.
        if (framesProcessed % 16 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }

        // Push live frame progress smoothly (Mediabunny's onProgress can batch on mobile)
        const frac = Math.max(0, Math.min(0.99, timeSec / duration));
        const elapsedSec = (performance.now() - startWall) / 1000;
        const eta = frac > 0.04 ? (elapsedSec / frac) * (1 - frac) : null;
        onProgress({
          phase: 'encoding',
          progress: frac,
          currentFrame: framesProcessed,
          totalFrames: Math.max(framesProcessed, estimatedFrames),
          engine: 'webcodecs-mp4',
          etaSeconds: eta,
        });

        return outCanvas;
      },
    },
  });

  if (!conversion.isValid) {
    const reasons = conversion.discardedTracks.map((d) => `${d.track.type}: ${d.reason}`).join('; ');
    throw new Error(`Mediabunny conversion cannot process this file (${reasons || 'invalid config'}).`);
  }

  startWall = performance.now();
  lastActivityMs = performance.now();
  conversion.onProgress = (progress) => {
    lastActivityMs = performance.now();
    const clamped = Math.max(0, Math.min(1, progress));
    const elapsedSec = (performance.now() - startWall) / 1000;
    const eta = clamped > 0.04 ? (elapsedSec / clamped) * (1 - clamped) : null;
    onProgress({
      phase: clamped >= 0.99 ? 'finalizing' : 'encoding',
      progress: clamped,
      currentFrame: framesProcessed,
      totalFrames: Math.max(framesProcessed, estimatedFrames),
      engine: 'webcodecs-mp4',
      etaSeconds: eta,
    });
  };

  let stalled = false;
  const onAbort = () => {
    void conversion.cancel();
  };
  signal.addEventListener('abort', onAbort, { once: true });

  // Anti-deadlock watchdog: if a mobile hardware encoder hangs with zero progress for 10s,
  // cancel cleanly so the caller retries automatically with software encoding.
  const watchdogId = window.setInterval(() => {
    if (performance.now() - lastActivityMs > 10_000) {
      stalled = true;
      void conversion.cancel();
    }
  }, 1500);

  try {
    await conversion.execute();
    if (signal.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }
    if (stalled) {
      throw new Error(`Encoder stalled at frame ${framesProcessed}/${estimatedFrames} (${hardwareAcceleration})`);
    }

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('Export produced an empty MP4 buffer.');
    }

    const blob = new Blob([buffer], { type: 'video/mp4' });
    const hasOutputAudio = output.tracks.some((t) => t.type === 'audio');
    const actualFps = Math.max(1, Math.round(framesProcessed / Math.max(0.1, duration)));

    onProgress({
      phase: 'done',
      progress: 1,
      currentFrame: framesProcessed,
      totalFrames: framesProcessed,
      engine: 'webcodecs-mp4',
      etaSeconds: 0,
    });

    return {
      blob,
      filename: makeOutputName(videoMeta.name, 'mp4'),
      mimeType: 'video/mp4',
      engine: 'webcodecs-mp4',
      width,
      height,
      durationSec: duration,
      hasAudio: hasOutputAudio,
      fps: actualFps,
      frameCount: framesProcessed,
    };
  } finally {
    window.clearInterval(watchdogId);
    signal.removeEventListener('abort', onAbort);
    input.dispose();
  }
}

async function createFallbackVideoElement(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.src = url;
  video.muted = false;
  video.volume = 1;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';
  video.style.position = 'fixed';
  video.style.left = '0';
  video.style.top = '0';
  video.style.width = '2px';
  video.style.height = '2px';
  video.style.opacity = '0.001';
  video.style.pointerEvents = 'none';
  video.style.zIndex = '-1';
  document.body.appendChild(video);

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
      clearTimeout(timer);
    };
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      video.remove();
      reject(new Error('Failed to load video for export.'));
    };
    const timer = window.setTimeout(onReady, 5000);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
    video.load();
  });

  return video;
}

async function exportWithMediaRecorder(args: InternalExportArgs): Promise<ExportResult> {
  const { videoMeta, state, lockedAnchors, tracker, width, height, fps, onProgress, signal } = args;
  const duration = Math.max(0.1, videoMeta.duration);
  const totalFrames = Math.max(1, Math.floor(duration * fps));

  const hiddenVideo = await createFallbackVideoElement(videoMeta.url);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false });
  if (!ctx) {
    hiddenVideo.remove();
    throw new Error('Could not acquire 2D canvas context for export.');
  }

  const canvasStream = canvas.captureStream(0);
  const videoTrack = canvasStream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack & {
    requestFrame?: () => void;
  };
  const supportsManualPush = typeof videoTrack?.requestFrame === 'function';
  const streamForRecorder = supportsManualPush ? canvasStream : canvas.captureStream(fps);
  const combinedStream = new MediaStream();
  streamForRecorder.getVideoTracks().forEach((t) => combinedStream.addTrack(t));

  let audioCtx: AudioContext | null = null;
  let capturedAudio = false;
  if (videoMeta.hasAudio) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx();
      const sourceNode = audioCtx.createMediaElementSource(hiddenVideo);
      const destNode = audioCtx.createMediaStreamDestination();
      sourceNode.connect(destNode);
      destNode.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
      capturedAudio = destNode.stream.getAudioTracks().length > 0;
    } catch {
      hiddenVideo.muted = true;
    }
  } else {
    hiddenVideo.muted = true;
  }

  const mimeCandidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
    '';

  const recorder = new MediaRecorder(
    combinedStream,
    selectedMime
      ? {
          mimeType: selectedMime,
          videoBitsPerSecond: state.exportResolution === '1080p' ? 6_000_000 : 3_800_000,
        }
      : undefined,
  );
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let rafId = 0;
  let rvfcId: number | null = null;
  let currentAnchors = { ...lockedAnchors };
  let currentSceneStats: SceneStats | null = null;
  const sceneAnalyzer = isAdaptiveLayoutMode(state.layout.layoutMode) ? new SceneAnalyzer() : null;
  let lastTrackTime = 0;
  let framesPushed = 0;
  const startWall = performance.now();
  const useLiveSmooth = state.tracking.enabled && state.tracking.mode === 'smooth' && tracker?.isLoaded();
  const vWithRvfc = hiddenVideo as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime || 'video/webm' }));
    };
    recorder.onerror = (ev) => reject(ev);
  });

  const cancelLoops = () => {
    cancelAnimationFrame(rafId);
    if (rvfcId !== null && vWithRvfc.cancelVideoFrameCallback) {
      try {
        vWithRvfc.cancelVideoFrameCallback(rvfcId);
      } catch {
        // ignore
      }
      rvfcId = null;
    }
  };

  const onAbort = () => {
    cancelLoops();
    hiddenVideo.pause();
    if (recorder.state !== 'inactive') recorder.stop();
  };
  signal.addEventListener('abort', onAbort, { once: true });

  const renderOneAndPush = () => {
    if (signal.aborted) return;
    const t = hiddenVideo.currentTime;

    if (useLiveSmooth && tracker && performance.now() - lastTrackTime > 120) {
      lastTrackTime = performance.now();
      const sample = tracker.detectFrame(hiddenVideo, t);
      if (sample) {
        currentAnchors = smoothAnchors(currentAnchors, sample, state.tracking.smoothing);
      }
    }

    if (sceneAnalyzer) {
      currentSceneStats = sceneAnalyzer.analyze(
        hiddenVideo,
        videoMeta.width,
        videoMeta.height,
        currentAnchors,
        t,
      );
    }

    renderFrame(
      ctx,
      hiddenVideo,
      videoMeta.width,
      videoMeta.height,
      state,
      currentAnchors,
      width,
      height,
      { timeSec: t, sceneStats: currentSceneStats },
    );
    if (supportsManualPush) {
      videoTrack.requestFrame?.();
    }
    framesPushed += 1;

    const frac = Math.min(1, t / duration);
    const elapsed = (performance.now() - startWall) / 1000;
    const eta = frac > 0.05 ? (elapsed / frac) * (1 - frac) : null;
    onProgress({
      phase: 'encoding',
      progress: frac * 0.96,
      currentFrame: Math.min(totalFrames, framesPushed),
      totalFrames,
      engine: 'mediarecorder',
      etaSeconds: eta,
    });
  };

  try {
    hiddenVideo.currentTime = 0;
    recorder.start(250);
    await hiddenVideo.play();

    if (typeof vWithRvfc.requestVideoFrameCallback === 'function') {
      const onVideoFrame = () => {
        if (signal.aborted) return;
        renderOneAndPush();
        if (!hiddenVideo.ended && !hiddenVideo.paused && hiddenVideo.currentTime < duration - 0.01) {
          rvfcId = vWithRvfc.requestVideoFrameCallback!(onVideoFrame);
        } else if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };
      rvfcId = vWithRvfc.requestVideoFrameCallback(onVideoFrame);
    } else {
      const drawLoop = () => {
        if (signal.aborted) return;
        renderOneAndPush();
        if (!hiddenVideo.ended && !hiddenVideo.paused && hiddenVideo.currentTime < duration - 0.01) {
          rafId = requestAnimationFrame(drawLoop);
        } else if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };
      rafId = requestAnimationFrame(drawLoop);
    }

    const blob = await stopped;
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');

    const isMp4 = (selectedMime || '').includes('mp4');
    onProgress({
      phase: 'done',
      progress: 1,
      currentFrame: totalFrames,
      totalFrames,
      engine: 'mediarecorder',
      etaSeconds: 0,
    });

    return {
      blob,
      filename: makeOutputName(videoMeta.name, isMp4 ? 'mp4' : 'webm'),
      mimeType: isMp4 ? 'video/mp4' : 'video/webm',
      engine: 'mediarecorder',
      width,
      height,
      durationSec: duration,
      hasAudio: capturedAudio,
      fps: Math.max(1, Math.round(framesPushed / Math.max(0.1, duration))),
      frameCount: framesPushed,
    };
  } finally {
    signal.removeEventListener('abort', onAbort);
    cancelLoops();
    try {
      hiddenVideo.pause();
      hiddenVideo.src = '';
      hiddenVideo.load();
      hiddenVideo.remove();
    } catch {
      // ignore
    }
    audioCtx?.close().catch(() => {});
  }
}
