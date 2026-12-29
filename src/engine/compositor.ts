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
import { renderFisheyeFrame } from './fisheye';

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
    case 'strip-3': {
      const bandH = (height - gap * 2) / 3;
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: Math.max(1, bandH) },
        { id: 'bl', x: 0, y: bandH + gap, w: width, h: Math.max(1, bandH) },
        { id: 'br', x: 0, y: (bandH + gap) * 2, w: width, h: Math.max(1, bandH) },
      ];
    }
    case 'film-strip': {
      const rail = Math.round(width * 0.095);
      const padV = Math.round(height * 0.032);
      const innerW = Math.max(1, width - rail * 2);
      const innerGap = Math.max(gap, width * 0.02);
      const gateH = Math.max(1, (height - padV * 2 - innerGap * 2) / 3);
      return [
        { id: 'tl', x: rail, y: padV, w: innerW, h: gateH },
        { id: 'bl', x: rail, y: padV + gateH + innerGap, w: innerW, h: gateH },
        { id: 'br', x: rail, y: padV + (gateH + innerGap) * 2, w: innerW, h: gateH },
      ];
    }
    case 'strip-3-offset': {
      const padX = Math.round(width * 0.055);
      const shift = Math.round(width * 0.045);
      const padV = Math.round(height * 0.045);
      const innerGap = Math.max(gap, height * 0.018);
      const bandH = Math.max(1, (height - padV * 2 - innerGap * 2) / 3);
      const bandW = Math.max(1, width - padX * 2 - shift);
      return [
        { id: 'tl', x: padX, y: padV, w: bandW, h: bandH },
        { id: 'bl', x: padX + shift, y: padV + bandH + innerGap, w: bandW, h: bandH },
        { id: 'br', x: padX, y: padV + (bandH + innerGap) * 2, w: bandW, h: bandH },
      ];
    }
    case 'polaroid-pip': {
      const mainW = width * 0.72;
      const mainH = mainW * 1.18;
      const pipW = width * 0.44;
      const pipH = pipW * 1.08;
      return [
        { id: 'tl', x: width * 0.08, y: height * 0.11, w: mainW, h: mainH },
        { id: 'tr', x: width * 0.48, y: height * 0.56, w: pipW, h: pipH },
      ];
    }
    case 'pip-corner': {
      const pipW = width * 0.38;
      const pipH = height * 0.29;
      const margin = width * 0.06;
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: height },
        { id: 'tr', x: width - pipW - margin, y: height - pipH - margin * 1.35, w: pipW, h: pipH },
      ];
    }
    case 'tri-arch': {
      const archW = width * 0.68;
      const archH = height * 0.58;
      const bubbleD = width * 0.38;
      return [
        { id: 'tl', x: (width - archW) / 2, y: height * 0.075, w: archW, h: archH },
        { id: 'bl', x: width * 0.08, y: height * 0.64, w: bubbleD, h: bubbleD },
        { id: 'br', x: width - width * 0.08 - bubbleD, y: height * 0.64, w: bubbleD, h: bubbleD },
      ];
    }
    case 'center-heart': {
      const size = Math.min(width, height) * 0.86;
      return [
        { id: 'tl', x: (width - size) / 2, y: (height - size) / 2, w: size, h: size },
      ];
    }
    case 'vhs-cam':
    case 'kirakira':
    case 'disposable':
    case 'y2k-blush':
    case 'fisheye':
    case 'beat-zoom':
      return [{ id: 'tl', x: 0, y: 0, w: width, h: height }];
    case 'eyes-banner': {
      const bandH = height * 0.24;
      const bandY = (height - bandH) / 2;
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: height },
        { id: 'tr', x: 0, y: bandY, w: width, h: bandH },
      ];
    }
    case 'eye-lip-trio': {
      const topH = Math.round(height * layout.splitY);
      const halfW = Math.max(1, width * layout.splitX - halfGap);
      return [
        { id: 'tl', x: 0, y: 0, w: halfW, h: Math.max(1, topH - halfGap) },
        { id: 'tr', x: halfW + gap, y: 0, w: Math.max(1, width - halfW - gap), h: Math.max(1, topH - halfGap) },
        { id: 'bl', x: 0, y: topH + halfGap, w: width, h: Math.max(1, height - topH - halfGap) },
      ];
    }
    case 'enl-stack': {
      const bandH = Math.max(1, (height - gap * 2) / 3);
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: bandH },
        { id: 'bl', x: 0, y: bandH + gap, w: width, h: bandH },
        { id: 'br', x: 0, y: (bandH + gap) * 2, w: width, h: bandH },
      ];
    }
    case 'mosaic-5': {
      const leftW = Math.round(width * layout.splitX) - halfGap;
      const rightX = Math.round(width * layout.splitX) + halfGap;
      const rightW = Math.max(1, width - rightX);
      const rowH = Math.max(1, (height - gap * 2) / 3);
      return [
        { id: 'tl', x: 0, y: 0, w: Math.max(1, leftW), h: height },
        { id: 'tr', x: rightX, y: 0, w: rightW, h: rowH },
        { id: 'bl', x: rightX, y: rowH + gap, w: rightW, h: rowH },
        { id: 'br', x: rightX, y: (rowH + gap) * 2, w: rightW, h: rowH },
      ];
    }
    case 'echo-bars': {
      const bH = Math.max(1, (height - gap * 4) / 5);
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: bH },
        { id: 'tr', x: 0, y: bH + gap, w: width, h: bH },
        { id: 'bl', x: 0, y: (bH + gap) * 2, w: width, h: bH },
        { id: 'br', x: 0, y: (bH + gap) * 3, w: width, h: bH },
      ];
    }
    case 'booth-4': {
      const padX = Math.round(width * 0.085);
      const padTop = Math.round(height * 0.042);
      const padBottom = Math.round(height * 0.085);
      const innerGap = Math.max(gap, height * 0.015);
      const frameW = Math.max(1, width - padX * 2);
      const frameH = Math.max(1, (height - padTop - padBottom - innerGap * 3) / 4);
      return [
        { id: 'tl', x: padX, y: padTop, w: frameW, h: frameH },
        { id: 'tr', x: padX, y: padTop + frameH + innerGap, w: frameW, h: frameH },
        { id: 'bl', x: padX, y: padTop + (frameH + innerGap) * 2, w: frameW, h: frameH },
        { id: 'br', x: padX, y: padTop + (frameH + innerGap) * 3, w: frameW, h: frameH },
      ];
    }
    case 'diagonal':
      return [
        { id: 'tl', x: 0, y: 0, w: width, h: height },
        { id: 'tr', x: 0, y: 0, w: width, h: height },
      ];
    case 'kaleido-4':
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
    case 'center-heart':
    case 'vhs-cam':
    case 'kirakira':
    case 'disposable':
    case 'y2k-blush':
    case 'fisheye':
    case 'beat-zoom':
      return 'tl';
    case 'eyes-banner': {
      const bandH = height * 0.24;
      const bandY = (height - bandH) / 2;
      return y >= bandY && y <= bandY + bandH ? 'tr' : 'tl';
    }
    case 'eye-lip-trio': {
      const topH = height * layout.splitY;
      if (y < topH) return x < width * layout.splitX ? 'tl' : 'tr';
      return 'bl';
    }
    case 'enl-stack': {
      const f = y / height;
      if (f < 1 / 3) return 'tl';
      if (f < 2 / 3) return 'bl';
      return 'br';
    }
    case 'mosaic-5': {
      if (x < width * layout.splitX) return 'tl';
      const f = y / height;
      if (f < 1 / 3) return 'tr';
      if (f < 2 / 3) return 'bl';
      return 'br';
    }
    case 'echo-bars': {
      const f = y / height;
      if (f < 0.2) return 'tl';
      if (f < 0.4) return 'tr';
      if (f < 0.6) return 'bl';
      if (f < 0.8) return 'br';
      return 'tl';
    }
    case 'booth-4': {
      const f = y / height;
      if (f < 0.25) return 'tl';
      if (f < 0.5) return 'tr';
      if (f < 0.75) return 'bl';
      return 'br';
    }
    case 'diagonal': {
      // Diagonal line from (0, sy + height*0.24) to (width, sy - height*0.24)
      const yLine = sy + height * 0.24 - (x / width) * height * 0.48;
      return y < yLine ? 'tl' : 'tr';
    }
    case 'polaroid-pip':
    case 'pip-corner': {
      const rects = getQuadrantRects(width, height, layout);
      const pip = rects.find((r) => r.id === 'tr');
      if (pip && x >= pip.x && x <= pip.x + pip.w && y >= pip.y && y <= pip.y + pip.h) {
        return 'tr';
      }
      return 'tl';
    }
    case 'tri-arch': {
      const rects = getQuadrantRects(width, height, layout);
      for (const id of ['bl', 'br'] as QuadrantId[]) {
        const r = rects.find((item) => item.id === id);
        if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          return id;
        }
      }
      return 'tl';
    }
    case 'strip-3':
    case 'film-strip':
    case 'strip-3-offset': {
      const frac = y / height;
      if (frac < 1 / 3) return 'tl';
      if (frac < 2 / 3) return 'bl';
      return 'br';
    }
    case 'triple-hero':
      if (y < sy) return 'tl';
      return x < sx ? 'bl' : 'br';
    case 'kaleido-4':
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
    case 'eyes':
      return anchors.eyes ?? { x: anchors.face.x, y: Math.max(0.1, anchors.face.y - 0.08) };
    case 'nose':
      return anchors.nose ?? { x: anchors.face.x, y: anchors.face.y + 0.02 };
    case 'leftEye':
      return anchors.leftEye ?? { x: Math.max(0.1, anchors.face.x - 0.1), y: Math.max(0.1, anchors.face.y - 0.08) };
    case 'rightEye':
      return anchors.rightEye ?? { x: Math.min(0.9, anchors.face.x + 0.1), y: Math.max(0.1, anchors.face.y - 0.08) };
    case 'full':
    case 'manual':
    default:
      return { x: 0.5, y: 0.5 };
  }
}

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

