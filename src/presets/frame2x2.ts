import type {
  EditorState,
  FaceAnchors,
  FilterConfig,
  FilterPresetId,
  LayoutConfig,
  QuadrantConfig,
  QuadrantId,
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
    description: 'Golden skin tone & soft glow like the reference',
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

export interface LayoutPresetDefinition {
  id: string;
  label: string;
  description: string;
  layout: Partial<LayoutConfig>;
  quadrants: Record<QuadrantId, Omit<QuadrantConfig, 'id' | 'label'>>;
}

export const QUADRANT_LABELS: Record<QuadrantId, string> = {
  tl: 'Top Left',
  tr: 'Top Right',
  bl: 'Bottom Left',
  br: 'Bottom Right',
};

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

export const LAYOUT_PRESETS: LayoutPresetDefinition[] = [
  {
    id: 'frame-reference',
    label: 'FRAME 2×2',
    description: 'Exact 50/50 split from reference screenshot',
    layout: {
      presetId: 'frame-reference',
      splitX: 0.5,
      splitY: 0.5,
      gapPx: 0,
      dividerColor: '#ffffff',
    },
    quadrants: {
      tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0, flipX: false, flipY: false },
      tr: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.025, rotationDeg: -90, flipX: false, flipY: false },
      bl: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.025, rotationDeg: 90, flipX: false, flipY: false },
      br: { anchorMode: 'face', zoom: 2.05, offsetX: 0.02, offsetY: 0.03, rotationDeg: 0, flipX: false, flipY: false },
    },
  },
  {
    id: 'flipped-twins',
    label: 'Outward Lips',
    description: 'Swaps TR/BL rotation angles (+90° / -90°)',
    layout: {
      presetId: 'flipped-twins',
      splitX: 0.5,
      splitY: 0.5,
      gapPx: 0,
      dividerColor: '#ffffff',
    },
    quadrants: {
      tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0, flipX: false, flipY: false },
      tr: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.025, rotationDeg: 90, flipX: false, flipY: false },
      bl: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.025, rotationDeg: -90, flipX: false, flipY: false },
      br: { anchorMode: 'face', zoom: 2.05, offsetX: 0.02, offsetY: 0.03, rotationDeg: 0, flipX: false, flipY: false },
    },
  },
  {
    id: 'framed-border',
    label: 'Clean Hairline',
    description: 'Same 2×2 layout with crisp hairline divider',
    layout: {
      presetId: 'framed-border',
      splitX: 0.5,
      splitY: 0.5,
      gapPx: 4,
      dividerColor: '#ffffff',
    },
    quadrants: {
      tl: { anchorMode: 'full', zoom: 1.0, offsetX: 0, offsetY: 0, rotationDeg: 0, flipX: false, flipY: false },
      tr: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.025, rotationDeg: -90, flipX: false, flipY: false },
      bl: { anchorMode: 'lips', zoom: 1.95, offsetX: 0, offsetY: 0.025, rotationDeg: 90, flipX: false, flipY: false },
      br: { anchorMode: 'face', zoom: 2.05, offsetX: 0.02, offsetY: 0.03, rotationDeg: 0, flipX: false, flipY: false },
    },
  },
];

export const EMOJI_PRESET_CHIPS = ['🤍✨🌻', '✨❤️✨', '🥀🤍', '🦋✨', '💫🖤'];

export function cloneReferenceQuadrants(): Record<QuadrantId, QuadrantConfig> {
  return {
    tl: { ...REFERENCE_QUADRANTS.tl },
    tr: { ...REFERENCE_QUADRANTS.tr },
    bl: { ...REFERENCE_QUADRANTS.bl },
    br: { ...REFERENCE_QUADRANTS.br },
  };
}

export function createInitialEditorState(): EditorState {
  return {
    layout: {
      presetId: 'frame-reference',
      aspectRatio: '9:16',
      splitX: 0.5,
      splitY: 0.5,
      gapPx: 0,
      dividerColor: '#ffffff',
    },
    quadrants: cloneReferenceQuadrants(),
    linkLipTwins: true,
    filter: { ...FILTER_PRESETS.original.values },
    overlay: {
      enabled: false,
      centerEmoji: '🤍✨🌻',
      emojiSize: 64,
      caption: '',
    },
    tracking: {
      enabled: true,
      mode: 'locked',
      smoothing: 0.22,
    },
    exportResolution: '1080p',
    showGuides: false,
  };
}
