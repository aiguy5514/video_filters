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
  tl: 'Top Left',
  tr: 'Top Right',
  bl: 'Bottom Left',
  br: 'Bottom Right',
};

export function getActiveQuadrantIds(mode: LayoutMode): QuadrantId[] {
  switch (mode) {
    case 'split-v':
      return ['tl', 'tr'];
    case 'split-h':
      return ['tl', 'bl'];
    case 'triple-hero':
      return ['tl', 'bl', 'br'];
    case '2x2':
    default:
      return ['tl', 'tr', 'bl', 'br'];
  }
}

export function getTwinPair(mode: LayoutMode): [QuadrantId, QuadrantId] | null {
  if (mode === '2x2') return ['tr', 'bl'];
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
    ...overrides,
  };
}

const NO_OVERLAY = {
  enabled: false,
  centerEmoji: '🤍✨🌻',
  emojiSize: 64,
  caption: '',
};

export const VARIATION_PRESETS: VariationDefinition[] = [
  {
    id: 'frame-reference',
    name: 'FRAME 2×2',
    shortTag: '2×2',
    description: 'Exact 50/50 split from reference screenshot',
    accentGradient: 'from-zinc-700 via-zinc-800 to-zinc-900',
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
    id: 'golden-lens',
    name: 'Golden Lens',
    shortTag: 'Warm',
    description: 'Reference 2×2 with golden skin tone & soft glow',
    accentGradient: 'from-amber-500/80 via-orange-500/60 to-amber-900/80',
    swatchColor: '#f59e0b',
    defaults: {
      layout: makeLayout({ presetId: 'golden-lens', layoutMode: '2x2' }),
      quadrants: cloneQuadrants(REFERENCE_QUADRANTS),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS['warm-lens'].values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'split-duo',
    name: 'Side Split',
    shortTag: 'Duo',
    description: 'Full portrait left + macro face close-up right',
    accentGradient: 'from-sky-500/60 via-indigo-500/50 to-zinc-900',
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
    id: 'hero-twins',
    name: 'Hero + Twins',
    shortTag: 'Hero',
    description: 'Full top frame over mirrored lip close-ups',
    accentGradient: 'from-rose-500/70 via-pink-500/50 to-zinc-900',
    swatchColor: '#fb7185',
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
    id: 'quad-macro',
    name: 'Macro Quad',
    shortTag: 'Macro',
    description: 'Four tight close-ups: eyes, face & lip twins',
    accentGradient: 'from-fuchsia-500/60 via-purple-600/50 to-zinc-900',
    swatchColor: '#e879f9',
    defaults: {
      layout: makeLayout({ presetId: 'quad-macro', layoutMode: '2x2' }),
      quadrants: makeQuadrants({
        tl: { anchorMode: 'face', zoom: 1.85, offsetX: 0, offsetY: 0.01, rotationDeg: 0, flipX: false },
        tr: { anchorMode: 'lips', zoom: 2.15, offsetX: 0, offsetY: 0.025, rotationDeg: -90 },
        bl: { anchorMode: 'lips', zoom: 2.15, offsetX: 0, offsetY: 0.025, rotationDeg: 90 },
        br: { anchorMode: 'face', zoom: 2.1, offsetX: 0, offsetY: 0.02, rotationDeg: 0, flipX: true },
      }),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS.original.values, contrast: 105, saturation: 108 },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'outward-lips',
    name: 'Outward Lips',
    shortTag: 'Flip',
    description: 'Swaps TR/BL rotation angles (+90° / -90°)',
    accentGradient: 'from-emerald-500/60 via-teal-600/50 to-zinc-900',
    swatchColor: '#34d399',
    defaults: {
      layout: makeLayout({ presetId: 'outward-lips', layoutMode: '2x2' }),
      quadrants: makeQuadrants({
        tr: { rotationDeg: 90 },
        bl: { rotationDeg: -90 },
      }),
      linkLipTwins: true,
      filter: { ...FILTER_PRESETS.original.values },
      overlay: { ...NO_OVERLAY },
    },
  },
  {
    id: 'dreamy-grid',
    name: 'Dreamy Grid',
    shortTag: 'Glow',
    description: 'Crisp white hairline divider with airy bloom',
    accentGradient: 'from-rose-300/70 via-amber-200/50 to-zinc-800',
    swatchColor: '#fda4af',
    defaults: {
      layout: makeLayout({
        presetId: 'dreamy-grid',
        layoutMode: '2x2',
        gapPx: 5,
        dividerColor: '#ffffff',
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
    description: 'High-contrast monochrome film split',
    accentGradient: 'from-zinc-300/60 via-zinc-600/60 to-black',
    swatchColor: '#d4d4d8',
    defaults: {
      layout: makeLayout({
        presetId: 'noir-frame',
        layoutMode: '2x2',
        gapPx: 3,
        dividerColor: '#000000',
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
  { id: 'split-v', label: 'Split V' },
  { id: 'split-h', label: 'Split H' },
  { id: 'triple-hero', label: 'Hero+2' },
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