function clampCropCenter(target: number, halfVisibleNormalized: number): number {
  if (halfVisibleNormalized >= 0.5) return 0.5;
  return Math.max(halfVisibleNormalized, Math.min(1 - halfVisibleNormalized, target));
}

// Reusable tiny noise tile & cached pattern for zero-lag analog film grain
let cachedGrainCanvas: HTMLCanvasElement | null = null;
let cachedGrainPattern: CanvasPattern | null = null;
function getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedGrainPattern) return cachedGrainPattern;
  if (!cachedGrainCanvas) {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const gctx = c.getContext('2d');
    if (gctx) {
      const img = gctx.createImageData(160, 160);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() * 255) | 0;
        d[i] = n;
        d[i + 1] = n;
        d[i + 2] = n;
        d[i + 3] = 255;
      }
      gctx.putImageData(img, 0, 0);
    }
    cachedGrainCanvas = c;
  }
  try {
    cachedGrainPattern = ctx.createPattern(cachedGrainCanvas, 'repeat');
    return cachedGrainPattern;
  } catch {
    return null;
  }
}

// Reusable tiny offscreen canvas for blazing-fast (<0.5ms) mobile bokeh blur.
// Replaces ctx.filter = 'blur(30px)', which takes 80-250ms per frame on phones and drops frames.
let cachedBlurCanvas: HTMLCanvasElement | null = null;
function drawBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
  sw: number,
  sh: number,
  outputW: number,
  outputH: number,
  filterStr: string,
): void {
  const overScale = 1.16;
  const cover = Math.max(outputW / sw, outputH / sh) * overScale;
  const dw = sw * cover;
  const dh = sh * cover;

  // Downscale to tiny buffer then smoothly upscale (produces silky Gaussian-like bokeh in <0.5ms)
  const smallW = 48;
  const smallH = Math.max(32, Math.round((smallW * outputH) / Math.max(1, outputW)));
  if (!cachedBlurCanvas) {
    cachedBlurCanvas = document.createElement('canvas');
  }
  if (cachedBlurCanvas.width !== smallW || cachedBlurCanvas.height !== smallH) {
    cachedBlurCanvas.width = smallW;
    cachedBlurCanvas.height = smallH;
  }
  const bctx = cachedBlurCanvas.getContext('2d');
  if (bctx) {
    const sCover = Math.max(smallW / sw, smallH / sh) * overScale;
    const sdw = sw * sCover;
    const sdh = sh * sCover;
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'low';
    bctx.filter = filterStr !== 'none' ? filterStr : 'none';
    bctx.drawImage(source, (smallW - sdw) / 2, (smallH - sdh) / 2, sdw, sdh);
    bctx.filter = 'none';

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cachedBlurCanvas, 0, 0, outputW, outputH);
    // Subtle dark moody scrim (matches previous brightness(0.68) without filter overhead)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillRect(0, 0, outputW, outputH);
    ctx.restore();
    return;
  }

  // Fallback if offscreen 2D context unavailable
  ctx.save();
  ctx.drawImage(source, (outputW - dw) / 2, (outputH - dh) / 2, dw, dh);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(0, 0, outputW, outputH);
  ctx.restore();
}

