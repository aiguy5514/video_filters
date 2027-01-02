import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Move, Sparkles } from 'lucide-react';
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
import {
  SceneAnalyzer,
  formatAdaptiveSummary,
  isAdaptiveLayoutMode,
  type SceneStats,
} from '../engine/sceneAnalyzer';

interface PreviewCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoMeta: VideoMetadata;
  state: EditorState;
  anchorsRef: React.MutableRefObject<FaceAnchors>;
  activeQuadrant: QuadrantId;
  cropUnlocked: boolean;
  onToggleCropUnlocked: () => void;
  onTogglePlay: () => void;
  onStepVariation: (delta: -1 | 1) => void;
  onSelectQuadrant: (id: QuadrantId) => void;
  onPanQuadrant: (id: QuadrantId, dOffsetX: number, dOffsetY: number) => void;
  onZoomQuadrant: (id: QuadrantId, deltaZoom: number) => void;
  onResetQuadrant: (id: QuadrantId) => void;
  onUpdateSplit: (splitX: number, splitY: number) => void;
  onSceneStats?: (stats: SceneStats | null) => void;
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
  cropUnlocked,
  onToggleCropUnlocked,
  onTogglePlay,
  onStepVariation,
  onSelectQuadrant,
  onPanQuadrant,
  onZoomQuadrant,
  onResetQuadrant,
  onUpdateSplit,
  onSceneStats,
  renderTick,
}: PreviewCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const analyzerRef = useRef<SceneAnalyzer | null>(null);
  const lastStatsReportMsRef = useRef(0);
  const lastModeRef = useRef(state.layout.layoutMode);
  const [previewSceneStats, setPreviewSceneStats] = useState<SceneStats | null>(null);
  const [hoveredQuadrant, setHoveredQuadrant] = useState<QuadrantId | null>(null);
  const [draggingMode, setDraggingMode] = useState<'none' | 'pan' | 'split'>('none');

  const dragStateRef = useRef<{
    mode: 'pan' | 'split';
    quadrant: QuadrantId;
    lastX: number;
    lastY: number;
    pointerId: number;
  } | null>(null);

  // Touch gesture tracker when crop is locked (tap -> play/pause, swipe left/right -> switch variation)
  const lockedSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    pointerId: number;
  } | null>(null);

  const previewDims = getOutputDimensions(
    state.layout.aspectRatio,
    videoMeta.width,
    videoMeta.height,
    '720p',
  );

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

    const mode = state.layout.layoutMode;
    const isAdaptive = isAdaptiveLayoutMode(mode);
    let sceneStats: SceneStats | null = null;

    if (mode !== lastModeRef.current) {
      lastModeRef.current = mode;
      analyzerRef.current?.reset();
      lastStatsReportMsRef.current = 0;
      if (!isAdaptive) {
        setPreviewSceneStats(null);
        onSceneStats?.(null);
      }
    }

    if (isAdaptive) {
      if (!analyzerRef.current) {
        analyzerRef.current = new SceneAnalyzer();
      }
      sceneStats = analyzerRef.current.analyze(
        video,
        videoMeta.width,
        videoMeta.height,
        anchorsRef.current,
        video.currentTime || 0,
      );
      const now = performance.now();
      if (now - lastStatsReportMsRef.current > 180 || lastStatsReportMsRef.current === 0) {
        lastStatsReportMsRef.current = now;
        const snapshot: SceneStats = { ...sceneStats };
        setPreviewSceneStats(snapshot);
        onSceneStats?.(snapshot);
      }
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
        highlightQuadrant: cropUnlocked
          ? hoveredQuadrant ?? (draggingMode === 'pan' ? activeQuadrant : null)
          : null,
        drawGuides: state.showGuides || draggingMode === 'split',
        timeSec: video.currentTime || 0,
        sceneStats,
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
    cropUnlocked,
    onSceneStats,
  ]);

  useEffect(() => {
    drawNow();
  }, [drawNow, renderTick]);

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

    // On touch/mobile when crop is locked, never hijack drags to pan crop!
    // Allow tap -> play/pause and horizontal swipe -> switch variation.
    if (!cropUnlocked) {
      lockedSwipeRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        pointerId: e.pointerId,
      };
      return;
    }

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
    if (!cropUnlocked) return;
    const pos = clientToCanvas(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!pos || !canvas) return;

    const drag = dragStateRef.current;
    if (!drag) {
      if (e.pointerType === 'mouse') {
        const hit = getQuadrantAtPoint(pos.x, pos.y, canvas.width, canvas.height, state.layout);
        setHoveredQuadrant(hit);
      }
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
    if (!cropUnlocked && lockedSwipeRef.current?.pointerId === e.pointerId) {
      const s = lockedSwipeRef.current;
      lockedSwipeRef.current = null;
      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;
      const dt = performance.now() - s.startTime;

      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 600) {
        onStepVariation(dx < 0 ? 1 : -1);
      } else if (Math.hypot(dx, dy) < 10 && dt < 350) {
        onTogglePlay();
      }
      return;
    }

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
    if (!cropUnlocked) return;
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
    if (!cropUnlocked) return;
    const pos = clientToCanvas(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!pos || !canvas) return;
    const hit = getQuadrantAtPoint(pos.x, pos.y, canvas.width, canvas.height, state.layout);
    onResetQuadrant(hit);
  };

  const aspectStyle = `${previewDims.width} / ${previewDims.height}`;
  const isAdaptiveMode = isAdaptiveLayoutMode(state.layout.layoutMode);
  const liveBadge = useMemo(() => {
    if (!isAdaptiveMode || !previewSceneStats) return null;
    return {
      summary: formatAdaptiveSummary(
        state.layout.layoutMode,
        previewSceneStats,
        state.layout.effectStrength,
      ),
      palette:
        state.layout.layoutMode === 'palette-frame' || state.layout.layoutMode === 'palette-2x2'
          ? previewSceneStats.palette
          : [],
    };
  }, [isAdaptiveMode, previewSceneStats, state.layout.layoutMode, state.layout.effectStrength]);
  const displayQuadrant = cropUnlocked ? hoveredQuadrant : null;
  const activeMeta = displayQuadrant ? state.quadrants[displayQuadrant] : null;

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-2 sm:p-5 stage-grid"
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
          className={`max-h-full max-w-full rounded-xl bg-black shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 ${
            cropUnlocked
              ? `touch-none ${
                  draggingMode === 'split'
                    ? 'cursor-move'
                    : draggingMode === 'pan'
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
                }`
              : 'touch-pan-y cursor-pointer'
          }`}
        />

        {/* Live preview-only adaptive readout pill (never rendered into exported video) */}
        {liveBadge && isAdaptiveLayoutMode(state.layout.layoutMode) && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex max-w-[calc(100%-20px)] items-center gap-1.5 rounded-full border border-cyan-400/35 bg-black/75 px-2.5 py-1 text-[10px] font-medium text-cyan-100 backdrop-blur-md">
            <Sparkles className="h-3 w-3 shrink-0 text-cyan-300" />
            {liveBadge.palette.length > 0 && (
              <span className="flex shrink-0 items-center gap-1">
                {liveBadge.palette.map((hex, i) => (
                  <span
                    key={`${hex}-${i}`}
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>
            )}
            <span className="truncate">{liveBadge.summary}</span>
          </div>
        )}

        {/* Desktop hover pill */}
        {activeMeta && displayQuadrant && !isAdaptiveLayoutMode(state.layout.layoutMode) && (
          <div className="pointer-events-none absolute left-3 top-3 hidden items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/75 px-2.5 py-1 text-[11px] font-medium text-amber-200 backdrop-blur-md lg:flex">
            <span className="font-bold text-amber-400">{BADGE_LABELS[displayQuadrant]}</span>
            <span className="capitalize text-zinc-200">{activeMeta.anchorMode}</span>
            <span className="text-zinc-400">
              {activeMeta.rotationDeg > 0 ? `+${activeMeta.rotationDeg}°` : `${activeMeta.rotationDeg}°`}
            </span>
          </div>
        )}
      </div>

      {/* Mobile/touch crop lock toggle pinned to outer stage corner so it never covers the video */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleCropUnlocked();
        }}
        className={`absolute bottom-2 right-2.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md transition lg:hidden ${
          cropUnlocked
            ? 'border-amber-400/70 bg-amber-400 text-zinc-950 shadow-lg'
            : 'border-white/20 bg-black/75 text-zinc-200'
        }`}
      >
        {cropUnlocked ? (
          <>
            <Move className="h-3 w-3" />
            Done
          </>
        ) : (
          <>
            <Lock className="h-3 w-3 text-amber-300" />
            Adjust crop
          </>
        )}
      </button>
    </div>
  );
}
