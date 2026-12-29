import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { EditorState, FaceAnchors, VideoMetadata } from '../types/editor';
import { getOutputDimensions, renderFrame } from './compositor';
import { FaceAnchorTracker, smoothAnchors } from './faceTracker';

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

/**
 * Probes H.264 encoder configs preferring hardware acceleration on mobile so encoding
 * does not stall or drop frames on phone GPUs.
 */
async function findSupportedVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;

  const candidates = [
    'avc1.4d0028', // Main L4.0 (broadest mobile HW support)
    'avc1.640028', // High L4.0
    'avc1.420028', // Baseline L4.0
    'avc1.640033', // High L5.1
    'avc1.42001f', // Baseline L3.1
  ];
  const accelModes: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];

  for (const hardwareAcceleration of accelModes) {
    for (const codec of candidates) {
      try {
        // Use latencyMode: 'realtime' so mobile hardware H.264 encoders emit I/P frames only
        // (zero B-frame reordering, strictly monotonic PTS=DTS -> prevents slow-mo/stutter playback!)
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          latencyMode: 'realtime',
          hardwareAcceleration,
        };
        const support = await VideoEncoder.isConfigSupported(cfg);
        if (support.supported) {
          return cfg;
        }
      } catch {
        // Try next profile
      }
    }
  }
  return null;
}

async function findSupportedAudioConfig(
  sampleRate: number,
  channels: number,
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  const targetRate = sampleRate === 48000 ? 48000 : 44100;
  const numChannels = Math.min(2, Math.max(1, channels));
  try {
    const cfg: AudioEncoderConfig = {
      codec: 'mp4a.40.2',
      sampleRate: targetRate,
      numberOfChannels: numChannels,
      bitrate: numChannels === 2 ? 128_000 : 96_000,
    };
    const support = await AudioEncoder.isConfigSupported(cfg);
    return support.supported ? cfg : null;
  } catch {
    return null;
  }
}

async function decodeVideoAudio(
  file: File,
  targetSampleRate: number,
): Promise<AudioBuffer | null> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx({ sampleRate: targetSampleRate });
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      return decoded;
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return null;
  }
}

async function waitForEncoderDrain(encoder: VideoEncoder, maxQueue = 3): Promise<void> {
  while (encoder.encodeQueueSize > maxQueue) {
    await new Promise((r) => setTimeout(r, 4));
  }
}

/**
 * Waits for the browser to both finish seeking AND commit the decoded frame onto the video
 * surface so drawImage() never reads a stale/duplicate frame on iOS Safari or Android Chrome.
 */
async function seekVideoForExport(
  video: HTMLVideoElement,
  timeSec: number,
  signal: AbortSignal,
): Promise<void> {
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0.1;
  const clamped = Math.max(0, Math.min(Math.max(0, duration - 0.001), timeSec));

  if (Math.abs(video.currentTime - clamped) >= 0.002 || video.readyState < 2) {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        video.removeEventListener('seeked', onSeeked);
        signal.removeEventListener('abort', onAbort);
        clearTimeout(timer);
      };
      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onSeeked = () => finish();
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new DOMException('Export cancelled', 'AbortError'));
      };

      // Generous 4000ms ceiling so slow mobile H.264/HEVC GOP seeks NEVER time out early
      // and accidentally draw the previous frame twice.
      const timer = window.setTimeout(finish, 4000);
      video.addEventListener('seeked', onSeeked, { once: true });
      signal.addEventListener('abort', onAbort, { once: true });
      video.currentTime = clamped;
    });
  }

  // Wait until decoded frame buffer is ready on mobile decoders
  if (video.readyState < 2) {
    await new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener('canplay', done);
        clearTimeout(t);
        resolve();
      };
      const t = window.setTimeout(done, 1500);
      video.addEventListener('canplay', done, { once: true });
    });
  }

  // Yield one paint cycle so mobile hardware decoders commit the newly seeked frame
  // without stalling 90ms+ per frame waiting for paused requestVideoFrameCallback.
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(fallbackTimer);
      resolve();
    };
    const fallbackTimer = window.setTimeout(finish, 24);
    requestAnimationFrame(() => finish());
  });
}

/**
 * Attaches the hidden export <video> to the DOM offscreen (required on iOS Safari and Android
 * Chrome so the browser does not throttle/skip decoded video frames).
 */
