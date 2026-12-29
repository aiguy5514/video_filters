import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EditorState,
  FaceAnchors,
  QuadrantId,
  VideoMetadata,
} from '../types/editor';
import {
  getOutputDimensions,
  getQuadrantAtPoint,
  getQuadrantRects,
  renderFrame,
  screenDeltaToOffsetDelta,
} from '../engine/compositor';

interface PreviewCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoMeta: VideoMetadata;
  state: EditorState;
  anchorsRef: React.MutableRefObject<FaceAnchors>;
  activeQuadrant: QuadrantId;
  onSelectQuadrant: (id: QuadrantId) => void;
  onPanQuadrant: (id: QuadrantId, dOffsetX: number, dOffsetY: number) => void;
  onZoomQuadrant: (id: QuadrantId, deltaZoom: number) => void;
  onResetQuadrant: (id: QuadrantId) => void;
  onUpdateSplit: (splitX: number, splitY: number) => void;
  renderTick: number;
}

const BADGE_LABELS: Record<QuadrantId, string> = {
  tl: 'TL',
  tr: 'TR',
  bl: 'BL',
  br: 'BR',
};

export function PreviewCanvas({
  videoRef,
  videoMeta,
  state,
  anchorsRef,
  activeQuadrant,
  onSelectQuadrant,
  onPanQuadrant,
  onZoomQuadrant,
  onResetQuadrant,
  onUpdateSplit,
  renderTick,
}: PreviewCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoveredQuadrant, setHoveredQuadrant] = useState<QuadrantId | null>(null);
  const [draggingMode, setDraggingMode] = useState<'none' | 'pan' | 'split'>('none');

  const dragStateRef = useRef<{
    mode: 'pan' | 'split';
    quadrant: QuadrantId;
    lastX: number;
    lastY: number;
    pointerId: number;
  } | null>(null);

  // Use a balanced preview resolution (max 720 short edge) for crisp 60fps interaction
  const previewDims = getOutputDimensions(
    state.layout.aspectRatio,
    videoMeta.width,
    videoMeta.height,
    '720p',
  );

  // Draw one frame whenever state, tick, hover, or video advances
  const drawNow = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || video.readyState < 2) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    if (canvas.width !== previewDims.width || canvas.height !== previewDims.height) {
      canvas.width = previewDims.width;
      canvas.height = previewDims.height;
    }

    renderFrame(
      ctx,
      video,
      videoMeta.width,
      videoMeta.height,
      state,
      anchorsRef.current,
      previewDims.width,
      previewDims.height,
      {
        highlightQuadrant: hoveredQuadrant ?? (draggingMode === 'pan' ? activeQuadrant : null),
        drawGuides: state.showGuides || draggingMode === 'split',
        timeSec: video.currentTime || 0,
      },
    );
  }, [
    videoRef,
    videoMeta.width,
    videoMeta.height,
    state,
    anchorsRef,
    previewDims.width,
    previewDims.height,
    hoveredQuadrant,
    draggingMode,
    activeQuadrant,
  ]);

  useEffect(() => {
    drawNow();
  }, [drawNow, renderTick]);

  // Keep canvas coordinate conversion helper
  const clientToCanvas = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      rect,
      scaleX,
      scaleY,
    };
  };

  const isNearCrosshair = (x: number, y: number, w: number, h: number) => {
    if (!state.showGuides) return false;
    const sx = w * state.layout.splitX;
    const sy = h * state.layout.splitY;
    return Math.hypot(x - sx, y - sy) < Math.max(18, w * 0.045);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = clientToCanvas(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!pos || !canvas) return;

    canvas.setPointerCapture(e.pointerId);

    if (isNearCrosshair(pos.x, pos.y, canvas.width, canvas.height)) {
      dragStateRef.current = {
        mode: 'split',
        quadrant: activeQuadrant,
        lastX: e.clientX,
        lastY: e.clientY,
        pointerId: e.pointerId,
      };
      setDraggingMode('split');
      return;
    }

    const hit = getQuadrantAtPoint(pos.x, pos.y, canvas.width, canvas.height, state.layout);
    onSelectQuadrant(hit);
    dragStateRef.current = {
      mode: 'pan',
      quadrant: hit,
      lastX: e.clientX,
      lastY: e.clientY,
      pointerId: e.pointerId,
    };
    setDraggingMode('pan');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = clientToCanvas(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!pos || !canvas) return;

    const drag = dragStateRef.current;
    if (!drag) {
      const hit = getQuadrantAtPoint(pos.x, pos.y, canvas.width, canvas.height, state.layout);
      setHoveredQuadrant(hit);
      return;
    }

    if (drag.mode === 'split') {
      const newX = Math.max(0.25, Math.min(0.75, pos.x / canvas.width));
      const newY = Math.max(0.25, Math.min(0.75, pos.y / canvas.height));
      onUpdateSplit(Number(newX.toFixed(3)), Number(newY.toFixed(3)));
      return;
    }

    const dxCanvas = (e.clientX - drag.lastX) * pos.scaleX;
    const dyCanvas = (e.clientY - drag.lastY) * pos.scaleY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    const q = state.quadrants[drag.quadrant];
    const rects = getQuadrantRects(canvas.width, canvas.height, state.layout);
    const qRect = rects.find((r) => r.id === drag.quadrant);
    if (!qRect) return;

    const { dOffsetX, dOffsetY } = screenDeltaToOffsetDelta(
      dxCanvas,
      dyCanvas,
      qRect,
      videoMeta.width,
      videoMeta.height,
      q,
      anchorsRef.current,
    );
    onPanQuadrant(drag.quadrant, dOffsetX, dOffsetY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && dragStateRef.current?.pointerId === e.pointerId) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    dragStateRef.current = null;
    setDraggingMode('none');
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pos = clientToCanvas(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!pos || !canvas) return;
    const hit = getQuadrantAtPoint(pos.x, pos.y, canvas.width, canvas.height, state.layout);
    onSelectQuadrant(hit);
    const step = -Math.sign(e.deltaY) * 0.1;
    onZoomQuadrant(hit, step);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = clientToCanvas(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!pos || !canvas) return;
    const hit = getQuadrantAtPoint(pos.x, pos.y, canvas.width, canvas.height, state.layout);
    onResetQuadrant(hit);
  };

  const aspectStyle = `${previewDims.width} / ${previewDims.height}`;
  const displayQuadrant = hoveredQuadrant;
  const activeMeta = displayQuadrant ? state.quadrants[displayQuadrant] : null;

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 sm:p-6 stage-grid"
    >
      <div
        className="relative flex max-h-full max-w-full items-center justify-center"
        style={{
          aspectRatio: aspectStyle,
          height: previewDims.height >= previewDims.width ? '100%' : 'auto',
          width: previewDims.width > previewDims.height ? '100%' : 'auto',
        }}
      >
        <canvas
          ref={canvasRef}
          width={previewDims.width}
          height={previewDims.height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (!dragStateRef.current) setHoveredQuadrant(null);
          }}
          onWheel={handleWheel}
          onDoubleClick={handleDoubleClick}
          style={{ aspectRatio: aspectStyle }}
          className={`max-h-full max-w-full touch-none rounded-xl bg-black shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 ${
            draggingMode === 'split'
              ? 'cursor-move'
              : draggingMode === 'pan'
                ? 'cursor-grabbing'
                : 'cursor-grab'
          }`}
        />

        {/* Hover pill indicator */}
        {activeMeta && displayQuadrant && (
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/75 px-2.5 py-1 text-[11px] font-medium text-amber-200 backdrop-blur-md">
            <span className="font-bold text-amber-400">{BADGE_LABELS[displayQuadrant]}</span>
            <span className="capitalize text-zinc-200">{activeMeta.anchorMode}</span>
            <span className="text-zinc-400">
              {activeMeta.rotationDeg > 0 ? `+${activeMeta.rotationDeg}°` : `${activeMeta.rotationDeg}°`}
            </span>
            <span className="text-zinc-500">• Drag pan · Scroll zoom</span>
          </div>
        )}
      </div>
    </div>
  );
}
