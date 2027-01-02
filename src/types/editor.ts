export type QuadrantId = 'tl' | 'tr' | 'bl' | 'br';

export type LayoutMode =
  | '2x2'
  | 'split-v'
  | 'split-h'
  | 'triple-hero'
  | 'strip-3'
  | 'film-strip'
  | 'polaroid-pip'
  | 'diagonal'
  | 'kaleido-4'
  | 'center-heart'
  | 'tri-arch'
  | 'pip-corner'
  | 'strip-3-offset'
  | 'vhs-cam'
  | 'kirakira'
  | 'disposable'
  | 'booth-4'
  | 'y2k-blush'
  | 'fisheye'
  | 'enl-stack'
  | 'eyes-banner'
  | 'eye-lip-trio'
  | 'beat-zoom'
  | 'mosaic-5'
  | 'echo-bars'
  | 'auto-grade'
  | 'palette-frame'
  | 'face-spotlight'
  | 'luma-glow'
  | 'smart-mood'
  | 'motion-pulse'
  | 'adaptive-2x2'
  | 'focus-grid'
  | 'motion-split'
  | 'luma-trio'
  | 'palette-2x2';

export type VisualEffect = 'none' | 'vignette' | 'film-grain' | 'rgb-split';

export type AnchorMode = 'full' | 'lips' | 'face' | 'eyes' | 'nose' | 'leftEye' | 'rightEye' | 'manual';

export type AspectRatioOption = '9:16' | '4:5' | '1:1' | 'source';

export type FilterPresetId = 'original' | 'warm-lens' | 'dreamy' | 'mono';

export type TrackingMode = 'locked' | 'smooth';

export type ExportResolution = '720p' | '1080p';

export interface QuadrantConfig {
  id: QuadrantId;
  label: string;
  anchorMode: AnchorMode;
  zoom: number;
  offsetX: number; // Normalized source offset (-0.5..0.5)
  offsetY: number; // Normalized source offset (-0.5..0.5)
  rotationDeg: number; // Degrees clockwise (Canvas convention)
  flipX: boolean;
  flipY: boolean;
}

export interface LayoutConfig {
  presetId: string;
  layoutMode: LayoutMode;
  aspectRatio: AspectRatioOption;
  splitX: number; // 0.25..0.75
  splitY: number; // 0.25..0.75
  gapPx: number; // 0..24 (at 1080 reference width)
  dividerColor: string;
  visualEffect: VisualEffect;
  effectStrength: number; // 0..100
  cornerRadius: number; // 0..64 (at 1080 reference width)
  backdropBlur: boolean;
  showViewfinder: boolean;
}

export interface FilterConfig {
  preset: FilterPresetId;
  warmth: number; // -50..100
  brightness: number; // 50..150 (%)
  contrast: number; // 50..150 (%)
  saturation: number; // 0..200 (%)
  glow: number; // 0..100
}

export interface OverlayConfig {
  enabled: boolean;
  centerEmoji: string;
  emojiSize: number; // px at 1080 reference width
  caption: string;
}

export interface TrackingConfig {
  enabled: boolean;
  mode: TrackingMode;
  smoothing: number; // 0.05..0.6 (EMA alpha)
}

export interface FaceAnchors {
  detected: boolean;
  lips: { x: number; y: number };
  face: { x: number; y: number };
  eyes?: { x: number; y: number };
  nose?: { x: number; y: number };
  leftCheek?: { x: number; y: number };
  rightCheek?: { x: number; y: number };
  leftEye?: { x: number; y: number };
  rightEye?: { x: number; y: number };
  /** Normalized face height (forehead/brow to chin) used for adaptive auto-zoom */
  faceHeight: number;
  /** Timestamp (seconds) of the video frame used for locked detection */
  sampledAt: number | null;
}

export type TrackerStatus = 'idle' | 'loading' | 'ready' | 'detected' | 'fallback' | 'error';

export interface VideoMetadata {
  file: File;
  url: string;
  name: string;
  width: number;
  height: number;
  duration: number;
  fps: number;
  hasAudio: boolean;
}

export interface VariationSettings {
  layout: LayoutConfig;
  quadrants: Record<QuadrantId, QuadrantConfig>;
  linkLipTwins: boolean;
  filter: FilterConfig;
  overlay: OverlayConfig;
}

export interface EditorState extends VariationSettings {
  tracking: TrackingConfig;
  exportResolution: ExportResolution;
  showGuides: boolean;
}

export interface QuadrantRect {
  id: QuadrantId;
  x: number;
  y: number;
  w: number;
  h: number;
}