function drawSourceInClip(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
  sw: number,
  sh: number,
  rect: QuadrantRect,
  q: QuadrantConfig,
  anchors: FaceAnchors,
  filterStr: string,
  rgbSplitStrength: number,
): void {
  const anchor = resolveAnchorPoint(q, anchors);
  const { scale, reqW, reqH } = computeQuadrantScale(rect, sw, sh, q, anchors);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const halfVisX = reqW / (2 * drawW);
  const halfVisY = reqH / (2 * drawH);
  const srcCx = clampCropCenter(anchor.x + q.offsetX, halfVisX);
  const srcCy = clampCropCenter(anchor.y + q.offsetY, halfVisY);

  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  if (q.rotationDeg !== 0) {
    ctx.rotate((q.rotationDeg * Math.PI) / 180);
  }
  ctx.scale(q.flipX ? -1 : 1, q.flipY ? -1 : 1);

  ctx.filter = filterStr;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, -srcCx * drawW, -srcCy * drawH, drawW, drawH);

  // Subtle chromatic RGB fringe when rgb-split effect is active
  if (rgbSplitStrength > 0) {
    const shift = Math.max(2, rect.w * 0.014 * (rgbSplitStrength / 100));
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.22 * (rgbSplitStrength / 100);
    ctx.drawImage(source, -srcCx * drawW - shift, -srcCy * drawH, drawW, drawH);
    ctx.drawImage(source, -srcCx * drawW + shift, -srcCy * drawH + shift * 0.25, drawW, drawH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  ctx.filter = 'none';
}

function traceHeartPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  const s = size * 0.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.82);
  ctx.bezierCurveTo(cx - s * 1.18, cy + s * 0.12, cx - s * 1.12, cy - s * 0.88, cx, cy - s * 0.26);
  ctx.bezierCurveTo(cx + s * 1.12, cy - s * 0.88, cx + s * 1.18, cy + s * 0.12, cx, cy + s * 0.82);
  ctx.closePath();
}

function traceArchPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0, false);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function drawViewfinderBrackets(
  ctx: CanvasRenderingContext2D,
  outputW: number,
  outputH: number,
  color = 'rgba(255, 255, 255, 0.85)',
): void {
  const m = outputW * 0.055;
  const len = outputW * 0.065;
  const lw = Math.max(2, outputW * 0.004);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'square';

  // TL
  ctx.beginPath();
  ctx.moveTo(m, m + len);
  ctx.lineTo(m, m);
  ctx.lineTo(m + len, m);
  // TR
  ctx.moveTo(outputW - m - len, m);
  ctx.lineTo(outputW - m, m);
  ctx.lineTo(outputW - m, m + len);
  // BL
  ctx.moveTo(m, outputH - m - len);
  ctx.lineTo(m, outputH - m);
  ctx.lineTo(m + len, outputH - m);
  // BR
  ctx.moveTo(outputW - m - len, outputH - m);
  ctx.lineTo(outputW - m, outputH - m);
  ctx.lineTo(outputW - m, outputH - m - len);
  ctx.stroke();
  ctx.restore();
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  alpha: number,
): void {
  if (alpha <= 0.02 || radius <= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(1, alpha);

  // Soft diamond halo
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.7);
  glow.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 235, 180, 0.45)');
  glow.addColorStop(1, 'rgba(255, 235, 180, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.7, 0, Math.PI * 2);
  ctx.fill();

  // Sharp 4-point KiraKira diamond rays
  ctx.fillStyle = '#fffef2';
  ctx.beginPath();
  const inner = radius * 0.14;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const mid = a + Math.PI / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
    else ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    ctx.lineTo(Math.cos(mid) * inner, Math.sin(mid) * inner);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function formatVhsTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatDateStamp(style: 'vhs' | 'disposable'): string {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  if (style === 'disposable') return `'${yy} ${mm} ${dd}`;
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${months[d.getMonth()]} ${dd} ${d.getFullYear()}`;
}

function drawVhsOverlay(
  ctx: CanvasRenderingContext2D,
  outputW: number,
  outputH: number,
  t: number,
): void {
  const s = outputW / 1080;

  // Horizontal CRT scanlines
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  const step = Math.max(3, Math.round(5 * s));
  for (let y = 0; y < outputH; y += step) {
    ctx.fillRect(0, y, outputW, Math.max(1, Math.round(1.5 * s)));
  }

  // Soft animated VHS tracking bar
  const barY = ((t * 0.22) % 1.35 - 0.15) * outputH;
  const barGrad = ctx.createLinearGradient(0, barY - 40 * s, 0, barY + 40 * s);
  barGrad.addColorStop(0, 'rgba(255,255,255,0)');
  barGrad.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  barGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, barY - 40 * s, outputW, 80 * s);

  // Subtle bottom tape static noise band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  for (let i = 0; i < 6; i++) {
    const sy = outputH - (6 + i * 5) * s;
    const sw = (0.35 + ((Math.sin(t * 23 + i * 4.1) + 1) * 0.32)) * outputW;
    ctx.fillRect(0, sy, sw, 2 * s);
  }

  // Camcorder OSD HUD
  const fontSz = Math.round(42 * s);
  ctx.font = `700 ${fontSz}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 8 * s;

  // PLAY ▸ top-left
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('PLAY ▸', 54 * s, 58 * s);
  ctx.font = `600 ${Math.round(30 * s)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  ctx.fillText('SP', 58 * s, 112 * s);

  // Blinking ● REC top-right
  const recOn = Math.floor(t * 2) % 2 === 0;
  if (recOn) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(outputW - 178 * s, 80 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${fontSz}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  ctx.textAlign = 'right';
  ctx.fillText('REC', outputW - 56 * s, 58 * s);

  // Running timecode bottom-left & orange date bottom-right
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(36 * s)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  ctx.fillText(formatVhsTime(t), 54 * s, outputH - 64 * s);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(formatDateStamp('vhs'), outputW - 54 * s, outputH - 64 * s);
  ctx.restore();
}

function drawDisposableOverlay(
  ctx: CanvasRenderingContext2D,
  outputW: number,
  outputH: number,
): void {
  const s = outputW / 1080;
  ctx.save();

  // Warm orange-red edge light leaks (iconic Huji / Kodak FunSaver vibe)
  ctx.globalCompositeOperation = 'screen';
  const leakLeft = ctx.createRadialGradient(
    outputW * 0.02,
    outputH * 0.42,
    outputW * 0.02,
    outputW * 0.08,
    outputH * 0.45,
    outputW * 0.56,
  );
  leakLeft.addColorStop(0, 'rgba(255, 115, 45, 0.55)');
  leakLeft.addColorStop(0.45, 'rgba(255, 150, 70, 0.22)');
  leakLeft.addColorStop(1, 'rgba(255, 100, 30, 0)');
  ctx.fillStyle = leakLeft;
  ctx.fillRect(0, 0, outputW, outputH);

  const leakCorner = ctx.createRadialGradient(
    outputW * 0.96,
    outputH * 0.14,
    outputW * 0.01,
    outputW * 0.92,
    outputH * 0.18,
    outputW * 0.44,
  );
  leakCorner.addColorStop(0, 'rgba(255, 70, 45, 0.42)');
  leakCorner.addColorStop(0.5, 'rgba(255, 175, 90, 0.14)');
  leakCorner.addColorStop(1, 'rgba(255, 100, 40, 0)');
  ctx.fillStyle = leakCorner;
  ctx.fillRect(0, 0, outputW, outputH);

  // Subtle flash vignette
  ctx.globalCompositeOperation = 'source-over';
  const vg = ctx.createRadialGradient(
    outputW / 2,
    outputH / 2,
    outputW * 0.3,
    outputW / 2,
    outputH / 2,
    outputH * 0.65,
  );
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(20, 12, 8, 0.48)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, outputW, outputH);

  // Iconic glowing orange LED date stamp bottom-right
  ctx.font = `700 ${Math.round(46 * s)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(255, 95, 25, 0.92)';
  ctx.shadowBlur = 16 * s;
  ctx.fillStyle = '#ff8c42';
  ctx.fillText(formatDateStamp('disposable'), outputW - 64 * s, outputH - 72 * s);
  ctx.restore();
}

function drawBlushAndButterflies(
  ctx: CanvasRenderingContext2D,
  outputW: number,
  outputH: number,
  anchors: FaceAnchors,
  t: number,
): void {
  const s = outputW / 1080;

  // Map face cheek positions directly to canvas coords
  const lCheek = anchors.leftCheek ?? { x: anchors.face.x - 0.14, y: anchors.face.y + 0.05 };
  const rCheek = anchors.rightCheek ?? { x: anchors.face.x + 0.14, y: anchors.face.y + 0.05 };
  const blushR = Math.max(46 * s, anchors.faceHeight * outputW * 0.24);

  const paintBlush = (cx: number, cy: number, rx: number, alpha: number) => {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
    g.addColorStop(0, `rgba(255, 110, 145, ${alpha})`);
    g.addColorStop(0.55, `rgba(255, 145, 165, ${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(255, 145, 165, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  paintBlush(lCheek.x * outputW, lCheek.y * outputH, blushR, 0.72);
  paintBlush(rCheek.x * outputW, rCheek.y * outputH, blushR, 0.72);
  // Cute bridge blush connecting cheeks across nose
  paintBlush(
    ((lCheek.x + rCheek.x) / 2) * outputW,
    ((lCheek.y + rCheek.y) / 2 - 0.015) * outputH,
    blushR * 0.65,
    0.45,
  );

  // Delicate animated floating butterflies around head
  const headX = anchors.face.x * outputW;
  const headY = Math.max(outputH * 0.18, (anchors.face.y - 0.18) * outputH);
  const spread = outputW * 0.34;
  const flakes = [
    { ox: -0.92, oy: -0.05, sz: 62, speed: 1.4, phase: 0.2, glyph: '🦋' },
    { ox: 0.88, oy: -0.22, sz: 54, speed: 1.15, phase: 1.8, glyph: '🦋' },
    { ox: -0.35, oy: -0.52, sz: 46, speed: 1.6, phase: 3.1, glyph: '🦋' },
    { ox: 0.42, oy: 0.14, sz: 38, speed: 1.3, phase: 4.5, glyph: '✨' },
    { ox: -0.58, oy: 0.22, sz: 34, speed: 1.5, phase: 2.2, glyph: '🤍' },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 210, 235, 0.6)';
  ctx.shadowBlur = 14 * s;
  for (const f of flakes) {
    const bobX = Math.sin(t * f.speed + f.phase) * 14 * s;
    const bobY = Math.cos(t * f.speed * 0.8 + f.phase) * 18 * s;
    const tilt = Math.sin(t * f.speed * 1.4 + f.phase) * 0.16;
    const px = headX + f.ox * spread + bobX;
    const py = headY + f.oy * outputH * 0.18 + bobY;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);
    ctx.font = `${Math.round(f.sz * s)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(f.glyph, 0, 0);
    ctx.restore();
  }
  ctx.restore();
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
    timeSec?: number;
  },
): void {
  if (sw <= 0 || sh <= 0 || outputW <= 0 || outputH <= 0) return;

  const { layout } = state;
  const mode = layout.layoutMode;
  const filterStr = buildFilterString(state.filter);
  const scaleFactor = outputW / 1080;
  const rgbStrength = layout.visualEffect === 'rgb-split' ? layout.effectStrength : 0;
  const radius = Math.max(0, layout.cornerRadius * scaleFactor);
  const t = options?.timeSec ?? 0;

  ctx.save();

  // Background fill (or blurred ambient video for cutout/card styles)
  if (mode === 'film-strip') {
    ctx.fillStyle = '#090808';
    ctx.fillRect(0, 0, outputW, outputH);
  } else if (mode === 'booth-4') {
    ctx.fillStyle = layout.dividerColor || '#fafaf9';
    ctx.fillRect(0, 0, outputW, outputH);
  } else if (mode === 'strip-3-offset') {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, outputW, outputH);
  } else if (layout.backdropBlur || mode === 'polaroid-pip' || mode === 'center-heart' || mode === 'tri-arch') {
    drawBlurredBackdrop(ctx, source, sw, sh, outputW, outputH, filterStr);
  } else {
    ctx.fillStyle = layout.gapPx > 0 ? layout.dividerColor : '#000000';
    ctx.fillRect(0, 0, outputW, outputH);
  }

  const rects = getQuadrantRects(outputW, outputH, layout);

  // --- Special style renderers ---
  if (mode === 'vhs-cam' || mode === 'kirakira' || mode === 'disposable' || mode === 'y2k-blush') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, outputW, outputH);
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, rects[0], state.quadrants.tl, anchors, filterStr, rgbStrength);
    ctx.restore();

    if (mode === 'vhs-cam') {
      drawVhsOverlay(ctx, outputW, outputH, t);
    } else if (mode === 'disposable') {
      drawDisposableOverlay(ctx, outputW, outputH);
    } else if (mode === 'y2k-blush') {
      drawBlushAndButterflies(ctx, outputW, outputH, anchors, t);
    } else if (mode === 'kirakira') {
      // Twinkling 4-point diamond starbursts clustered tastefully around face/eyes/lips + ambient highlights
      const lEye = anchors.leftEye ?? { x: anchors.face.x - 0.1, y: anchors.face.y - 0.08 };
      const rEye = anchors.rightEye ?? { x: anchors.face.x + 0.1, y: anchors.face.y - 0.08 };
      const stars = [
        { x: lEye.x - 0.06, y: lEye.y - 0.04, r: 64, spd: 2.3, ph: 0.0 },
        { x: rEye.x + 0.08, y: rEye.y - 0.06, r: 78, spd: 1.9, ph: 1.4 },
        { x: anchors.lips.x + 0.07, y: anchors.lips.y - 0.01, r: 52, spd: 2.7, ph: 2.6 },
        { x: anchors.face.x - 0.24, y: anchors.face.y + 0.14, r: 48, spd: 2.1, ph: 3.7 },
        { x: anchors.face.x + 0.26, y: anchors.face.y + 0.08, r: 44, spd: 2.5, ph: 0.9 },
        { x: 0.16, y: 0.19, r: 58, spd: 1.6, ph: 2.1 },
        { x: 0.84, y: 0.24, r: 62, spd: 1.8, ph: 4.3 },
        { x: 0.2, y: 0.72, r: 50, spd: 2.2, ph: 5.0 },
        { x: 0.82, y: 0.76, r: 68, spd: 1.7, ph: 1.1 },
        { x: 0.52, y: 0.14, r: 42, spd: 2.4, ph: 3.2 },
      ];
      for (const st of stars) {
        const pulse = Math.max(0, Math.sin(t * st.spd + st.ph));
        const alpha = 0.25 + pulse * 0.75;
        const size = st.r * scaleFactor * (0.65 + pulse * 0.55);
        drawStarburst(ctx, st.x * outputW, st.y * outputH, size, t * 0.45 + st.ph, alpha);
      }
    }
  } else if (mode === 'fisheye') {
    const q = state.quadrants.tl;
    const strength = 0.75 + Math.max(0, Math.min(2, (q.zoom - 1) * 0.7 + 0.65));
    const centerX = Math.max(0.25, Math.min(0.75, 0.5 + q.offsetX));
    const centerY = Math.max(0.25, Math.min(0.75, 0.5 + q.offsetY));
    const warped = renderFisheyeFrame(source, outputW, outputH, strength, centerX, centerY);

    ctx.save();
    ctx.filter = filterStr;
    if (warped) {
      ctx.drawImage(warped, 0, 0, outputW, outputH);
    } else {
      drawSourceInClip(ctx, source, sw, sh, rects[0], q, anchors, filterStr, rgbStrength);
    }
    ctx.filter = 'none';
    ctx.restore();
  } else if (mode === 'beat-zoom') {
    const beatLen = 1.05;
    const beatIdx = Math.floor(t / beatLen) % 4;
    const beatFrac = (t % beatLen) / beatLen;
    const punch = 1 - Math.pow(1 - beatFrac, 3);
    const baseQ = state.quadrants.tl;

    const seq: Array<{ mode: QuadrantConfig['anchorMode']; z0: number; z1: number; rot: number; flipX: boolean }> = [
      { mode: 'eyes', z0: 2.35, z1: 2.0, rot: -2, flipX: false },
      { mode: 'lips', z0: 2.85, z1: 2.35, rot: 2, flipX: false },
      { mode: 'nose', z0: 2.55, z1: 2.15, rot: -3, flipX: true },
      { mode: 'full', z0: 1.32, z1: 1.02, rot: 0, flipX: false },
    ];
    const step = seq[beatIdx];
    const dynamicQ: QuadrantConfig = {
      ...baseQ,
      anchorMode: step.mode,
      zoom: (step.z0 + (step.z1 - step.z0) * punch) * Math.max(0.8, baseQ.zoom),
      rotationDeg: step.rot + baseQ.rotationDeg,
      flipX: step.flipX ? !baseQ.flipX : baseQ.flipX,
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, outputW, outputH);
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, rects[0], dynamicQ, anchors, filterStr, rgbStrength);
    ctx.restore();

    if (beatFrac < 0.14) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${((1 - beatFrac / 0.14) * 0.42).toFixed(3)})`;
      ctx.fillRect(0, 0, outputW, outputH);
      ctx.restore();
    }
  } else if (mode === 'eyes-banner') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, outputW, outputH);
    ctx.clip();
    drawSourceInClip(
      ctx,
      source,
      sw,
      sh,
      rects[0],
      state.quadrants.tl,
      anchors,
      `${filterStr !== 'none' ? filterStr + ' ' : ''}brightness(0.55) contrast(1.08)`,
      rgbStrength,
    );
    ctx.restore();

    const band = rects[1];
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 40 * scaleFactor;
    ctx.fillStyle = '#000';
    ctx.fillRect(band.x, band.y, band.w, band.h);
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.rect(band.x, band.y, band.w, band.h);
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, band, state.quadrants.tr, anchors, filterStr, rgbStrength);
    ctx.restore();

    const lw = Math.max(2, layout.gapPx * scaleFactor);
    ctx.save();
    ctx.fillStyle = layout.dividerColor || '#ffffff';
    ctx.fillRect(0, band.y - lw / 2, outputW, lw);
    ctx.fillRect(0, band.y + band.h - lw / 2, outputW, lw);
    ctx.restore();
  } else if (mode === 'echo-bars') {
    for (const rect of rects) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.clip();
      drawSourceInClip(ctx, source, sw, sh, rect, state.quadrants[rect.id], anchors, filterStr, rgbStrength);
      ctx.restore();
    }
    const gap = Math.max(0, (layout.gapPx / 1080) * outputW);
    const bH = Math.max(1, (outputH - gap * 4) / 5);
    const fifthRect: QuadrantRect = { id: 'tl', x: 0, y: (bH + gap) * 4, w: outputW, h: bH };
    const fifthQ: QuadrantConfig = { ...state.quadrants.tl, flipX: !state.quadrants.tl.flipX };
    ctx.save();
    ctx.beginPath();
    ctx.rect(fifthRect.x, fifthRect.y, fifthRect.w, fifthRect.h);
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, fifthRect, fifthQ, anchors, filterStr, rgbStrength);
    ctx.restore();
  } else if (mode === 'polaroid-pip') {
    const tilts = [-4.2, 6.4];
    rects.forEach((rect, idx) => {
      const q = state.quadrants[rect.id];
      const padSide = rect.w * 0.055;
      const padTop = rect.w * 0.055;
      const padBottom = rect.w * 0.16;

      ctx.save();
      ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.rotate((tilts[idx] * Math.PI) / 180);

      // Instant Polaroid white frame + shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
      ctx.shadowBlur = 32 * scaleFactor;
      ctx.shadowOffsetY = 14 * scaleFactor;
      ctx.fillStyle = '#faf8f3';
      ctx.beginPath();
      ctx.roundRect(
        -rect.w / 2 - padSide,
        -rect.h / 2 - padTop,
        rect.w + padSide * 2,
        rect.h + padTop + padBottom,
        Math.max(4, radius),
      );
      ctx.fill();
      ctx.shadowColor = 'transparent';

      // Inner photo window
      const innerRect: QuadrantRect = {
        id: rect.id,
        x: -rect.w / 2,
        y: -rect.h / 2,
        w: rect.w,
        h: rect.h,
      };
      ctx.beginPath();
      ctx.roundRect(innerRect.x, innerRect.y, innerRect.w, innerRect.h, 4 * scaleFactor);
      ctx.clip();
      drawSourceInClip(ctx, source, sw, sh, innerRect, q, anchors, filterStr, rgbStrength);
      ctx.restore();
    });
  } else if (mode === 'diagonal') {
    const sy = outputH * layout.splitY;
    const yLeft = sy + outputH * 0.24;
    const yRight = sy - outputH * 0.24;

    // Upper-left polygon (tl)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(outputW, 0);
    ctx.lineTo(outputW, yRight);
    ctx.lineTo(0, yLeft);
    ctx.closePath();
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, rects[0], state.quadrants.tl, anchors, filterStr, rgbStrength);
    ctx.restore();

    // Lower-right polygon (tr)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, yLeft);
    ctx.lineTo(outputW, yRight);
    ctx.lineTo(outputW, outputH);
    ctx.lineTo(0, outputH);
    ctx.closePath();
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, rects[1], state.quadrants.tr, anchors, filterStr, rgbStrength);
    ctx.restore();

    // Crisp angled seam line
    if (layout.gapPx > 0) {
      ctx.save();
      ctx.strokeStyle = layout.dividerColor;
      ctx.lineWidth = Math.max(2, layout.gapPx * scaleFactor);
      ctx.beginPath();
      ctx.moveTo(0, yLeft);
      ctx.lineTo(outputW, yRight);
      ctx.stroke();
      ctx.restore();
    }
  } else if (mode === 'center-heart') {
    const rect = rects[0];
    const cx = outputW / 2;
    const cy = outputH * 0.51;
    const heartSize = rect.w * 1.02;

    // Soft outer halo behind heart
    ctx.save();
    ctx.shadowColor = 'rgba(255, 190, 210, 0.72)';
    ctx.shadowBlur = 46 * scaleFactor;
    traceHeartPath(ctx, cx, cy, heartSize);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();

    // Clipped live video inside heart
    ctx.save();
    traceHeartPath(ctx, cx, cy, heartSize);
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, rect, state.quadrants.tl, anchors, filterStr, rgbStrength);
    ctx.restore();

    // Delicate glowing rim
    ctx.save();
    traceHeartPath(ctx, cx, cy, heartSize);
    ctx.strokeStyle = layout.gapPx > 0 ? layout.dividerColor : 'rgba(255,241,242,0.85)';
    ctx.lineWidth = Math.max(3, layout.gapPx * scaleFactor);
    ctx.stroke();
    ctx.restore();
  } else if (mode === 'tri-arch') {
    const strokeColor = layout.gapPx > 0 ? layout.dividerColor : '#f8fafc';
    const strokeW = Math.max(3, layout.gapPx * scaleFactor);

    // Tall central arch (tl)
    const arch = rects[0];
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 28 * scaleFactor;
    traceArchPath(ctx, arch.x, arch.y, arch.w, arch.h);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, arch, state.quadrants.tl, anchors, filterStr, rgbStrength);
    ctx.restore();
    ctx.save();
    traceArchPath(ctx, arch.x, arch.y, arch.w, arch.h);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeW;
    ctx.stroke();
    ctx.restore();

    // Two floating circular cutouts (bl & br)
    for (const r of [rects[1], rects[2]]) {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const rad = r.w / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = 24 * scaleFactor;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.clip();
      drawSourceInClip(ctx, source, sw, sh, r, state.quadrants[r.id], anchors, filterStr, rgbStrength);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.stroke();
      ctx.restore();
    }
  } else if (mode === 'pip-corner') {
    // Full bleed background (tl) — must save/restore transform before drawing PIP!
    ctx.save();
    ctx.beginPath();
    ctx.rect(rects[0].x, rects[0].y, rects[0].w, rects[0].h);
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, rects[0], state.quadrants.tl, anchors, filterStr, rgbStrength);
    ctx.restore();

    // Floating rounded PIP (tr)
    const pip = rects[1];
    const pipRadius = Math.max(12 * scaleFactor, radius);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 32 * scaleFactor;
    ctx.shadowOffsetY = 12 * scaleFactor;
    ctx.beginPath();
    ctx.roundRect(pip.x, pip.y, pip.w, pip.h, pipRadius);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    drawSourceInClip(ctx, source, sw, sh, pip, state.quadrants.tr, anchors, filterStr, rgbStrength);
    ctx.restore();

    // Subtle crisp border around PIP
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pip.x, pip.y, pip.w, pip.h, pipRadius);
    ctx.strokeStyle = layout.dividerColor;
    ctx.lineWidth = Math.max(2, layout.gapPx * scaleFactor);
    ctx.stroke();
    ctx.restore();
  } else {
    // Standard rect-based layouts (2x2, split-v, split-h, triple-hero, strip-3, film-strip, strip-3-offset, kaleido-4)
    for (const rect of rects) {
      const q = state.quadrants[rect.id];
      ctx.save();

      if (mode === 'strip-3-offset' && rgbStrength > 0) {
        // Colored backing offset card behind each slice for authentic glitch depth
        const off = Math.max(4, outputW * 0.011);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.beginPath();
        ctx.roundRect(rect.x - off, rect.y + off * 0.35, rect.w, rect.h, radius);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
        ctx.beginPath();
        ctx.roundRect(rect.x + off, rect.y - off * 0.35, rect.w, rect.h, radius);
        ctx.fill();
      }

      ctx.beginPath();
      if (radius > 0) {
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
      } else {
        ctx.rect(rect.x, rect.y, rect.w, rect.h);
      }
      ctx.clip();
      drawSourceInClip(ctx, source, sw, sh, rect, q, anchors, filterStr, rgbStrength);
      ctx.restore();
    }

    // Authentic 35mm sprocket holes & subtle gate labels for film-strip mode
    if (mode === 'film-strip') {
      const rail = Math.round(outputW * 0.095);
      const holeW = rail * 0.44;
      const holeH = outputH * 0.022;
      const holeStep = outputH * 0.044;
      const holeR = holeW * 0.25;

      ctx.save();
      ctx.fillStyle = '#e7e5e4';
      ctx.globalAlpha = 0.85;
      for (let y = outputH * 0.025; y < outputH - holeH; y += holeStep) {
        ctx.beginPath();
        ctx.roundRect((rail - holeW) / 2, y, holeW, holeH, holeR);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(outputW - rail + (rail - holeW) / 2, y, holeW, holeH, holeR);
        ctx.fill();
      }

      // Subtle orange film edge numbers
      ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.font = `600 ${Math.round(outputW * 0.02)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('35MM', outputW / 2, outputH * 0.019);
      ctx.fillText('KODAK 400', outputW / 2, outputH * 0.988);
      ctx.restore();
    }

    // Subtle vintage footer label for Photo Booth 4-strip
    if (mode === 'booth-4') {
      ctx.save();
      ctx.fillStyle = '#57534e';
      ctx.font = `700 ${Math.round(outputW * 0.032)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PHOTO BOOTH  ·  ' + formatDateStamp('vhs'), outputW / 2, outputH * 0.958);
      ctx.restore();
    }
  }

  // Optional soft dreamy bloom/glow pass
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

  // Subtle warm highlight wash
  if (state.filter.warmth > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = Math.min(0.28, (state.filter.warmth / 100) * 0.22);
    ctx.fillStyle = '#ffbe78';
    ctx.fillRect(0, 0, outputW, outputH);
    ctx.restore();
  }

  // Visual effect: Vignette
  if (layout.visualEffect === 'vignette' && layout.effectStrength > 0) {
    const s = Math.min(1, layout.effectStrength / 100);
    ctx.save();
    const vg = ctx.createRadialGradient(
      outputW / 2,
      outputH / 2,
      Math.min(outputW, outputH) * 0.28,
      outputW / 2,
      outputH / 2,
      Math.max(outputW, outputH) * 0.72,
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${(s * 0.68).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, outputW, outputH);
    ctx.restore();
  }

  // Visual effect: Analog film grain
  if (layout.visualEffect === 'film-grain' && layout.effectStrength > 0) {
    const s = Math.min(1, layout.effectStrength / 100);
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = s * 0.24;
    const pat = getGrainPattern(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, outputW, outputH);
    }
    ctx.restore();
  }

  // Optional camera viewfinder brackets
  if (layout.showViewfinder) {
    drawViewfinderBrackets(ctx, outputW, outputH);
  }

  // Optional center emoji / caption overlay
  if (state.overlay.enabled) {
    const cx = outputW * layout.splitX;
    const cy = outputH * layout.splitY;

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

  // Preview-only guides & active tile highlight (never rendered on export)
  if (options?.drawGuides) {
    const sx = outputW * layout.splitX;
    const sy = outputH * layout.splitY;

    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.lineWidth = Math.max(1, outputW * 0.0025);
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    if (mode !== 'split-h' && mode !== 'center-heart' && mode !== 'strip-3' && mode !== 'film-strip') {
      ctx.moveTo(sx, mode === 'triple-hero' ? sy : 0);
      ctx.lineTo(sx, outputH);
    }
    if (mode !== 'split-v' && mode !== 'center-heart') {
      ctx.moveTo(0, sy);
      ctx.lineTo(outputW, sy);
    }
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(4, outputW * 0.01), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (
    options?.highlightQuadrant &&
    mode !== 'diagonal' &&
    mode !== 'center-heart' &&
    mode !== 'vhs-cam' &&
    mode !== 'kirakira' &&
    mode !== 'disposable' &&
    mode !== 'y2k-blush' &&
    mode !== 'fisheye' &&
    mode !== 'beat-zoom'
  ) {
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