async function createExportVideoElement(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';
  // Keep inside viewport (opacity ~0) so mobile Chrome/Safari never throttle decoding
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

function destroyExportVideoElement(video: HTMLVideoElement): void {
  try {
    video.pause();
    video.src = '';
    video.load();
    video.remove();
  } catch {
    // ignore cleanup errors
  }
}

export async function isWebCodecsExportAvailable(
  width: number,
  height: number,
  fps: number,
): Promise<boolean> {
  const cfg = await findSupportedVideoConfig(width, height, fps, 6_000_000);
  return cfg !== null && typeof VideoFrame !== 'undefined';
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
  const rawFps = targetFpsOverride ?? videoMeta.fps ?? 30;
  const fps = Math.max(15, Math.min(60, Math.round(rawFps)));
  const mobile = isLikelyMobileDevice();
  const bitrate =
    state.exportResolution === '1080p'
      ? mobile
        ? 6_500_000
        : 8_000_000
      : mobile
        ? 3_800_000
        : 4_500_000;

  const wakeLock = await acquireWakeLock();
  try {
    const videoConfig = await findSupportedVideoConfig(width, height, fps, bitrate);

    if (videoConfig && typeof VideoFrame !== 'undefined') {
      try {
        return await exportWithWebCodecs({
          videoMeta,
          state,
          lockedAnchors,
          tracker,
          width,
          height,
          fps,
          videoConfig,
          onProgress,
          signal,
        });
      } catch (err) {
        if (signal.aborted) throw err;
        console.warn('[Exporter] WebCodecs path failed, falling back to MediaRecorder:', err);
      }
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
  videoConfig?: VideoEncoderConfig;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}

async function exportWithWebCodecs(args: InternalExportArgs): Promise<ExportResult> {
  const { videoMeta, state, lockedAnchors, tracker, width, height, fps, videoConfig, onProgress, signal } = args;
  const duration = Math.max(0.1, videoMeta.duration);
  const totalFrames = Math.max(1, Math.floor(duration * fps));
  const maxQueue = isLikelyMobileDevice() ? 2 : 4;

  onProgress({
    phase: 'preparing',
    progress: 0,
    currentFrame: 0,
    totalFrames,
    engine: 'webcodecs-mp4',
    etaSeconds: null,
  });

  const hiddenVideo = await createExportVideoElement(videoMeta.url);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false });
  if (!ctx) {
    destroyExportVideoElement(hiddenVideo);
    throw new Error('Could not acquire 2D canvas context for export.');
  }

  // Prepare audio (optional)
  let audioBuffer: AudioBuffer | null = null;
  let audioConfig: AudioEncoderConfig | null = null;
  if (videoMeta.hasAudio) {
    const decoded = await decodeVideoAudio(videoMeta.file, 44100);
    if (decoded && decoded.numberOfChannels > 0) {
      audioConfig = await findSupportedAudioConfig(decoded.sampleRate, decoded.numberOfChannels);
      if (audioConfig) {
        audioBuffer = decoded;
      }
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    ...(audioBuffer && audioConfig
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: audioConfig.numberOfChannels,
            sampleRate: audioConfig.sampleRate,
          },
        }
      : {}),
    firstTimestampBehavior: 'offset',
    fastStart: 'in-memory',
  });

  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encoderError = e instanceof Error ? e : new Error(String(e));
    },
  });
  videoEncoder.configure(videoConfig!);

  let audioEncoder: AudioEncoder | null = null;
  if (audioBuffer && audioConfig) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => {
        console.warn('[Exporter] Audio encoder error:', e);
      },
    });
    audioEncoder.configure(audioConfig);
  }

  try {
    const startWall = performance.now();
    let currentAnchors: FaceAnchors = { ...lockedAnchors };
    const useLiveSmooth = state.tracking.enabled && state.tracking.mode === 'smooth' && tracker?.isLoaded();

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (encoderError) throw encoderError;

      const timeSec = Math.min(duration - 0.001, i / fps);
      await seekVideoForExport(hiddenVideo, timeSec, signal);

      if (useLiveSmooth && tracker) {
        const sample = tracker.detectFrame(hiddenVideo, timeSec);
        if (sample) {
          currentAnchors = smoothAnchors(currentAnchors, sample, state.tracking.smoothing);
        }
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
        { timeSec },
      );

      // Exact non-drifting integer microsecond timestamps
      const timestampUs = Math.round((i * 1_000_000) / fps);
      const nextTimestampUs = Math.round(((i + 1) * 1_000_000) / fps);
      const durationUs = Math.max(1, nextTimestampUs - timestampUs);
      const frame = new VideoFrame(canvas, { timestamp: timestampUs, duration: durationUs });

      videoEncoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();

      await waitForEncoderDrain(videoEncoder, maxQueue);

      const elapsedSec = (performance.now() - startWall) / 1000;
      const doneFraction = (i + 1) / totalFrames;
      const eta = doneFraction > 0.03 ? (elapsedSec / doneFraction) * (1 - doneFraction) : null;

      onProgress({
        phase: 'encoding',
        progress: doneFraction * (audioEncoder ? 0.88 : 0.96),
        currentFrame: i + 1,
        totalFrames,
        engine: 'webcodecs-mp4',
        etaSeconds: eta,
      });
    }

    await videoEncoder.flush();

    // Encode audio track
    if (audioEncoder && audioBuffer && audioConfig) {
      onProgress({
        phase: 'audio',
        progress: 0.9,
        currentFrame: totalFrames,
        totalFrames,
        engine: 'webcodecs-mp4',
        etaSeconds: 1,
      });

      const sampleRate = audioBuffer.sampleRate;
      const channels = audioConfig.numberOfChannels;
      const totalSamples = audioBuffer.length;
      const chunkSize = 1024;

      const chData: Float32Array[] = [];
      for (let c = 0; c < channels; c++) {
        chData.push(audioBuffer.getChannelData(Math.min(c, audioBuffer.numberOfChannels - 1)));
      }

      for (let offset = 0; offset < totalSamples; offset += chunkSize) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        const frames = Math.min(chunkSize, totalSamples - offset);
        const planar = new Float32Array(frames * channels);
        for (let c = 0; c < channels; c++) {
          planar.set(chData[c].subarray(offset, offset + frames), c * frames);
        }

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: channels,
          timestamp: Math.round((offset * 1_000_000) / sampleRate),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        if (audioEncoder.encodeQueueSize > 24) {
          await new Promise((r) => setTimeout(r, 2));
        }
      }
      await audioEncoder.flush();
    }

    onProgress({
      phase: 'finalizing',
      progress: 0.98,
      currentFrame: totalFrames,
      totalFrames,
      engine: 'webcodecs-mp4',
      etaSeconds: 0,
    });

    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' });

    onProgress({
      phase: 'done',
      progress: 1,
      currentFrame: totalFrames,
      totalFrames,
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
      hasAudio: Boolean(audioBuffer && audioConfig),
      fps,
      frameCount: totalFrames,
    };
  } finally {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // ignore
    }
    destroyExportVideoElement(hiddenVideo);
  }
}

