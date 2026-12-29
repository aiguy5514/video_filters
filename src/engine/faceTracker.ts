import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceAnchors } from '../types/editor';
import { DEFAULT_FALLBACK_ANCHORS } from '../presets/frame2x2';

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const MODEL_CDN =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

function avgPoints(
  landmarks: Array<{ x: number; y: number }>,
  indices: number[],
): { x: number; y: number } {
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (const idx of indices) {
    const pt = landmarks[idx];
    if (pt) {
      sx += pt.x;
      sy += pt.y;
      count += 1;
    }
  }
  if (count === 0) return { x: 0.5, y: 0.5 };
  return { x: sx / count, y: sy / count };
}

function clamp01(value: number): number {
  return Math.max(0.02, Math.min(0.98, value));
}

export class FaceAnchorTracker {
  private landmarker: FaceLandmarker | null = null;
  private initPromise: Promise<boolean> | null = null;
  private lastTimestampMs = 0;
  private failed = false;

  async ensureLoaded(): Promise<boolean> {
    if (this.landmarker) return true;
    if (this.failed) return false;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        try {
          this.landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_CDN,
              delegate: 'GPU',
            },
            runningMode: 'IMAGE',
            numFaces: 1,
            minFaceDetectionConfidence: 0.45,
            minFacePresenceConfidence: 0.45,
          });
        } catch {
          // Fallback to CPU delegate when WebGL GPU delegate isn't available
          this.landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_CDN,
              delegate: 'CPU',
            },
            runningMode: 'IMAGE',
            numFaces: 1,
            minFaceDetectionConfidence: 0.45,
            minFacePresenceConfidence: 0.45,
          });
        }
        return true;
      } catch (err) {
        console.warn('[FaceAnchorTracker] Unable to load MediaPipe model, using manual fallback.', err);
        this.failed = true;
        return false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  isLoaded(): boolean {
    return this.landmarker !== null;
  }

  hasFailed(): boolean {
    return this.failed;
  }

  detectFrame(
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    sampledAtSec: number,
  ): FaceAnchors | null {
    if (!this.landmarker) return null;

    // Ensure non-zero video frame
    if (source instanceof HTMLVideoElement && source.readyState < 2) {
      return null;
    }

    try {
      const nowMs = Math.max(this.lastTimestampMs + 1, performance.now());
      this.lastTimestampMs = nowMs;
      const result = this.landmarker.detect(source);
      const landmarks = result.faceLandmarks?.[0];
      if (!landmarks || landmarks.length < 300) {
        return null;
      }

      // Lips center: upper inner (13), lower inner (14), left corner (61), right corner (291),
      // upper outer (0), lower outer (17)
      const lips = avgPoints(landmarks, [0, 13, 14, 17, 61, 291]);

      // Close-up face anchor (BR quadrant): blend of eyes (33, 263), nose tip (1), and mouth (13, 14)
      // shifted slightly down-right toward nose/right-eye triangle for a balanced portrait macro
      const noseTip = landmarks[1];
      const forehead = landmarks[10];
      const chin = landmarks[152];
      const leftCheek = avgPoints(landmarks, [117, 50, 123, 205]);
      const rightCheek = avgPoints(landmarks, [346, 280, 352, 425]);

      const leftEyeCenter = avgPoints(landmarks, [33, 133, 159, 145]);
      const rightEyeCenter = avgPoints(landmarks, [362, 263, 386, 374]);
      const rawFaceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
      const faceHeight = Math.max(0.18, Math.min(0.95, rawFaceHeight));

      // Center eyes slightly above eye corners so brows & eyelids sit comfortably inside narrow strips
      const eyesMid = {
        x: (leftEyeCenter.x + rightEyeCenter.x) / 2,
        y: (leftEyeCenter.y + rightEyeCenter.y) / 2 - faceHeight * 0.045,
      };
      // Center nose on bridge-to-tip midpoint (avoids bleeding onto upper lip)
      const noseCenter = avgPoints(landmarks, [6, 197, 195, 5, 4]);

      const faceCenter = {
        x: eyesMid.x * 0.25 + noseTip.x * 0.55 + lips.x * 0.2,
        y: eyesMid.y * 0.30 + noseTip.y * 0.42 + lips.y * 0.28,
      };

      return {
        detected: true,
        lips: { x: clamp01(lips.x), y: clamp01(lips.y) },
        face: { x: clamp01(faceCenter.x), y: clamp01(faceCenter.y) },
        eyes: { x: clamp01(eyesMid.x), y: clamp01(eyesMid.y) },
        nose: { x: clamp01(noseCenter.x), y: clamp01(noseCenter.y) },
        leftCheek: { x: clamp01(leftCheek.x), y: clamp01(leftCheek.y) },
        rightCheek: { x: clamp01(rightCheek.x), y: clamp01(rightCheek.y) },
        leftEye: { x: clamp01(leftEyeCenter.x), y: clamp01(leftEyeCenter.y) },
        rightEye: { x: clamp01(rightEyeCenter.x), y: clamp01(rightEyeCenter.y) },
        faceHeight,
        sampledAt: sampledAtSec,
      };
    } catch (err) {
      console.warn('[FaceAnchorTracker] Detection error on frame:', err);
      return null;
    }
  }

  /**
   * Scans a few evenly-spaced timestamps (or starts from preferredTime) to lock onto the first clear face.
   */
  async detectBestLockedFrame(
    video: HTMLVideoElement,
    preferredTime?: number,
  ): Promise<FaceAnchors> {
    const ok = await this.ensureLoaded();
    if (!ok) {
      return { ...DEFAULT_FALLBACK_ANCHORS };
    }

    const originalTime = video.currentTime;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

    // 1. Try preferred/current frame first (no seek needed if it's already currentTime)
    const startTime = preferredTime ?? originalTime;
    const candidateTimes = [startTime];
    if (duration > 0.5) {
      for (const frac of [0.05, 0.2, 0.35, 0.5, 0.7]) {
        const t = Math.min(duration - 0.05, duration * frac);
        if (Math.abs(t - startTime) > 0.25) {
          candidateTimes.push(t);
        }
      }
    }

    const wasPaused = video.paused;
    if (!wasPaused) video.pause();

    let found: FaceAnchors | null = null;
    for (const t of candidateTimes) {
      if (Math.abs(video.currentTime - t) > 0.04) {
        await seekVideo(video, t);
      }
      const detected = this.detectFrame(video, t);
      if (detected) {
        found = detected;
        break;
      }
    }

    if (Math.abs(video.currentTime - originalTime) > 0.04) {
      await seekVideo(video, originalTime);
    }

    if (!wasPaused) {
      video.play().catch(() => {});
    }

    return found ?? { ...DEFAULT_FALLBACK_ANCHORS };
  }

  dispose(): void {
    try {
      this.landmarker?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.landmarker = null;
    this.initPromise = null;
  }
}

export function smoothAnchors(
  prev: FaceAnchors,
  next: FaceAnchors,
  alpha: number,
): FaceAnchors {
  if (!prev.detected) return next;
  const a = Math.max(0.05, Math.min(1, alpha));
  const lerpPt = (
    p: { x: number; y: number } | undefined,
    n: { x: number; y: number } | undefined,
  ) => (p && n ? { x: p.x + (n.x - p.x) * a, y: p.y + (n.y - p.y) * a } : n ?? p);

  return {
    detected: true,
    lips: {
      x: prev.lips.x + (next.lips.x - prev.lips.x) * a,
      y: prev.lips.y + (next.lips.y - prev.lips.y) * a,
    },
    face: {
      x: prev.face.x + (next.face.x - prev.face.x) * a,
      y: prev.face.y + (next.face.y - prev.face.y) * a,
    },
    eyes: lerpPt(prev.eyes, next.eyes),
    nose: lerpPt(prev.nose, next.nose),
    leftCheek: lerpPt(prev.leftCheek, next.leftCheek),
    rightCheek: lerpPt(prev.rightCheek, next.rightCheek),
    leftEye: lerpPt(prev.leftEye, next.leftEye),
    rightEye: lerpPt(prev.rightEye, next.rightEye),
    faceHeight: prev.faceHeight + (next.faceHeight - prev.faceHeight) * a,
    sampledAt: next.sampledAt,
  };
}

export function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(Math.max(0, video.duration - 0.001), timeSec));
    if (Math.abs(video.currentTime - clamped) < 0.008 && video.readyState >= 2) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', finish);
      clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, 400);
    video.addEventListener('seeked', finish, { once: true });
    video.currentTime = clamped;
  });
}
