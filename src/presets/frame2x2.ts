import type {
  EditorState,
  FaceAnchors,
  FilterConfig,
  FilterPresetId,
  LayoutConfig,
  LayoutMode,
  QuadrantConfig,
  QuadrantId,
  VariationSettings,
  VisualEffect,
} from '../types/editor';

export const DEFAULT_FALLBACK_ANCHORS: FaceAnchors = {
  detected: false,
  lips: { x: 0.48, y: 0.50 },
  face: { x: 0.46, y: 0.42 },
  faceHeight: 0.52,
  sampledAt: null,
};

export const FILTER_PRESETS: Record<
  FilterPresetId,
  { label: string; description: string; values: FilterConfig }
> = {
  original: {
    label: 'Original',
    description: 'Unaltered source colors',
    values: {
      preset: 'original',
      warmth: 0,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      glow: 0,
    },
  },
  'warm-lens': {
    label: 'Warm Lens',
    description: 'Golden skin tone & soft glow',
    values: {
      preset: 'warm-lens',
      warmth: 36,
      brightness: 104,
      contrast: 97,
      saturation: 112,
      glow: 26,
    },
  },
  dreamy: {
    label: 'Dreamy',
    description: 'Airy bloom & lifted contrast',
    values: {
      preset: 'dreamy',
      warmth: 16,
      brightness: 108,
      contrast: 92,
      saturation: 104,
      glow: 48,
    },
  },
  mono: {
    label: 'Mono',
    description: 'Classic high-contrast monochrome',
    values: {
      preset: 'mono',
      warmth: 0,
      brightness: 102,
      contrast: 116,
      saturation: 0,
      glow: 10,
    },
  },
};

export const QUADRANT_LABELS: Record<QuadrantId, string> = {
  tl: 'Primary / Top Left',
  tr: 'Right / Top Right',
  bl: 'Lower / Bottom Left',
  br: 'Detail / Bottom Right',
};

export function getActiveQuadrantIds(mode: LayoutMode): QuadrantId[] {
  switch (mode) {
    case 'split-v':
    case 'diagonal':
    case 'polaroid-pip':
    case 'pip-corner':
    case 'eyes-banner':
      return ['tl', 'tr'];
    case 'split-h':
      return ['tl', 'bl'];
    case 'center-heart':
    case 'vhs-cam':
    case 'kirakira':
    case 'disposable':
    case 'y2k-blush':
    case 'fisheye':
    case 'beat-zoom':
    case 'auto-grade':
    case 'palette-frame':
    case 'face-spotlight':
    case 'luma-glow':
    case 'smart-mood':
    case 'motion-pulse':
      return ['tl'];
    case 'triple-hero':
    case 'strip-3':
    case 'film-strip':
    case 'strip-3-offset':
    case 'tri-arch':
    case 'enl-stack':
    case 'luma-trio':
      return ['tl', 'bl', 'br'];
    case 'eye-lip-trio':
      return ['tl', 'tr', 'bl'];
    case 'booth-4':
    case 'kaleido-4':
    case 'mosaic-5':
    case 'echo-bars':
    case 'adaptive-2x2':
    case 'focus-grid':
    case 'motion-split':
    case 'palette-2x2':
    case '2x2':
    default:
      return ['tl', 'tr', 'bl', 'br'];
  }
}

export function getTwinPair(mode: LayoutMode): [QuadrantId, QuadrantId] | null {
  if (mode === '2x2' || mode === 'adaptive-2x2') return ['tr', 'bl'];
  if (mode === 'triple-hero') return ['bl', 'br'];
  return null;
}

export const REFERENCE_QUADRANTS: Record<QuadrantId, QuadrantConfig> = {
  tl: {
    id: 'tl',
    label: QUADRANT_LABELS.tl,
    anchorMode: 'full',
    zoom: 1.0,
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
    flipX: false,
    flipY: false,
  },
  tr: {
    id: 'tr',
    label: QUADRANT_LABELS.tr,
    anchorMode: 'lips',
    zoom: 1.95,
    offsetX: 0,
    offsetY: 0.025,
    rotationDeg: -90,
    flipX: false,
    flipY: false,
  },
  bl: {
    id: 'bl',
    label: QUADRANT_LABELS.bl,
    anchorMode: 'lips',
    zoom: 1.95,
    offsetX: 0,
    offsetY: 0.025,
    rotationDeg: 90,
    flipX: false,
    flipY: false,
  },
  br: {
    id: 'br',
    label: QUADRANT_LABELS.br,
    anchorMode: 'face',
    zoom: 2.05,
    offsetX: 0.02,
    offsetY: 0.03,
    rotationDeg: 0,
    flipX: false,
    flipY: false,
  },
};