async function exportWithMediaRecorder(args: InternalExportArgs): Promise<ExportResult> {
  const { videoMeta, state, lockedAnchors, tracker, width, height, fps, onProgress, signal } = args;
  const duration = Math.max(0.1, videoMeta.duration);
  const totalFrames = Math.max(1, Math.floor(duration * fps));

  const hiddenVideo = await createExportVideoElement(videoMeta.url);
  hiddenVideo.muted = false;
  hiddenVideo.volume = 1;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false });
  if (!ctx) {
    destroyExportVideoElement(hiddenVideo);
    throw new Error('Could not acquire 2D canvas context for export.');
  }

  // Use manual frame pushing (`captureStream(0)`) so MediaRecorder ONLY captures freshly
  // decoded & composited frames instead of stuttering on a blind wall-clock timer.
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
          videoBitsPerSecond: state.exportResolution === '1080p' ? 6_500_000 : 4_000_000,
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

    renderFrame(
      ctx,
      hiddenVideo,
      videoMeta.width,
      videoMeta.height,
      state,
      currentAnchors,
      width,
      height,
      { timeSec: t },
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
      fps: Math.round(framesPushed / Math.max(0.1, duration)),
      frameCount: framesPushed,
    };
  } finally {
    signal.removeEventListener('abort', onAbort);
    cancelLoops();
    destroyExportVideoElement(hiddenVideo);
    audioCtx?.close().catch(() => {});
  }
}
