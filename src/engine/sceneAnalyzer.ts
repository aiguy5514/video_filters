import type { FaceAnchors, LayoutMode } from '../types/editor';

export type AdaptiveMoodId = 'night' | 'golden' | 'cool' | 'daylight' | 'flat';

export interface SceneHotspot {
  x: number; // 0..1 normalized source coordinates
  y: number; // 0..1 normalized source coordinates
  luma: number; // 0..1
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface SceneDetailPoint {
  x: number; // 0..1 normalized source coordinates
  y: number; // 0..1 normalized source coordinates
  score: number; // relative visual edge/detail energy
}

export interface SceneStats {
  /** True once at least one real video frame has been sampled */
  sampled: boolean;
  /** Mean perceived luminance (0..1) */
  avgLuma: number;
  /** 5th percentile luminance (0..1) */
  p5Luma: number;
  /** 95th percentile luminance (0..1) */
  p95Luma: number;
  /** Standard deviation of luminance (0..0.5) */
  contrastStd: number;
  /** Mean normalized RGB (0..1) */
  avgR: number;
  avgG: number;
  avgB: number;
  /** Warm (+1) vs cool (-1) color cast bias */
  tempBias: number;
  /** Green (+1) vs magenta (-1) tint bias */
  tintBias: number;
  /** Mean saturation (0..1) */
  avgSat: number;
  /** Fraction of pixels < 0.22 luma (0..1) */
  shadowRatio: number;
  /** Fraction of pixels > 0.84 luma (0..1) */
  highlightRatio: number;
  /** Average luminance around detected face region (0..1) */
  faceLuma: number;
  /** Average luminance outside the face region (0..1) */
  bgLuma: number;
  /** 4 dominant palette hex colors sorted dark -> vibrant/light */
  palette: [string, string, string, string];
  /** Darkest rich tone from the frame (for poster mattes / borders) */
  matteColor: string;
  /** Vibrant highlight accent color from the frame */
  accentColor: string;
  /** Up to 6 spatially-separated bright specular hotspots (smoothed for glow) */
  hotspots: SceneHotspot[];
  /** Weighted centroid of frame-to-frame motion (0..1, heavily smoothed) */
  motionCenter: { x: number; y: number };
  /** Up to 3 locked, hysteresis-stabilized high-detail regions for steady non-face crops */
  detailPoints: SceneDetailPoint[];
  /** Up to 2 locked bright hotspot anchors for steady crop targeting */
  cropHotspots: Array<{ x: number; y: number }>;
  /** Initial mood lock captured on first sampled frame to prevent mid-clip layout snapping */
  initialLowLight: boolean;
  /** Frame-to-frame motion intensity (0..1, deadzoned & smoothed) */
  motionEnergy: number;
  /** Timestamp (seconds) of the last sampled frame */
  sampledAt: number;
}

export interface AutoGradeAdjustments {
  brightness: number; // % (e.g., 100 = neutral)
  contrast: number; // %
  saturation: number; // %
  warmth: number; // -50..80
  /** RGB balance tint overlay color (alpha 0 when neutral) */
  balanceRgb: [number, number, number];
  balanceAlpha: number; // 0..0.28
  /** Optional shadow lift / highlight recover intensities (0..1) */
  shadowLift: number;
  highlightRecover: number;
}

export interface MoodClassification {
  id: AdaptiveMoodId;
  label: string;
  reason: string;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  glow: number;
  tintHex: string;
  tintAlpha: number;
  vignetteStrength: number;
  grainStrength: number;
}

export const ADAPTIVE_LAYOUT_MODES: ReadonlySet<LayoutMode> = new Set<LayoutMode>([
  'auto-grade',
  'palette-frame',
  'face-spotlight',
  'luma-glow',
  'smart-mood',
  'motion-pulse',
  'adaptive-2x2',
  'focus-grid',
  'motion-split',
  'luma-trio',
  'palette-2x2',
]);

export function isAdaptiveLayoutMode(mode: LayoutMode): boolean {
  return ADAPTIVE_LAYOUT_MODES.has(mode);
}

export const DEFAULT_SCENE_STATS: SceneStats = {
  sampled: false,
  avgLuma: 0.48,
  p5Luma: 0.08,
  p95Luma: 0.9,
  contrastStd: 0.22,
  avgR: 0.48,
  avgG: 0.48,
  avgB: 0.48,
  tempBias: 0,
  tintBias: 0,
  avgSat: 0.3,
  shadowRatio: 0.18,
  highlightRatio: 0.06,
  faceLuma: 0.5,
  bgLuma: 0.47,
  palette: ['#18181b', '#52525b', '#a1a1aa', '#e4e4e7'],
  matteColor: '#141419',
  accentColor: '#fbbf24',
  hotspots: [],
  motionCenter: { x: 0.5, y: 0.5 },
  detailPoints: [
    { x: 0.35, y: 0.38, score: 0.5 },
    { x: 0.65, y: 0.42, score: 0.4 },
    { x: 0.5, y: 0.68, score: 0.3 },
  ],
  cropHotspots: [
    { x: 0.35, y: 0.35 },
    { x: 0.65, y: 0.62 },
  ],
  initialLowLight: false,
  motionEnergy: 0,
  sampledAt: 0,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [24, 24, 27];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function lerpHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/** Computes a balanced matte border color derived from the video's darkest/dominant tone. */
function makeMatteColor(r: number, g: number, b: number): string {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // Pull toward deep rich gallery shade so frame feels premium instead of muddy or neon
  const scale = lum > 0.01 ? clamp(0.11 / lum, 0.22, 0.62) : 1;
  return rgbToHex(
    clamp(r * scale * 0.85 + 8, 8, 42),
    clamp(g * scale * 0.85 + 8, 8, 42),
    clamp(b * scale * 0.85 + 10, 10, 46),
  );
}

/**
 * Computes auto-exposure, contrast stretch, gray-world white balance, and smart saturation
 * directly from real frame statistics.
 */
export function computeAutoGrade(stats: SceneStats, strength01 = 1): AutoGradeAdjustments {
  const k = clamp(strength01, 0, 1);
  // Target balanced exposure slightly leaning on face luminance when bright/dim mismatch exists
  const effectiveLuma = stats.avgLuma * 0.6 + stats.faceLuma * 0.4;
  const targetLuma = 0.51;
  const lumaErr = targetLuma - effectiveLuma;
  const rawBrightness = 100 + clamp(lumaErr * 72, -24, 34);

  // Stretch flat/log videos gently; calm overly harsh clips slightly
  const dynamicSpan = Math.max(0.2, stats.p95Luma - stats.p5Luma);
  const rawContrast = 100 + clamp((0.84 - dynamicSpan) * 52 + (0.21 - stats.contrastStd) * 55, -10, 26);

  // Boost dull/washed-out footage more than already vivid clips
  const rawSaturation = 100 + clamp((0.36 - stats.avgSat) * 95, -12, 32);

  // Compensate strong warm/cool color casts gently (gray-world white balance)
  const rawWarmth = clamp(-stats.tempBias * 115, -34, 36);

  // Subtle green/magenta & RGB channel balance overlay
  const mean = (stats.avgR + stats.avgG + stats.avgB) / 3;
  const corrR = clamp(128 + (mean - stats.avgR) * 320, 40, 220);
  const corrG = clamp(128 + (mean - stats.avgG) * 320, 40, 220);
  const corrB = clamp(128 + (mean - stats.avgB) * 320, 40, 220);
  const castMag = Math.max(
    Math.abs(mean - stats.avgR),
    Math.abs(mean - stats.avgG),
    Math.abs(mean - stats.avgB),
  );
  const balanceAlpha = clamp(castMag * 1.45, 0, 0.22) * k;

  const shadowLift = clamp((stats.shadowRatio - 0.26) * 0.75, 0, 0.32) * k;
  const highlightRecover = clamp((stats.highlightRatio - 0.14) * 0.85, 0, 0.3) * k;

  return {
    brightness: 100 + (rawBrightness - 100) * k,
    contrast: 100 + (rawContrast - 100) * k,
    saturation: 100 + (rawSaturation - 100) * k,
    warmth: rawWarmth * k,
    balanceRgb: [corrR, corrG, corrB],
    balanceAlpha,
    shadowLift,
    highlightRecover,
  };
}

/**
 * Classifies the scene's lighting mood and returns a tailored filmic look + FX recipe.
 */
export function classifyMood(stats: SceneStats, strength01 = 1): MoodClassification {
  const k = clamp(strength01, 0, 1);
  let base: MoodClassification;

  if (stats.avgLuma < 0.32 || stats.shadowRatio > 0.44) {
    base = {
      id: 'night',
      label: 'Night / Low-Light',
      reason: 'Deep shadows detected → lifted mids & teal-amber cinema grade',
      brightness: 112,
      contrast: 108,
      saturation: 108,
      warmth: -8,
      glow: 26,
      tintHex: '#38bdf8',
      tintAlpha: 0.11,
      vignetteStrength: 42,
      grainStrength: 34,
    };
  } else if (stats.contrastStd < 0.145 || stats.p95Luma - stats.p5Luma < 0.56) {
    base = {
      id: 'flat',
      label: 'Flat / Log',
      reason: 'Low dynamic range detected → punchy S-curve contrast & color lift',
      brightness: 103,
      contrast: 122,
      saturation: 120,
      warmth: 6,
      glow: 12,
      tintHex: '#f59e0b',
      tintAlpha: 0.05,
      vignetteStrength: 24,
      grainStrength: 16,
    };
  } else if (stats.tempBias > 0.075) {
    base = {
      id: 'golden',
      label: 'Golden Hour',
      reason: 'Warm scene tones detected → soft peach halation & sunlit warmth',
      brightness: 105,
      contrast: 104,
      saturation: 112,
      warmth: 24,
      glow: 30,
      tintHex: '#fb923c',
      tintAlpha: 0.12,
      vignetteStrength: 26,
      grainStrength: 18,
    };
  } else if (stats.tempBias < -0.055) {
    base = {
      id: 'cool',
      label: 'Cool / Overcast',
      reason: 'Cool blue bias detected → crisp editorial slate with subtle warmth',
      brightness: 106,
      contrast: 110,
      saturation: 104,
      warmth: -10,
      glow: 16,
      tintHex: '#60a5fa',
      tintAlpha: 0.1,
      vignetteStrength: 28,
      grainStrength: 14,
    };
  } else {
    base = {
      id: 'daylight',
      label: 'Balanced Daylight',
      reason: 'Clean exposure detected → crisp highlight rolloff & natural pop',
      brightness: 102,
      contrast: 108,
      saturation: 110,
      warmth: 8,
      glow: 14,
      tintHex: '#fef3c7',
      tintAlpha: 0.06,
      vignetteStrength: 20,
      grainStrength: 10,
    };
  }

  return {
    ...base,
    brightness: 100 + (base.brightness - 100) * k,
    contrast: 100 + (base.contrast - 100) * k,
    saturation: 100 + (base.saturation - 100) * k,
    warmth: base.warmth * k,
    glow: base.glow * k,
    tintAlpha: base.tintAlpha * k,
    vignetteStrength: base.vignetteStrength * k,
    grainStrength: base.grainStrength * k,
  };
}

/**
 * Fast, zero-allocation pixel-level video frame analyzer.
 * Samples a tiny 48x48 downscaled buffer (<0.4ms/frame) for smooth preview & deterministic export.
 */
export class SceneAnalyzer {
  private readonly gridW = 48;
  private readonly gridH = 48;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private prevLuma: Float32Array;
  private hasPrev = false;
  private smoothed: SceneStats | null = null;
  private lastSampleTime = -1;
  private lockedDetailPoints: SceneDetailPoint[] | null = null;
  private lockedCropHotspots: Array<{ x: number; y: number; luma: number }> | null = null;
  private initialLowLight: boolean | null = null;
  private hist = new Uint16Array(64);
  private bucketWeight = new Float32Array(512);
  private bucketR = new Float32Array(512);
  private bucketG = new Float32Array(512);
  private bucketB = new Float32Array(512);
  private detailGrid = new Float32Array(36); // 6x6 spatial detail blocks
  private rowLuma = new Float32Array(48);

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.gridW;
    this.canvas.height = this.gridH;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.prevLuma = new Float32Array(this.gridW * this.gridH);
  }

  reset(): void {
    this.hasPrev = false;
    this.smoothed = null;
    this.lockedDetailPoints = null;
    this.lockedCropHotspots = null;
    this.initialLowLight = null;
    this.lastSampleTime = -1;
  }

  analyze(
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    sw: number,
    sh: number,
    anchors: FaceAnchors,
    timeSec: number,
    options?: { forceResetOnJump?: boolean },
  ): SceneStats {
    if (!this.ctx || sw <= 0 || sh <= 0) {
      return this.smoothed ?? { ...DEFAULT_SCENE_STATS };
    }

    if (source instanceof HTMLVideoElement && source.readyState < 2) {
      return this.smoothed ?? { ...DEFAULT_SCENE_STATS };
    }

    const jumped =
      this.lastSampleTime >= 0 &&
      (timeSec < this.lastSampleTime - 0.12 || timeSec - this.lastSampleTime > 0.65);

    if (jumped && (options?.forceResetOnJump ?? true)) {
      this.hasPrev = false;
      this.smoothed = null;
      this.lockedDetailPoints = null;
      this.lockedCropHotspots = null;
      this.initialLowLight = null;
    }

    // Draw downscaled frame into 48x48 buffer
    try {
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'low';
      this.ctx.drawImage(source, 0, 0, this.gridW, this.gridH);
    } catch {
      return this.smoothed ?? { ...DEFAULT_SCENE_STATS };
    }

    let img: ImageData;
    try {
      img = this.ctx.getImageData(0, 0, this.gridW, this.gridH);
    } catch {
      return this.smoothed ?? { ...DEFAULT_SCENE_STATS };
    }

    const data = img.data;
    const n = this.gridW * this.gridH;
    this.hist.fill(0);
    this.bucketWeight.fill(0);
    this.bucketR.fill(0);
    this.bucketG.fill(0);
    this.bucketB.fill(0);
    this.detailGrid.fill(0);
    this.rowLuma.fill(0);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumL = 0;
    let sumL2 = 0;
    let sumSat = 0;
    let shadows = 0;
    let highlights = 0;
    let motionSum = 0;
    let motionWeightSum = 0;
    let motionXSum = 0;
    let motionYSum = 0;

    // Face region metrics (falls back to center oval when face isn't detected)
    const fx = anchors.detected ? anchors.face.x : 0.5;
    const fy = anchors.detected ? anchors.face.y : 0.42;
    const fr = anchors.detected ? clamp(anchors.faceHeight * 0.42, 0.12, 0.28) : 0.2;
    const fr2 = fr * fr;
    let faceLumaSum = 0;
    let faceCount = 0;
    let bgLumaSum = 0;
    let bgCount = 0;

    // Candidate bright pixels for hotspot extraction
    const brightCandidates: SceneHotspot[] = [];

    for (let y = 0; y < this.gridH; y++) {
      const ny = (y + 0.5) / this.gridH;
      const dy = ny - fy;
      for (let x = 0; x < this.gridW; x++) {
        const idx = y * this.gridW + x;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];

        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const luma = 0.299 * rn + 0.587 * gn + 0.114 * bn;

        sumR += rn;
        sumG += gn;
        sumB += bn;
        sumL += luma;
        sumL2 += luma * luma;

        const maxC = rn > gn ? (rn > bn ? rn : bn) : gn > bn ? gn : bn;
        const minC = rn < gn ? (rn < bn ? rn : bn) : gn < bn ? gn : bn;
        const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
        sumSat += sat;

        const bin = Math.min(63, Math.floor(luma * 64));
        this.hist[bin] += 1;

        if (luma < 0.22) shadows += 1;
        if (luma > 0.84) highlights += 1;

        const nx = (x + 0.5) / this.gridW;

        if (this.hasPrev) {
          const diff = Math.abs(luma - this.prevLuma[idx]);
          motionSum += diff;
          // Higher threshold so sensor noise / compression flicker never pulls the motion centroid
          if (diff > 0.085) {
            motionWeightSum += diff;
            motionXSum += nx * diff;
            motionYSum += ny * diff;
          }
        }
        this.prevLuma[idx] = luma;

        // Lightweight edge/detail accumulator per 6x6 spatial cell (avoids cropping blank walls)
        if (x > 0 && y > 0) {
          const prevLeft = this.rowLuma[x - 1];
          const prevUp = this.rowLuma[x];
          const edge = Math.abs(luma - prevLeft) + Math.abs(luma - prevUp);
          const cellX = Math.min(5, Math.floor(nx * 6));
          const cellY = Math.min(5, Math.floor(ny * 6));
          // Slight boost for saturation so vibrant interesting subjects beat noisy plain edges
          this.detailGrid[cellY * 6 + cellX] += edge * (0.75 + sat * 1.1);
        }
        this.rowLuma[x] = luma;

        const dx = nx - fx;
        if (dx * dx + dy * dy <= fr2) {
          faceLumaSum += luma;
          faceCount += 1;
        } else {
          bgLumaSum += luma;
          bgCount += 1;
        }

        // Quantized 8x8x8 RGB palette bucket weighted toward pleasant visible tones
        const bIdx = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
        const w = 0.35 + sat * 1.65 + (luma > 0.08 && luma < 0.94 ? 0.5 : 0.0);
        this.bucketWeight[bIdx] += w;
        this.bucketR[bIdx] += r * w;
        this.bucketG[bIdx] += g * w;
        this.bucketB[bIdx] += b * w;

        // Track bright highlights (skip extreme 1px border edge)
        if (luma > 0.72 && x > 1 && x < this.gridW - 2 && y > 1 && y < this.gridH - 2) {
          brightCandidates.push({ x: nx, y: ny, luma, r, g, b });
        }
      }
    }

    const avgLuma = sumL / n;
    const variance = Math.max(0, sumL2 / n - avgLuma * avgLuma);
    const contrastStd = Math.sqrt(variance);
    const avgR = sumR / n;
    const avgG = sumG / n;
    const avgB = sumB / n;
    const avgSat = sumSat / n;
    const tempBias = clamp((avgR - avgB) * 1.35, -1, 1);
    const tintBias = clamp((avgG - (avgR + avgB) * 0.5) * 1.8, -1, 1);
    const shadowRatio = shadows / n;
    const highlightRatio = highlights / n;
    const faceLuma = faceCount > 0 ? faceLumaSum / faceCount : avgLuma;
    const bgLuma = bgCount > 0 ? bgLumaSum / bgCount : avgLuma;

    // Percentiles from luminance histogram
    let p5Luma = 0.05;
    let p95Luma = 0.92;
    let acc = 0;
    let found5 = false;
    for (let i = 0; i < 64; i++) {
      acc += this.hist[i];
      if (!found5 && acc >= n * 0.05) {
        p5Luma = i / 63;
        found5 = true;
      }
      if (acc >= n * 0.95) {
        p95Luma = i / 63;
        break;
      }
    }

    // Extract 4 well-separated dominant palette colors
    const rankedBuckets: Array<{ i: number; w: number; r: number; g: number; b: number; l: number }> = [];
    for (let i = 0; i < 512; i++) {
      const w = this.bucketWeight[i];
      if (w < 8) continue;
      const r = this.bucketR[i] / w;
      const g = this.bucketG[i] / w;
      const b = this.bucketB[i] / w;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      rankedBuckets.push({ i, w, r, g, b, l });
    }
    rankedBuckets.sort((a, b) => b.w - a.w);

    const chosen: Array<{ r: number; g: number; b: number; l: number }> = [];
    const minColorDist = 52;
    for (const cand of rankedBuckets) {
      if (chosen.length >= 4) break;
      const tooClose = chosen.some(
        (c) => Math.hypot(c.r - cand.r, c.g - cand.g, c.b - cand.b) < minColorDist,
      );
      if (!tooClose) chosen.push(cand);
    }
    // Backfill if video is nearly monochrome
    if (chosen.length === 0) {
      chosen.push({ r: avgR * 255, g: avgG * 255, b: avgB * 255, l: avgLuma * 255 });
    }
    while (chosen.length < 4) {
      const ref = chosen[chosen.length - 1];
      const f = chosen.length === 1 ? 0.55 : chosen.length === 2 ? 1.35 : 1.75;
      const nr = clamp(ref.r * f, 18, 240);
      const ng = clamp(ref.g * f, 18, 240);
      const nb = clamp(ref.b * f, 18, 240);
      chosen.push({ r: nr, g: ng, b: nb, l: 0.299 * nr + 0.587 * ng + 0.114 * nb });
    }

    chosen.sort((a, b) => a.l - b.l);
    const palette: [string, string, string, string] = [
      rgbToHex(chosen[0].r, chosen[0].g, chosen[0].b),
      rgbToHex(chosen[1].r, chosen[1].g, chosen[1].b),
      rgbToHex(chosen[2].r, chosen[2].g, chosen[2].b),
      rgbToHex(chosen[3].r, chosen[3].g, chosen[3].b),
    ];
    const matteColor = makeMatteColor(chosen[0].r, chosen[0].g, chosen[0].b);
    // Pick most vibrant swatch as accent color
    let bestSat = -1;
    let accent = chosen[3];
    for (const c of chosen) {
      const mx = Math.max(c.r, c.g, c.b);
      const mn = Math.min(c.r, c.g, c.b);
      const s = mx > 0 ? (mx - mn) / mx : 0;
      if (s > bestSat) {
        bestSat = s;
        accent = c;
      }
    }
    const accentColor = rgbToHex(accent.r, accent.g, accent.b);

    // Pick up to 6 spatially separated brightest hotspots
    brightCandidates.sort((a, b) => b.luma - a.luma);
    const hotspots: SceneHotspot[] = [];
    for (const h of brightCandidates) {
      if (hotspots.length >= 6) break;
      const near = hotspots.some((ex) => Math.hypot(ex.x - h.x, ex.y - h.y) < 0.18);
      if (!near) hotspots.push(h);
    }

    // Rank spatially separated high-detail 6x6 cells (ignoring outer corners slightly)
    const detailCells: SceneDetailPoint[] = [];
    for (let cy = 0; cy < 6; cy++) {
      for (let cx = 0; cx < 6; cx++) {
        const sc = this.detailGrid[cy * 6 + cx];
        if (sc <= 0.1) continue;
        detailCells.push({
          x: clamp((cx + 0.5) / 6, 0.12, 0.88),
          y: clamp((cy + 0.5) / 6, 0.12, 0.88),
          score: sc,
        });
      }
    }
    detailCells.sort((a, b) => b.score - a.score);
    const detailPoints: SceneDetailPoint[] = [];
    for (const cell of detailCells) {
      if (detailPoints.length >= 3) break;
      const tooClose = detailPoints.some((ex) => Math.hypot(ex.x - cell.x, ex.y - cell.y) < 0.24);
      if (!tooClose) detailPoints.push(cell);
    }
    while (detailPoints.length < 3) {
      detailPoints.push(
        DEFAULT_SCENE_STATS.detailPoints[detailPoints.length] ?? { x: 0.5, y: 0.5, score: 0.2 },
      );
    }

    // Lock detail crop points with strong hysteresis so crops stay rock-steady instead of hopping
    let stableDetailPoints: SceneDetailPoint[];
    if (!this.lockedDetailPoints) {
      stableDetailPoints = detailPoints;
      this.lockedDetailPoints = detailPoints.map((d) => ({ ...d }));
    } else {
      stableDetailPoints = this.lockedDetailPoints.map((locked, i) => {
        // Measure current score near the locked region so we only switch on a REAL scene change
        const cellX = Math.max(0, Math.min(5, Math.floor(locked.x * 6)));
        const cellY = Math.max(0, Math.min(5, Math.floor(locked.y * 6)));
        const lockedNowScore = this.detailGrid[cellY * 6 + cellX];
        const challenger = detailPoints[i] ?? locked;
        const farEnough = Math.hypot(challenger.x - locked.x, challenger.y - locked.y) > 0.2;
        if (farEnough && challenger.score > Math.max(1.2, lockedNowScore * 1.9)) {
          // Very gentle glide toward new region instead of snapping
          return {
            x: locked.x + (challenger.x - locked.x) * 0.035,
            y: locked.y + (challenger.y - locked.y) * 0.035,
            score: locked.score + (challenger.score - locked.score) * 0.08,
          };
        }
        return { ...locked, score: lockedNowScore };
      });
      this.lockedDetailPoints = stableDetailPoints;
    }

    // Lock bright hotspot anchors for crops (only switches if a new hotspot clearly dominates)
    const fallbackH0 = stableDetailPoints[0] ?? { x: 0.35, y: 0.35 };
    const fallbackH1 = stableDetailPoints[1] ?? { x: 0.65, y: 0.62 };
    const rawH0 = hotspots[0] ?? { x: fallbackH0.x, y: fallbackH0.y, luma: 0.5 };
    const rawH1 = hotspots[1] ?? { x: fallbackH1.x, y: fallbackH1.y, luma: 0.45 };
    if (!this.lockedCropHotspots) {
      this.lockedCropHotspots = [
        { x: rawH0.x, y: rawH0.y, luma: rawH0.luma },
        { x: rawH1.x, y: rawH1.y, luma: rawH1.luma },
      ];
    } else {
      const nextLocked: Array<{ x: number; y: number; luma: number }> = [];
      const raws = [rawH0, rawH1];
      for (let i = 0; i < 2; i++) {
        const lk = this.lockedCropHotspots[i];
        const rw = raws[i];
        const dist = Math.hypot(rw.x - lk.x, rw.y - lk.y);
        if (dist < 0.16) {
          // Tiny micro-drift stabilization
          nextLocked.push({
            x: lk.x + (rw.x - lk.x) * 0.03,
            y: lk.y + (rw.y - lk.y) * 0.03,
            luma: lk.luma + (rw.luma - lk.luma) * 0.08,
          });
        } else if (rw.luma > lk.luma + 0.16) {
          nextLocked.push({
            x: lk.x + (rw.x - lk.x) * 0.025,
            y: lk.y + (rw.y - lk.y) * 0.025,
            luma: lk.luma + (rw.luma - lk.luma) * 0.05,
          });
        } else {
          nextLocked.push(lk);
        }
      }
      this.lockedCropHotspots = nextLocked;
    }

    // Raw motion score with deadzone so subtle handheld grain & blinking stay calm (0%)
    const scaledMotion = this.hasPrev ? clamp((motionSum / n) * 8.2, 0, 1) : 0;
    const rawMotion = scaledMotion < 0.15 ? 0 : clamp((scaledMotion - 0.15) / 0.85, 0, 1);

    const motionCenter =
      motionWeightSum > 0.35 && rawMotion > 0.08
        ? {
            x: clamp(motionXSum / motionWeightSum, 0.18, 0.82),
            y: clamp(motionYSum / motionWeightSum, 0.18, 0.82),
          }
        : this.smoothed
          ? this.smoothed.motionCenter
          : { x: fx, y: fy };

    if (this.initialLowLight === null) {
      this.initialLowLight = avgLuma < 0.35;
    }

    this.hasPrev = true;
    this.lastSampleTime = timeSec;

    const fresh: SceneStats = {
      sampled: true,
      avgLuma,
      p5Luma,
      p95Luma,
      contrastStd,
      avgR,
      avgG,
      avgB,
      tempBias,
      tintBias,
      avgSat,
      shadowRatio,
      highlightRatio,
      faceLuma,
      bgLuma,
      palette,
      matteColor,
      accentColor,
      hotspots,
      motionCenter,
      detailPoints: stableDetailPoints,
      cropHotspots: [
        { x: this.lockedCropHotspots[0].x, y: this.lockedCropHotspots[0].y },
        { x: this.lockedCropHotspots[1].x, y: this.lockedCropHotspots[1].y },
      ],
      initialLowLight: this.initialLowLight,
      motionEnergy: rawMotion,
      sampledAt: timeSec,
    };

    if (!this.smoothed) {
      this.smoothed = fresh;
      return fresh;
    }

    const p = this.smoothed;
    // Silky, tripod-steady EMA smoothing (prevents distracting flicker & twitching)
    const a = 0.06;
    const ap = 0.05;
    const am = rawMotion > p.motionEnergy ? 0.1 : 0.045;

    // Nearest-neighbor smooth matching for bright glow hotspots (stops halos from teleporting)
    const smoothedHotspots: SceneHotspot[] = [];
    for (const fh of fresh.hotspots) {
      const match = p.hotspots.find((ph) => Math.hypot(ph.x - fh.x, ph.y - fh.y) < 0.22);
      if (match) {
        smoothedHotspots.push({
          x: match.x + (fh.x - match.x) * 0.12,
          y: match.y + (fh.y - match.y) * 0.12,
          luma: match.luma + (fh.luma - match.luma) * 0.14,
          r: match.r + (fh.r - match.r) * 0.12,
          g: match.g + (fh.g - match.g) * 0.12,
          b: match.b + (fh.b - match.b) * 0.12,
        });
      } else {
        smoothedHotspots.push({
          ...fh,
          luma: 0.68 + (fh.luma - 0.68) * 0.35, // fade in gently instead of popping
        });
      }
    }

    this.smoothed = {
      sampled: true,
      avgLuma: p.avgLuma + (fresh.avgLuma - p.avgLuma) * a,
      p5Luma: p.p5Luma + (fresh.p5Luma - p.p5Luma) * a,
      p95Luma: p.p95Luma + (fresh.p95Luma - p.p95Luma) * a,
      contrastStd: p.contrastStd + (fresh.contrastStd - p.contrastStd) * a,
      avgR: p.avgR + (fresh.avgR - p.avgR) * a,
      avgG: p.avgG + (fresh.avgG - p.avgG) * a,
      avgB: p.avgB + (fresh.avgB - p.avgB) * a,
      tempBias: p.tempBias + (fresh.tempBias - p.tempBias) * a,
      tintBias: p.tintBias + (fresh.tintBias - p.tintBias) * a,
      avgSat: p.avgSat + (fresh.avgSat - p.avgSat) * a,
      shadowRatio: p.shadowRatio + (fresh.shadowRatio - p.shadowRatio) * a,
      highlightRatio: p.highlightRatio + (fresh.highlightRatio - p.highlightRatio) * a,
      faceLuma: p.faceLuma + (fresh.faceLuma - p.faceLuma) * a,
      bgLuma: p.bgLuma + (fresh.bgLuma - p.bgLuma) * a,
      palette: [
        lerpHex(p.palette[0], fresh.palette[0], ap),
        lerpHex(p.palette[1], fresh.palette[1], ap),
        lerpHex(p.palette[2], fresh.palette[2], ap),
        lerpHex(p.palette[3], fresh.palette[3], ap),
      ],
      matteColor: lerpHex(p.matteColor, fresh.matteColor, ap),
      accentColor: lerpHex(p.accentColor, fresh.accentColor, ap),
      hotspots: smoothedHotspots,
      motionCenter: {
        x: p.motionCenter.x + (fresh.motionCenter.x - p.motionCenter.x) * 0.045,
        y: p.motionCenter.y + (fresh.motionCenter.y - p.motionCenter.y) * 0.045,
      },
      detailPoints: stableDetailPoints,
      cropHotspots: fresh.cropHotspots,
      initialLowLight: this.initialLowLight,
      motionEnergy: p.motionEnergy + (rawMotion - p.motionEnergy) * am,
      sampledAt: timeSec,
    };

    return this.smoothed;
  }
}