export interface VariationDefinition {
  id: string;
  name: string;
  shortTag: string;
  description: string;
  accentGradient: string;
  swatchColor: string;
  adaptive?: boolean;
  defaults: VariationSettings;
}

export function cloneQuadrants(
  q: Record<QuadrantId, QuadrantConfig>,
): Record<QuadrantId, QuadrantConfig> {
  return {
    tl: { ...q.tl },
    tr: { ...q.tr },
    bl: { ...q.bl },
    br: { ...q.br },
  };
}

export function cloneVariationSettings(s: VariationSettings): VariationSettings {
  return {
    layout: { ...s.layout },
    quadrants: cloneQuadrants(s.quadrants),
    linkLipTwins: s.linkLipTwins,
    filter: { ...s.filter },
    overlay: { ...s.overlay },
  };
}

function makeQuadrants(
  overrides: Partial<Record<QuadrantId, Partial<Omit<QuadrantConfig, 'id' | 'label'>>>>,
): Record<QuadrantId, QuadrantConfig> {
  const base = cloneQuadrants(REFERENCE_QUADRANTS);
  for (const id of ['tl', 'tr', 'bl', 'br'] as QuadrantId[]) {
    if (overrides[id]) {
      base[id] = { ...base[id], ...overrides[id] };
    }
  }
  return base;
}

function makeLayout(overrides: Partial<LayoutConfig>): LayoutConfig {
  return {
    presetId: 'frame-reference',
    layoutMode: '2x2',
    aspectRatio: '9:16',
    splitX: 0.5,
    splitY: 0.5,
    gapPx: 0,
    dividerColor: '#ffffff',
    visualEffect: 'none',
    effectStrength: 55,
    cornerRadius: 0,
    backdropBlur: false,
    showViewfinder: false,
    ...overrides,
  };
}

const NO_OVERLAY = {
  enabled: false,
  centerEmoji: '🤍✨🌻',
  emojiSize: 64,
  caption: '',
};

/**
 * 14 structurally & visually distinct creative lens variations.
 */
