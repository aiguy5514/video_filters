import type {
  AspectRatioOption,
  EditorState,
  FaceAnchors,
  FilterConfig,
  LayoutConfig,
  QuadrantConfig,
  QuadrantId,
  QuadrantRect,
} from '../types/editor';

export function getOutputDimensions(
  aspectRatio: AspectRatioOption,
  sourceWidth: number,
  sourceHeight: number,
  resolution: '720p' | '1080p',
): { width: number; height: number } {
  const shortEdge = resolution === '1080p' ? 1080 : 720;

  let ratio = 9 / 16;
  switch (aspectRatio) {
    case '9:16':
      ratio = 9 / 16;
      break;
    case '4:5':
      ratio = 4 / 5;
      break;
    case '1:1':
      ratio = 1;
      break;
    case 'source':
      ratio = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 9 / 16;
      break;
  }

  let width: number;
  let height: number;
  if (ratio <= 1) {
    width = shortEdge;
    height = Math.round(shortEdge / ratio);
  } else {
    height = shortEdge;
    width = Math.round(shortEdge * ratio);
  }

  // Ensure even dimensions required by H.264 / yuv420p encoders
  width = width % 2 === 0 ? width : width + 1;
  height = height % 2 === 0 ? height : height + 1;
  return { width, height };
}

export function getQuadrantRects(
  width: number,
  height: number,
  layout: LayoutConfig,
): QuadrantRect[] {
  const splitX = Math.round(width * layout.splitX);
  const splitY = Math.round(height * layout.splitY);
  const gap = Math.max(0, (layout.gapPx / 1080) * width);
  const halfGap = gap / 2;

  switch (layout.layoutMode) {
    case 'split-v':
      return [
        { id: 'tl', x: 0, y: 0, w: Math.max(1, splitX - halfGap), h: height },
        { id: 'tr', x: splitX + halfGap, y: 0, w: Math.max(1, width - splitX - halfGap), h: height },
      ];
    case 'split-h':
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: Math.max(1, splitY - halfGap) },
        { id: 'bl', x: 0, y: splitY + halfGap, w: width, h: Math.max(1, height - splitY - halfGap) },
      ];
    case 'triple-hero':
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: Math.max(1, splitY - halfGap) },
        {
          id: 'bl',
          x: 0,
          y: splitY + halfGap,
          w: Math.max(1, splitX - halfGap),
          h: Math.max(1, height - splitY - halfGap),
        },
        {
          id: 'br',
          x: splitX + halfGap,
          y: splitY + halfGap,
          w: Math.max(1, width - splitX - halfGap),
          h: Math.max(1, height - splitY - halfGap),
        },
      ];
    case '2x2':
    default:
      return [
        { id: 'tl', x: 0, y: 0, w: Math.max(1, splitX - halfGap), h: Math.max(1, splitY - halfGap) },
        {
          id: 'tr',
          x: splitX + halfGap,
          y: 0,
          w: Math.max(1, width - splitX - halfGap),
          h: Math.max(1, splitY - halfGap),
        },
        {
          id: 'bl',
          x: 0,
          y: splitY + halfGap,
          w: Math.max(1, splitX - halfGap),
          h: Math.max(1, height - splitY - halfGap),
        },
        {
          id: 'br',
          x: splitX + halfGap,
          y: splitY + halfGap,
          w: Math.max(1, width - splitX - halfGap),
          h: Math.max(1, height - splitY - halfGap),
        },
      ];
  }
}

export function getQuadrantAtPoint(
  x: number,
  y: number,
  width: number,
  height: number,
  layout: LayoutConfig,
): QuadrantId {
  const sx = width * layout.splitX;
  const sy = height * layout.splitY;
  switch (layout.layoutMode) {
    case 'split-v':
      return x < sx ? 'tl' : 'tr';
    case 'split-h':
      return y < sy ? 'tl' : 'bl';
    case 'triple-hero':
      if (y < sy) return 'tl';
      return x < sx ? 'bl' : 'br';
    case '2x2':
    default:
      if (y < sy) return x < sx ? 'tl' : 'tr';
      return x < sx ? 'bl' : 'br';
  }
}

export function resolveAnchorPoint(
  q: QuadrantConfig,
  anchors: FaceAnchors,
): { x: number; y: number } {
  switch (q.anchorMode) {
    case 'lips':
      return anchors.lips;
    case 'face':
      return anchors.face;
    case 'full':
    case 'manual':
    default:
      return { x: 0.5, y: 0.5 };
  }
}

/**
 * Computes the adaptive zoom multiplier for detected face sizes so far-away subjects
 * still produce a tight lip/face close-up matching the reference proportions.
 */