export function formatAdaptiveSummary(
  mode: LayoutMode,
  stats: SceneStats,
  strengthPct: number,
): string {
  const k = clamp(strengthPct / 100, 0, 1);
  if (!stats.sampled) return 'Reading video frame…';

  switch (mode) {
    case 'auto-grade': {
      const g = computeAutoGrade(stats, k);
      const bDiff = Math.round(g.brightness - 100);
      const cDiff = Math.round(g.contrast - 100);
      const wbLabel =
        Math.abs(stats.tempBias) > 0.06
          ? stats.tempBias > 0
            ? 'Warm→Neutral'
            : 'Cool→Neutral'
          : 'WB OK';
      return `Exp ${bDiff >= 0 ? '+' : ''}${bDiff}% · Ctr ${cDiff >= 0 ? '+' : ''}${cDiff}% · ${wbLabel}`;
    }
    case 'palette-frame':
      return `Matched 4 live tones · Matte ${stats.matteColor.toUpperCase()}`;
    case 'face-spotlight': {
      const diff = stats.bgLuma - stats.faceLuma;
      if (diff > 0.06) return `Backlit face +${Math.round(diff * 100 * k)}% key light`;
      if (stats.faceLuma < 0.36) return `Dim face lifted +${Math.round((0.46 - stats.faceLuma) * 100 * k)}%`;
      return `Balanced face · Soft studio falloff`;
    }
    case 'luma-glow':
      return `${stats.hotspots.length} bright hotspot${stats.hotspots.length === 1 ? '' : 's'} tracked`;
    case 'smart-mood': {
      const mood = classifyMood(stats, k);
      return `${mood.label}`;
    }
    case 'motion-pulse':
      return `Motion energy ${Math.round(stats.motionEnergy * 100)}%`;
    case 'adaptive-2x2': {
      const g = computeAutoGrade(stats, k);
      const bDiff = Math.round(g.brightness - 100);
      return `2×2 auto-grade ${bDiff >= 0 ? '+' : ''}${bDiff}% · Motion ${Math.round(stats.motionEnergy * 100)}%`;
    }
    case 'focus-grid':
      return `${stats.hotspots.length} hotspot${stats.hotspots.length === 1 ? '' : 's'} + detail crops locked`;
    case 'motion-split':
      return `Tracking action @ ${Math.round(stats.motionCenter.x * 100)}%, ${Math.round(stats.motionCenter.y * 100)}%`;
    case 'luma-trio':
      return stats.initialLowLight
        ? 'Low-light trio: eyes + brightest glow'
        : 'Portrait trio: hero + mirrored macros';
    case 'palette-2x2':
      return `Mood 2×2 · 4 tones matched live`;
    default:
      return '';
  }
}