export const VARIATION_PRESETS: VariationDefinition[] = [
  {
    id: 'frame-reference',
    name: 'FRAME 2×2',
    shortTag: 'Ref',
    description: 'Exact 50/50 split from reference screenshot',
    accentGradient: 'from-zinc-600 via-zinc-800 to-zinc-950',
    swatchColor: '#fbbf24',
    defaults: {
      layout: makeLayout({ presetId: 'frame-reference', layoutMode: '2x2' }),
      quadrants: cloneQuadrants(REFERENCE_QUADRANTS),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'adaptive-2x2',
    name: 'Smart 2×2',
    shortTag: 'Adaptive',
    description: '2×2 collage with live auto-grade, palette seam & motion-reactive zoom',
    accentGradient: 'from-cyan-300 via-amber-300 to-zinc-900',
    swatchColor: '#22d3ee',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'adaptive-2x2',
        layoutMode: 'adaptive-2x2',
        gapPx: 5,
        dividerColor: '#ffffff',
        effectStrength: 82,
      }),
      quadrants: cloneQuadrants(REFERENCE_QUADRANTS),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'focus-grid',
    name: 'Hotspot 2×2',
    shortTag: 'Adaptive',
    description: '2×2 that auto-crops the face plus real bright & high-detail spots',
    accentGradient: 'from-amber-200 via-cyan-400 to-slate-900',
    swatchColor: '#38bdf8',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'focus-grid',
        layoutMode: 'focus-grid',
        gapPx: 5,
        dividerColor: '#09090d',
        effectStrength: 85,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'eyes', zoom: 1.9, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'manual', zoom: 2.15, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        br: { anchorMode: 'manual', zoom: 2.25, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 105 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'motion-split',
    name: 'Motion 2×2',
    shortTag: 'Adaptive',
    description: '2×2 where dividers breathe with motion & a tile tracks live action',
    accentGradient: 'from-violet-400 via-fuchsia-400 to-cyan-500',
    swatchColor: '#a78bfa',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'motion-split',
        layoutMode: 'motion-split',
        gapPx: 5,
        dividerColor: '#09090d',
        effectStrength: 85,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'manual', zoom: 2.05, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.02, rotationDeg: 90 },
        br: { anchorMode: 'face', zoom: 1.95, offsetX: 0, offsetY: 0.02, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'luma-trio',
    name: 'Luma Trio',
    shortTag: 'Adaptive',
    description: 'Hero + 2 collage that adapts bottom macro crops to scene lighting',
    accentGradient: 'from-sky-300 via-indigo-400 to-amber-300',
    swatchColor: '#60a5fa',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'luma-trio',
        layoutMode: 'luma-trio',
        splitY: 0.56,
        gapPx: 5,
        dividerColor: '#09090d',
        effectStrength: 85,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.04, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.02, rotationDeg: -90 },
        br: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.02, rotationDeg: 90 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'palette-2x2',
    name: 'Mood 2×2',
    shortTag: 'Adaptive',
    description: 'Gallery 2×2 with 4 tone variations pulled live from your video',
    accentGradient: 'from-teal-300 via-amber-300 to-rose-400',
    swatchColor: '#2dd4bf',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'palette-2x2',
        layoutMode: 'palette-2x2',
        gapPx: 10,
        cornerRadius: 16,
        effectStrength: 88,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'eyes', zoom: 1.9, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'lips', zoom: 2.0, offsetX: 0, offsetY: 0.02, rotationDeg: -90 },
        br: { anchorMode: 'face', zoom: 1.95, offsetX: 0, offsetY: 0.02, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'auto-grade',
    name: 'Auto Grade',
    shortTag: 'Adaptive',
    description: 'Analyzes histogram, white balance & face exposure live',
    accentGradient: 'from-emerald-300 via-cyan-400 to-sky-700',
    swatchColor: '#22d3ee',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'auto-grade',
        layoutMode: 'auto-grade',
        effectStrength: 82,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'palette-frame',
    name: 'Palette Frame',
    shortTag: 'Adaptive',
    description: 'Extracts 4 live dominant colors into a gallery matte & bar',
    accentGradient: 'from-amber-200 via-teal-400 to-slate-900',
    swatchColor: '#2dd4bf',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'palette-frame',
        layoutMode: 'palette-frame',
        effectStrength: 85,
        cornerRadius: 22,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 105 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'face-spotlight',
    name: 'Face Light',
    shortTag: 'Adaptive',
    description: 'Balances backlit or dim faces against background light',
    accentGradient: 'from-amber-200 via-rose-300 to-zinc-900',
    swatchColor: '#fde68a',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'face-spotlight',
        layoutMode: 'face-spotlight',
        effectStrength: 80,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'luma-glow',
    name: 'Luma Glow',
    shortTag: 'Adaptive',
    description: 'Tracks real bright highlights & adds color-matched halation',
    accentGradient: 'from-yellow-100 via-amber-300 to-orange-700',
    swatchColor: '#fcd34d',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'luma-glow',
        layoutMode: 'luma-glow',
        effectStrength: 78,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'smart-mood',
    name: 'Smart Mood',
    shortTag: 'Adaptive',
    description: 'Auto-detects Night, Golden, Cool, Daylight or Flat footage',
    accentGradient: 'from-sky-300 via-indigo-400 to-amber-400',
    swatchColor: '#818cf8',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'smart-mood',
        layoutMode: 'smart-mood',
        effectStrength: 85,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'motion-pulse',
    name: 'Motion Pulse',
    shortTag: 'Adaptive',
    description: 'Reacts to real movement with dynamic zoom, glow & RGB fringe',
    accentGradient: 'from-cyan-300 via-violet-500 to-fuchsia-700',
    swatchColor: '#a78bfa',
    adaptive: true,
    defaults: {
      layout: makeLayout({
        presetId: 'motion-pulse',
        layoutMode: 'motion-pulse',
        effectStrength: 80,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 106, saturation: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'enl-stack',
    name: 'Eyes Nose Lips',
    shortTag: 'ENL',
    description: '3 stacked macro strips locked on eyes, nose & lips',
    accentGradient: 'from-rose-400 via-amber-400 to-orange-700',
    swatchColor: '#fb923c',
    defaults: {
      layout: makeLayout({
        presetId: 'enl-stack',
        layoutMode: 'enl-stack',
        gapPx: 4,
        dividerColor: '#000000',
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'eyes', zoom: 1.9, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'nose', zoom: 2.3, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 2.35, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 106, saturation: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'eyes-banner',
    name: 'Eyes Bar',
    shortTag: 'Cut',
    description: 'Dark moody portrait sliced by a glowing macro eyes bar',
    accentGradient: 'from-sky-400 via-zinc-700 to-zinc-950',
    swatchColor: '#38bdf8',
    defaults: {
      layout: makeLayout({
        presetId: 'eyes-banner',
        layoutMode: 'eyes-banner',
        gapPx: 5,
        dividerColor: '#ffffff',
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'eyes', zoom: 1.95, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 110 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'eye-lip-trio',
    name: 'Dual Eye + Lip',
    shortTag: 'Anatomy',
    description: 'Left eye + right eye close-ups over full-width macro lips',
    accentGradient: 'from-fuchsia-400 via-pink-500 to-zinc-900',
    swatchColor: '#f472b6',
    defaults: {
      layout: makeLayout({
        presetId: 'eye-lip-trio',
        layoutMode: 'eye-lip-trio',
        splitX: 0.5,
        splitY: 0.48,
        gapPx: 4,
        dividerColor: '#000000',
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'leftEye', zoom: 2.35, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'rightEye', zoom: 2.35, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'lips', zoom: 2.1, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 108, saturation: 108 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'beat-zoom-edit',
    name: 'Beat Zoom',
    shortTag: 'AutoCut',
    description: 'Auto punch-cuts between eyes, lips, nose & full with flash',
    accentGradient: 'from-amber-400 via-red-500 to-zinc-950',
    swatchColor: '#f97316',
    defaults: {
      layout: makeLayout({
        presetId: 'beat-zoom-edit',
        layoutMode: 'beat-zoom',
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 110, saturation: 110 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'face-mosaic',
    name: 'Face Mosaic',
    shortTag: 'Editorial',
    description: 'Full tall portrait left + stacked eyes/nose/lips column right',
    accentGradient: 'from-teal-300 via-emerald-600 to-zinc-950',
    swatchColor: '#2dd4bf',
    defaults: {
      layout: makeLayout({
        presetId: 'face-mosaic',
        layoutMode: 'mosaic-5',
        splitX: 0.56,
        gapPx: 4,
        dividerColor: '#000000',
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.05, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'eyes', zoom: 1.65, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        bl: { anchorMode: 'nose', zoom: 2.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 1.9, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'echo-bars',
    name: 'Echo Slices',
    shortTag: '5-Slice',
    description: '5 stepped bands alternating eyes & rotated lip twins',
    accentGradient: 'from-violet-400 via-indigo-500 to-zinc-950',
    swatchColor: '#a78bfa',
    defaults: {
      layout: makeLayout({
        presetId: 'echo-bars',
        layoutMode: 'echo-bars',
        gapPx: 3,
        dividerColor: '#09090d',
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'eyes', zoom: 1.55, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'lips', zoom: 2.1, offsetX: 0, offsetY: 0, rotationDeg: -90 },
        bl: { anchorMode: 'face', zoom: 1.5, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 2.1, offsetX: 0, offsetY: 0, rotationDeg: 90 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 108 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'vhs-90s',
    name: '90s VHS Cam',
    shortTag: 'VHS',
    description: 'Camcorder scanlines, REC blink, date stamp & tracking bar',
    accentGradient: 'from-emerald-500 via-zinc-800 to-red-600/80',
    swatchColor: '#ef4444',
    defaults: {
      layout: makeLayout({
        presetId: 'vhs-90s',
        layoutMode: 'vhs-cam',
        visualEffect: 'rgb-split',
        effectStrength: 58,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.02, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'warm-lens',
        warmth: 14,
        brightness: 102,
        contrast: 108,
        saturation: 88,
        glow: 18,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'kirakira-sparkle',
    name: 'KiraKira',
    shortTag: 'Sparkle',
    description: 'Iconic twinkling diamond starbursts & soft skin glow',
    accentGradient: 'from-amber-200 via-yellow-300 to-rose-400',
    swatchColor: '#fef08a',
    defaults: {
      layout: makeLayout({
        presetId: 'kirakira-sparkle',
        layoutMode: 'kirakira',
        visualEffect: 'vignette',
        effectStrength: 22,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'dreamy',
        warmth: 16,
        brightness: 108,
        contrast: 96,
        saturation: 110,
        glow: 44,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'disposable-cam',
    name: 'Disposable',
    shortTag: 'Flash',
    description: 'Huji/Kodak light leaks, heavy grain & orange date stamp',
    accentGradient: 'from-orange-500 via-red-500/80 to-stone-900',
    swatchColor: '#fb923c',
    defaults: {
      layout: makeLayout({
        presetId: 'disposable-cam',
        layoutMode: 'disposable',
        visualEffect: 'film-grain',
        effectStrength: 70,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'warm-lens',
        warmth: 42,
        brightness: 106,
        contrast: 114,
        saturation: 116,
        glow: 22,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'y2k-blush',
    name: 'Y2K Blush',
    shortTag: 'Soft',
    description: 'Face-locked rosy cheek blush & floating butterflies',
    accentGradient: 'from-pink-300 via-rose-400 to-purple-400',
    swatchColor: '#f9a8d4',
    defaults: {
      layout: makeLayout({
        presetId: 'y2k-blush',
        layoutMode: 'y2k-blush',
        visualEffect: 'vignette',
        effectStrength: 20,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'dreamy',
        warmth: 18,
        brightness: 107,
        contrast: 95,
        saturation: 112,
        glow: 34,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'fisheye-90s',
    name: 'Fisheye 90s',
    shortTag: 'Wide',
    description: 'Real WebGL curved skate-video bubble lens distortion',
    accentGradient: 'from-indigo-400 via-sky-500 to-zinc-950',
    swatchColor: '#818cf8',
    defaults: {
      layout: makeLayout({
        presetId: 'fisheye-90s',
        layoutMode: 'fisheye',
        visualEffect: 'film-grain',
        effectStrength: 30,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'original',
        warmth: -4,
        brightness: 103,
        contrast: 112,
        saturation: 112,
        glow: 10,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'booth-4',
    name: 'Photo Booth',
    shortTag: '4-Strip',
    description: 'Arcade 4-frame vertical strip with white margins',
    accentGradient: 'from-stone-100 via-zinc-300 to-stone-700',
    swatchColor: '#f5f5f4',
    defaults: {
      layout: makeLayout({
        presetId: 'booth-4',
        layoutMode: 'booth-4',
        gapPx: 14,
        dividerColor: '#fafaf9',
        cornerRadius: 12,
        visualEffect: 'film-grain',
        effectStrength: 24,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.05, offsetX: 0, offsetY: -0.04, rotationDeg: 0 },
        tr: { anchorMode: 'face', zoom: 1.65, offsetX: 0, offsetY: -0.07, rotationDeg: 0 },
        bl: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.01, rotationDeg: 0 },
        br: { anchorMode: 'face', zoom: 1.35, offsetX: 0, offsetY: 0.02, rotationDeg: 0, flipX: true },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'film-35mm',
    name: 'Film 35mm',
    shortTag: 'Analog',
    description: 'Sprocket-hole Kodak strip with 3 stacked gates & grain',
    accentGradient: 'from-amber-600 via-orange-700 to-stone-900',
    swatchColor: '#d97706',
    defaults: {
      layout: makeLayout({
        presetId: 'film-35mm',
        layoutMode: 'film-strip',
        gapPx: 14,
        dividerColor: '#0c0a09',
        visualEffect: 'film-grain',
        effectStrength: 62,
        cornerRadius: 16,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.55, offsetX: 0, offsetY: -0.06, rotationDeg: 0 },
        bl: { anchorMode: 'full', zoom: 1.05, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 2.0, offsetX: 0, offsetY: 0.01, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'warm-lens',
        warmth: 34,
        brightness: 102,
        contrast: 108,
        saturation: 96,
        glow: 14,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'polaroid-duo',
    name: 'Polaroid Duo',
    shortTag: 'Instant',
    description: 'Tilted white instant-photo frames over blurred video',
    accentGradient: 'from-stone-200 via-amber-200 to-stone-700',
    swatchColor: '#fde68a',
    defaults: {
      layout: makeLayout({
        presetId: 'polaroid-duo',
        layoutMode: 'polaroid-pip',
        backdropBlur: true,
        visualEffect: 'vignette',
        effectStrength: 45,
        cornerRadius: 10,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.02, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'lips', zoom: 1.9, offsetX: 0, offsetY: 0.01, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'warm-lens',
        warmth: 22,
        brightness: 105,
        contrast: 96,
        saturation: 106,
        glow: 18,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'diagonal-slash',
    name: 'Diagonal Cut',
    shortTag: 'Slash',
    description: 'Sharp angled editorial split: portrait vs macro face',
    accentGradient: 'from-cyan-500 via-blue-600 to-zinc-900',
    swatchColor: '#22d3ee',
    defaults: {
      layout: makeLayout({
        presetId: 'diagonal-slash',
        layoutMode: 'diagonal',
        splitY: 0.5,
        gapPx: 6,
        dividerColor: '#ffffff',
        visualEffect: 'vignette',
        effectStrength: 35,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.05, offsetX: 0, offsetY: -0.04, rotationDeg: 0 },
        tr: { anchorMode: 'face', zoom: 1.85, offsetX: 0, offsetY: 0.04, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 108, saturation: 106 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'kaleido-mirror',
    name: 'Kaleidoscope',
    shortTag: 'Mirror',
    description: '4-way seamless butterfly reflection locked on face',
    accentGradient: 'from-violet-500 via-fuchsia-500 to-indigo-950',
    swatchColor: '#c084fc',
    defaults: {
      layout: makeLayout({
        presetId: 'kaleido-mirror',
        layoutMode: 'kaleido-4',
        splitX: 0.5,
        splitY: 0.5,
        gapPx: 0,
        visualEffect: 'vignette',
        effectStrength: 42,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.45, offsetX: 0.05, offsetY: 0.02, rotationDeg: 0, flipX: false, flipY: false },
        tr: { anchorMode: 'face', zoom: 1.45, offsetX: 0.05, offsetY: 0.02, rotationDeg: 0, flipX: true, flipY: false },
        bl: { anchorMode: 'face', zoom: 1.45, offsetX: 0.05, offsetY: 0.02, rotationDeg: 0, flipX: false, flipY: true },
        br: { anchorMode: 'face', zoom: 1.45, offsetX: 0.05, offsetY: 0.02, rotationDeg: 0, flipX: true, flipY: true },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'dreamy',
        warmth: 10,
        brightness: 104,
        contrast: 108,
        saturation: 118,
        glow: 32,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'heart-cutout',
    name: 'Heart Focus',
    shortTag: 'Heart',
    description: 'Live heart-shaped cutout over blurred ambient video',
    accentGradient: 'from-rose-400 via-pink-500 to-rose-950',
    swatchColor: '#fb7185',
    defaults: {
      layout: makeLayout({
        presetId: 'heart-cutout',
        layoutMode: 'center-heart',
        backdropBlur: true,
        gapPx: 6,
        dividerColor: '#fff1f2',
        visualEffect: 'vignette',
        effectStrength: 48,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.05, offsetX: 0, offsetY: -0.06, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'dreamy',
        warmth: 20,
        brightness: 106,
        contrast: 96,
        saturation: 112,
        glow: 36,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'tri-arch',
    name: 'Tri-Arch',
    shortTag: 'Portal',
    description: 'Tall arch window flanked by floating eye & lip bubbles',
    accentGradient: 'from-emerald-300 via-teal-500 to-slate-900',
    swatchColor: '#5eead4',
    defaults: {
      layout: makeLayout({
        presetId: 'tri-arch',
        layoutMode: 'tri-arch',
        backdropBlur: true,
        gapPx: 6,
        dividerColor: '#f8fafc',
        visualEffect: 'vignette',
        effectStrength: 40,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.15, offsetX: 0, offsetY: 0.0, rotationDeg: 0 },
        bl: { anchorMode: 'face', zoom: 2.35, offsetX: 0, offsetY: -0.05, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 2.1, offsetX: 0, offsetY: 0.01, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS['warm-lens'].values, warmth: 18, glow: 20 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'editorial-pip',
    name: 'Editorial PIP',
    shortTag: 'Magazine',
    description: 'Full portrait + viewfinder frame + floating macro card',
    accentGradient: 'from-amber-300 via-rose-400 to-zinc-900',
    swatchColor: '#fcd34d',
    defaults: {
      layout: makeLayout({
        presetId: 'editorial-pip',
        layoutMode: 'pip-corner',
        cornerRadius: 28,
        gapPx: 5,
        dividerColor: '#ffffff',
        showViewfinder: true,
        visualEffect: 'vignette',
        effectStrength: 38,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.01, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values, contrast: 105, saturation: 104 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'cinema-strip',
    name: 'Cinema 3',
    shortTag: 'Strip',
    description: 'Three stacked widescreen bands: eyes, face & lips',
    accentGradient: 'from-sky-400 via-blue-700 to-zinc-950',
    swatchColor: '#60a5fa',
    defaults: {
      layout: makeLayout({
        presetId: 'cinema-strip',
        layoutMode: 'strip-3',
        gapPx: 8,
        dividerColor: '#000000',
        visualEffect: 'film-grain',
        effectStrength: 28,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.75, offsetX: 0, offsetY: -0.08, rotationDeg: 0 },
        bl: { anchorMode: 'full', zoom: 1.15, offsetX: 0, offsetY: -0.02, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 2.05, offsetX: 0, offsetY: 0.01, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'original',
        warmth: -8,
        brightness: 100,
        contrast: 112,
        saturation: 92,
        glow: 8,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'glitch-slices',
    name: 'Glitch Slices',
    shortTag: 'RGB',
    description: 'Staggered slice panels with chromatic RGB fringe',
    accentGradient: 'from-cyan-400 via-fuchsia-500 to-zinc-950',
    swatchColor: '#f472b6',
    defaults: {
      layout: makeLayout({
        presetId: 'glitch-slices',
        layoutMode: 'strip-3-offset',
        gapPx: 10,
        dividerColor: '#09090d',
        visualEffect: 'rgb-split',
        effectStrength: 70,
        showViewfinder: true,
        cornerRadius: 12,
      }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.5, offsetX: -0.04, offsetY: -0.07, rotationDeg: 0 },
        bl: { anchorMode: 'face', zoom: 1.35, offsetX: 0.03, offsetY: 0, rotationDeg: 0 },
        br: { anchorMode: 'lips', zoom: 2.1, offsetX: -0.03, offsetY: 0.01, rotationDeg: 0 },
      }),
      linkLipTwins: false,
      filter: {
        preset: 'original',
        warmth: -12,
        brightness: 103,
        contrast: 118,
        saturation: 122,
        glow: 12,
      },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'hero-twins',
    name: 'Hero + Twins',
    shortTag: 'Hero',
    description: 'Full top frame over mirrored lip close-ups',
    accentGradient: 'from-rose-500/80 via-pink-500/60 to-zinc-900',
    swatchColor: '#f43f5e',
    defaults: {
      layout: makeLayout({ presetId: 'hero-twins', layoutMode: 'triple-hero', splitY: 0.56 }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.15, offsetX: 0, offsetY: 0.0, rotationDeg: 0 },
        bl: { anchorMode: 'lips', zoom: 1.9, offsetX: 0, offsetY: 0.025, rotationDeg: -90 },
        br: { anchorMode: 'lips', zoom: 1.9, offsetX: 0, offsetY: 0.025, rotationDeg: 90 },
      }),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS['warm-lens'].values, warmth: 20, glow: 16 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'split-duo',
    name: 'Side Split',
    shortTag: 'Duo',
    description: 'Full portrait left + mirrored close-up face right',
    accentGradient: 'from-sky-500/70 via-indigo-500/60 to-zinc-900',
    swatchColor: '#38bdf8',
    defaults: {
      layout: makeLayout({ presetId: 'split-duo', layoutMode: 'split-v', splitX: 0.5 }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0 },
        tr: { anchorMode: 'face', zoom: 1.65, offsetX: 0, offsetY: 0.01, rotationDeg: 0, flipX: true },
      }),
      linkLipTwins: false,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'dreamy-grid',
    name: 'Dreamy Grid',
    shortTag: 'Bloom',
    description: 'Soft halo glow 2×2 with crisp white hairline divider',
    accentGradient: 'from-rose-200 via-amber-200 to-zinc-700',
    swatchColor: '#fda4af',
    defaults: {
      layout: makeLayout({
        presetId: 'dreamy-grid',
        layoutMode: '2x2',
        gapPx: 5,
        dividerColor: '#ffffff',
        visualEffect: 'vignette',
        effectStrength: 24,
      }),
      quadrants: cloneQuadrants(REFERENCE_QUADRANTS),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS.dreamy.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'noir-frame',
    name: 'Noir 2×2',
    shortTag: 'B&W',
    description: 'High-contrast monochrome film split with grain & vignette',
    accentGradient: 'from-zinc-200 via-zinc-500 to-black',
    swatchColor: '#e4e4e7',
    defaults: {
      layout: makeLayout({
        presetId: 'noir-frame',
        layoutMode: '2x2',
        gapPx: 4,
        dividerColor: '#000000',
        visualEffect: 'film-grain',
        effectStrength: 55,
      }),
      quadrants: cloneQuadrants(REFERENCE_QUADRANTS),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS.mono.values },
      overlay: { ...NO_OVERLAY },
    },
  },
];

export const LAYOUT_MODE_OPTIONS: Array<{ id: LayoutMode; label: string }> = [
  { id: '2x2', label: '2×2' },
  { id: 'adaptive-2x2', label: 'Smart2×2' },
  { id: 'focus-grid', label: 'Spot2×2' },
  { id: 'motion-split', label: 'Move2×2' },
  { id: 'luma-trio', label: 'LumaTrio' },
  { id: 'palette-2x2', label: 'Mood2×2' },
  { id: 'auto-grade', label: 'AutoGrade' },
  { id: 'palette-frame', label: 'Palette' },
  { id: 'face-spotlight', label: 'FaceLight' },
  { id: 'luma-glow', label: 'LumaGlow' },
  { id: 'smart-mood', label: 'SmartMood' },
  { id: 'motion-pulse', label: 'Motion' },
  { id: 'enl-stack', label: 'E-N-L' },
  { id: 'eyes-banner', label: 'Eye Bar' },
  { id: 'eye-lip-trio', label: '2E+Lip' },
  { id: 'beat-zoom', label: 'BeatCut' },
  { id: 'mosaic-5', label: 'Mosaic' },
  { id: 'echo-bars', label: '5-Echo' },
  { id: 'vhs-cam', label: 'VHS' },
  { id: 'kirakira', label: 'Sparkle' },
  { id: 'disposable', label: 'Flash' },
  { id: 'y2k-blush', label: 'Blush' },
  { id: 'fisheye', label: 'Fisheye' },
  { id: 'booth-4', label: 'Booth 4' },
  { id: 'film-strip', label: '35mm' },
  { id: 'polaroid-pip', label: 'Polaroid' },
  { id: 'diagonal', label: 'Slash' },
  { id: 'kaleido-4', label: 'Kaleido' },
  { id: 'center-heart', label: 'Heart' },
  { id: 'tri-arch', label: 'Arch' },
  { id: 'pip-corner', label: 'PIP' },
  { id: 'strip-3', label: 'Strip 3' },
  { id: 'strip-3-offset', label: 'Glitch' },
  { id: 'triple-hero', label: 'Hero+2' },
  { id: 'split-v', label: 'Split V' },
  { id: 'split-h', label: 'Split H' },
];

export const VISUAL_EFFECT_OPTIONS: Array<{ id: VisualEffect; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'vignette', label: 'Vignette' },
  { id: 'film-grain', label: 'Grain' },
  { id: 'rgb-split', label: 'RGB' },
];

export const EMOJI_PRESET_CHIPS = ['🤍✨🌻', '✨❤️✨', '🥀🤍', '🦋✨', '💫🖤'];

export function createInitialVariationMap(): Record<string, VariationSettings> {
  const map: Record<string, VariationSettings> = {};
  for (const v of VARIATION_PRESETS) {
    map[v.id] = cloneVariationSettings(v.defaults);
  }
  return map;
}

export function isVariationModified(id: string, current: VariationSettings): boolean {
  const def = VARIATION_PRESETS.find((v) => v.id === id);
  if (!def) return false;
  return JSON.stringify(current) !== JSON.stringify(def.defaults);
}

export function cloneReferenceQuadrants(): Record<QuadrantId, QuadrantConfig> {
  return cloneQuadrants(REFERENCE_QUADRANTS);
}

export function createInitialEditorState(): EditorState {
  const first = cloneVariationSettings(VARIATION_PRESETS[0].defaults);
  return {
    ...first,
    tracking: {
      enabled: true,
      mode: 'locked',
      smoothing: 0.22,
    },
    exportResolution: '1080p',
    showGuides: false,
  };
}