export function computeEffectiveZoom(q: QuadrantConfig, anchors: FaceAnchors): number {
  if (!anchors.detected || q.anchorMode === 'full' || q.anchorMode === 'manual') {
    return Math.max(1.0, q.zoom);
  }
  const refFaceHeight = 0.52;
  const ratio = Math.max(0.75, Math.min(2.2, refFaceHeight / Math.max(0.18, anchors.faceHeight)));
  return Math.max(1.0, q.zoom * ratio);
}

export function computeQuadrantScale(
  rect: QuadrantRect,
  sw: number,
  sh: number,
  q: QuadrantConfig,
  anchors: FaceAnchors,
): { scale: number; reqW: number; reqH: number } {
  const rad = (q.rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  // Minimum unrotated bounding box that covers the rotated destination quadrant
  const reqW = rect.w * cos + rect.h * sin;
  const reqH = rect.w * sin + rect.h * cos;
  const baseScale = Math.max(reqW / sw, reqH / sh);
  const effZoom = computeEffectiveZoom(q, anchors);

  return {
    scale: baseScale * effZoom,
    reqW,
    reqH,
  };
}

/**
 * Converts a screen-space drag delta (in canvas pixels) into normalized source offset deltas,
 * compensating for the quadrant's rotation angle and flip flags so dragging always follows the pointer.
 */
export function screenDeltaToOffsetDelta(
  dxScreen: number,
  dyScreen: number,
  rect: QuadrantRect,
  sw: number,
  sh: number,
  q: QuadrantConfig,
  anchors: FaceAnchors,
): { dOffsetX: number; dOffsetY: number } {
  const { scale } = computeQuadrantScale(rect, sw, sh, q, anchors);
  const rad = (-q.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rx = dxScreen * cos - dyScreen * sin;
  const ry = dxScreen * sin + dyScreen * cos;

  const fx = q.flipX ? -1 : 1;
  const fy = q.flipY ? -1 : 1;

  return {
    dOffsetX: -(rx * fx) / (scale * sw),
    dOffsetY: -(ry * fy) / (scale * sh),
  };
}

function buildFilterString(filter: FilterConfig): string {
  const isOriginal =
    filter.preset === 'original' &&
    filter.warmth === 0 &&
    filter.brightness === 100 &&
    filter.contrast === 100 &&
    filter.saturation === 100;
  if (isOriginal) return 'none';

  const parts: string[] = [];
  if (filter.brightness !== 100) parts.push(`brightness(${filter.brightness}%)`);
  if (filter.contrast !== 100) parts.push(`contrast(${filter.contrast}%)`);
  if (filter.saturation !== 100) parts.push(`saturate(${filter.saturation}%)`);

  if (filter.warmth > 0) {
    const sepiaAmt = Math.min(0.45, (filter.warmth / 100) * 0.36);
    const hueShift = -(filter.warmth / 100) * 6;
    parts.push(`sepia(${sepiaAmt.toFixed(3)})`);
    parts.push(`hue-rotate(${hueShift.toFixed(1)}deg)`);
  } else if (filter.warmth < 0) {
    const hueShift = Math.abs(filter.warmth / 50) * 10;
    parts.push(`hue-rotate(${hueShift.toFixed(1)}deg)`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

function clampCropCenter(
  target: number,
  halfVisibleNormalized: number,
): number {
  if (halfVisibleNormalized >= 0.5) return 0.5;
  return Math.max(halfVisibleNormalized, Math.min(1 - halfVisibleNormalized, target));
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
  sw: number,
  sh: number,
  state: EditorState,
  anchors: FaceAnchors,
  outputW: number,
  outputH: number,
  options?: {
    highlightQuadrant?: QuadrantId | null;
    drawGuides?: boolean;
  },
): void {
  if (sw <= 0 || sh <= 0 || outputW <= 0 || outputH <= 0) return;

  // Fill background (shows through divider gaps when gapPx > 0)
  ctx.save();
  ctx.fillStyle = state.layout.gapPx > 0 ? state.layout.dividerColor : '#000000';
  ctx.fillRect(0, 0, outputW, outputH);

  const rects = getQuadrantRects(outputW, outputH, state.layout);
  const filterStr = buildFilterString(state.filter);

  // Render each quadrant
  for (const rect of rects) {
    const q = state.quadrants[rect.id];
    const anchor = resolveAnchorPoint(q, anchors);
    const { scale, reqW, reqH } = computeQuadrantScale(rect, sw, sh, q, anchors);

    const drawW = sw * scale;
    const drawH = sh * scale;

    const halfVisX = reqW / (2 * drawW);
    const halfVisY = reqH / (2 * drawH);

    // Source center with user offset, clamped so quadrant never reveals black empty borders
    const srcCx = clampCropCenter(anchor.x + q.offsetX, halfVisX);
    const srcCy = clampCropCenter(anchor.y + q.offsetY, halfVisY);

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    // Translate to quadrant center, rotate & flip
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    if (q.rotationDeg !== 0) {
      ctx.rotate((q.rotationDeg * Math.PI) / 180);
    }
    ctx.scale(q.flipX ? -1 : 1, q.flipY ? -1 : 1);

    ctx.filter = filterStr;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.drawImage(
      source,
      -srcCx * drawW,
      -srcCy * drawH,
      drawW,
      drawH,
    );

    ctx.filter = 'none';
    ctx.restore();
  }

  // Optional soft dreamy bloom/glow pass (matches reference lens soft sheen)
  if (state.filter.glow > 0) {
    ctx.save();
    const strength = Math.min(1, state.filter.glow / 100);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = strength * 0.24;
    const glowGrad = ctx.createRadialGradient(
      outputW * 0.5,
      outputH * 0.45,
      outputW * 0.05,
      outputW * 0.5,
      outputH * 0.45,
      outputH * 0.65,
    );
    glowGrad.addColorStop(0, 'rgba(255, 224, 178, 0.9)');
    glowGrad.addColorStop(0.5, 'rgba(255, 200, 150, 0.35)');
    glowGrad.addColorStop(1, 'rgba(255, 190, 130, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, outputW, outputH);
    ctx.restore();
  }

  // Subtle warm highlight wash for Warm Lens preset
  if (state.filter.warmth > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = Math.min(0.28, (state.filter.warmth / 100) * 0.22);
    ctx.fillStyle = '#ffbe78';
    ctx.fillRect(0, 0, outputW, outputH);
    ctx.restore();
  }

  // Optional overlay (center emoji sticker &/or caption)
  if (state.overlay.enabled) {
    const scaleFactor = outputW / 1080;
    const cx = outputW * state.layout.splitX;
    const cy = outputH * state.layout.splitY;

    if (state.overlay.centerEmoji.trim()) {
      const fontSize = Math.max(16, state.overlay.emojiSize * scaleFactor);
      ctx.save();
      ctx.font = `${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 12 * scaleFactor;
      ctx.fillText(state.overlay.centerEmoji.trim(), cx, cy);
      ctx.restore();
    }

    if (state.overlay.caption.trim()) {
      const captionText = state.overlay.caption.trim();
      const fontSize = Math.max(14, 34 * scaleFactor);
      ctx.save();
      ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const textWidth = ctx.measureText(captionText).width;
      const padX = 24 * scaleFactor;
      const padY = 12 * scaleFactor;
      const boxW = textWidth + padX * 2;
      const boxH = fontSize + padY * 2;
      const boxX = outputW / 2 - boxW / 2;
      const boxY = cy - (state.overlay.centerEmoji.trim() ? 64 * scaleFactor : 0) - boxH / 2;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 10 * scaleFactor);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(captionText, outputW / 2, boxY + boxH / 2);
      ctx.restore();
    }
  }

  // Preview-only guides & active quadrant highlight (never rendered on export)
  if (options?.drawGuides) {
    const sx = outputW * state.layout.splitX;
    const sy = outputH * state.layout.splitY;
    const mode = state.layout.layoutMode;

    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.lineWidth = Math.max(1, outputW * 0.0025);
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    if (mode !== 'split-h') {
      ctx.moveTo(sx, mode === 'triple-hero' ? sy : 0);
      ctx.lineTo(sx, outputH);
    }
    if (mode !== 'split-v') {
      ctx.moveTo(0, sy);
      ctx.lineTo(outputW, sy);
    }
    ctx.stroke();

    // Center crosshair dot
    ctx.setLineDash([]);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(
      mode === 'split-h' ? outputW / 2 : sx,
      mode === 'split-v' ? outputH / 2 : sy,
      Math.max(4, outputW * 0.01),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  if (options?.highlightQuadrant) {
    const target = rects.find((r) => r.id === options.highlightQuadrant);
    if (target) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = Math.max(2, outputW * 0.005);
      ctx.strokeRect(
        target.x + ctx.lineWidth / 2,
        target.y + ctx.lineWidth / 2,
        target.w - ctx.lineWidth,
        target.h - ctx.lineWidth,
      );
      ctx.restore();
    }
  }

  ctx.restore();
}
