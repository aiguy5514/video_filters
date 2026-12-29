import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { EditorState, FaceAnchors, VideoMetadata } from '../types/editor';
import { getOutputDimensions, renderFrame } from './compositor';
import { FaceAnchorTracker, seekVideo, smoothAnchors } from './faceTracker';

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
}

function makeOutputName(originalName: string, ext: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').replace(/[^\w\-]+/g, '_') || 'video';
  return `${base}-frame2x2.${ext}`;
}

async function findSupportedVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;

  const candidates = [
    'avc1.640028', // High L4.0
    'avc1.640033', // High L5.1
    'avc1.4d0028', // Main L4.0
    'avc1.420028', // Baseline L4.0
    'avc1.42001f', // Baseline L3.1
  ];

  for (const codec of candidates) {
    try {
      const cfg: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: 'quality',
      };
      const support = await VideoEncoder.isConfigSupported(cfg);
      if (support.supported) {
        return cfg;
      }
    } catch {
      // Try next codec profile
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
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

async function waitForEncoderDrain(encoder: VideoEncoder, maxQueue = 8): Promise<void> {
  while (encoder.encodeQueueSize > maxQueue) {
    await new Promise((r) => setTimeout(r, 4));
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
): Promise<ExportResult> {
  const { width, height } = getOutputDimensions(
    state.layout.aspectRatio,
    videoMeta.width,
    videoMeta.height,
    state.exportResolution,
  );
  const fps = Math.max(15, Math.min(60, Math.round(videoMeta.fps || 30)));
  const bitrate = state.exportResolution === '1080p' ? 8_000_000 : 4_500_000;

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

  return exportWithMediaRecorder({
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

async function createHiddenVideo(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed to load video for export.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
    video.load();
  });

  return video;
}

async function exportWithWebCodecs(args: InternalExportArgs): Promise<ExportResult> {
  const { videoMeta, state, lockedAnchors, tracker, width, height, fps, videoConfig, onProgress, signal } = args;
  const duration = Math.max(0.1, videoMeta.duration);
  const totalFrames = Math.max(1, Math.floor(duration * fps));

  onProgress({
    phase: 'preparing',
    progress: 0,
    currentFrame: 0,
    totalFrames,
    engine: 'webcodecs-mp4',
    etaSeconds: null,
  });

  const hiddenVideo = await createHiddenVideo(videoMeta.url);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not acquire 2D canvas context for export.');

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
      await seekVideo(hiddenVideo, timeSec);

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

      const timestampUs = Math.round((i / fps) * 1_000_000);
      const durationUs = Math.round(1_000_000 / fps);
      const frame = new VideoFrame(canvas, { timestamp: timestampUs, duration: durationUs });

      videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();

      await waitForEncoderDrain(videoEncoder, 8);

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
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        if (audioEncoder.encodeQueueSize > 32) {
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
    hiddenVideo.src = '';
    hiddenVideo.load();
  }
}

async function exportWithMediaRecorder(args: InternalExportArgs): Promise<ExportResult> {
  const { videoMeta, state, lockedAnchors, tracker, width, height, fps, onProgress, signal } = args;
  const duration = Math.max(0.1, videoMeta.duration);
  const totalFrames = Math.max(1, Math.floor(duration * fps));

  const hiddenVideo = await createHiddenVideo(videoMeta.url);
  hiddenVideo.muted = false;
  hiddenVideo.volume = 1;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not acquire 2D canvas context for export.');

  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream();
  canvasStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));

  // Route video audio into MediaRecorder without playing aloud if possible
  let audioCtx: AudioContext | null = null;
  let capturedAudio = false;
  if (videoMeta.hasAudio) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    selectedMime ? { mimeType: selectedMime, videoBitsPerSecond: 6_000_000 } : undefined,
  );
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let rafId = 0;
  let currentAnchors = { ...lockedAnchors };
  let lastTrackTime = 0;
  const startWall = performance.now();
  const useLiveSmooth = state.tracking.enabled && state.tracking.mode === 'smooth' && tracker?.isLoaded();

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime || 'video/webm' }));
    };
    recorder.onerror = (ev) => reject(ev);
  });

  const onAbort = () => {
    cancelAnimationFrame(rafId);
    hiddenVideo.pause();
    if (recorder.state !== 'inactive') recorder.stop();
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    hiddenVideo.currentTime = 0;
    recorder.start(100);
    await hiddenVideo.play();

    const drawLoop = () => {
      if (signal.aborted) return;
      const t = hiddenVideo.currentTime;

      if (useLiveSmooth && tracker && performance.now() - lastTrackTime > 60) {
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

      const frac = Math.min(1, t / duration);
      const elapsed = (performance.now() - startWall) / 1000;
      const eta = frac > 0.05 ? (elapsed / frac) * (1 - frac) : null;
      onProgress({
        phase: 'encoding',
        progress: frac * 0.96,
        currentFrame: Math.min(totalFrames, Math.round(frac * totalFrames)),
        totalFrames,
        engine: 'mediarecorder',
        etaSeconds: eta,
      });

      if (!hiddenVideo.ended && !hiddenVideo.paused && t < duration - 0.01) {
        rafId = requestAnimationFrame(drawLoop);
      } else if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
    rafId = requestAnimationFrame(drawLoop);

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
    };
  } finally {
    signal.removeEventListener('abort', onAbort);
    cancelAnimationFrame(rafId);
    hiddenVideo.pause();
    hiddenVideo.src = '';
    hiddenVideo.load();
    audioCtx?.close().catch(() => {});
  }
}
