import { useState } from 'react';
import {
  LayoutGrid,
  ScanFace,
  SlidersHorizontal,
  Sparkles,
  Link2,
  Unlink2,
  RotateCcw,
  FlipHorizontal2,
  FlipVertical2,
  Crosshair,
  ChevronDown,
} from 'lucide-react';
import type {
  AnchorMode,
  AspectRatioOption,
  EditorState,
  FilterConfig,
  FilterPresetId,
  QuadrantConfig,
  QuadrantId,
  TrackerStatus,
} from '../types/editor';
import {
  EMOJI_PRESET_CHIPS,
  FILTER_PRESETS,
  LAYOUT_MODE_OPTIONS,
  QUADRANT_LABELS,
  VARIATION_PRESETS,
  VISUAL_EFFECT_OPTIONS,
  getActiveQuadrantIds,
  getTwinPair,
} from '../presets/frame2x2';
import {
  classifyMood,
  computeAutoGrade,
  isAdaptiveLayoutMode,
  type SceneStats,
} from '../engine/sceneAnalyzer';

interface ControlSidebarProps {
  state: EditorState;
  activeVariationId: string;
  activeVariationModified: boolean;
  activeQuadrant: QuadrantId;
  trackerStatus: TrackerStatus;
  sceneStats: SceneStats | null;
  onSelectQuadrant: (id: QuadrantId) => void;
  onUpdateQuadrant: (id: QuadrantId, patch: Partial<QuadrantConfig>) => void;
  onToggleLinkLipTwins: () => void;
  onResetQuadrant: (id: QuadrantId) => void;
  onResetVariation: () => void;
  onSelectVariation: (id: string) => void;
  onUpdateLayout: (patch: Partial<EditorState['layout']>) => void;
  onApplyFilterPreset: (presetId: FilterPresetId) => void;
  onUpdateFilter: (patch: Partial<FilterConfig>) => void;
  onUpdateOverlay: (patch: Partial<EditorState['overlay']>) => void;
  onUpdateTracking: (patch: Partial<EditorState['tracking']>) => void;
  onRedetect: () => void;
}

type TabId = 'framing' | 'track' | 'look' | 'overlay';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'framing', label: 'Framing', icon: LayoutGrid },
  { id: 'track', label: 'Track', icon: ScanFace },
  { id: 'look', label: 'Look', icon: SlidersHorizontal },
  { id: 'overlay', label: 'Overlay', icon: Sparkles },
];

const ANCHOR_OPTIONS: Array<{ id: AnchorMode; label: string }> = [
  { id: 'full', label: 'Full' },
  { id: 'face', label: 'Face' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'nose', label: 'Nose' },
  { id: 'lips', label: 'Lips' },
  { id: 'leftEye', label: 'L Eye' },
  { id: 'rightEye', label: 'R Eye' },
  { id: 'manual', label: 'Manual' },
];

const ROTATION_STEPS = [-90, 0, 90, 180];

const ASPECT_OPTIONS: Array<{ id: AspectRatioOption; label: string }> = [
  { id: '9:16', label: '9:16' },
  { id: '4:5', label: '4:5' },
  { id: '1:1', label: '1:1' },
  { id: 'source', label: 'Source' },
];

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-zinc-300">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-zinc-400">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
}

export function ControlSidebar({
  state,
  activeVariationId,
  activeVariationModified,
  activeQuadrant,
  trackerStatus,
  sceneStats,
  onSelectQuadrant,
  onUpdateQuadrant,
  onToggleLinkLipTwins,
  onResetQuadrant,
  onResetVariation,
  onSelectVariation,
  onUpdateLayout,
  onApplyFilterPreset,
  onUpdateFilter,
  onUpdateOverlay,
  onUpdateTracking,
  onRedetect,
}: ControlSidebarProps) {
  const [activeTab, setActiveTab] = useState<TabId>('framing');
  // Mobile collapsible bottom sheet: collapsed by default so the phone opens with a huge preview!
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const activeIds = getActiveQuadrantIds(state.layout.layoutMode);
  const safeActiveQuadrant = activeIds.includes(activeQuadrant) ? activeQuadrant : activeIds[0];
  const q = state.quadrants[safeActiveQuadrant];
  const twinPair = getTwinPair(state.layout.layoutMode);
  const isLipTwin = twinPair ? twinPair.includes(safeActiveQuadrant) : false;
  const isAdaptive = isAdaptiveLayoutMode(state.layout.layoutMode);
  const activeVariation =
    VARIATION_PRESETS.find((v) => v.id === activeVariationId) ?? VARIATION_PRESETS[0];

  const handleTabClick = (tabId: TabId) => {
    if (activeTab === tabId) {
      setMobileSheetOpen((open) => !open);
    } else {
      setActiveTab(tabId);
      setMobileSheetOpen(true);
    }
  };

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-white/[0.08] bg-[#121218] pb-[env(safe-area-inset-bottom)] lg:h-full lg:min-h-0 lg:w-[332px] lg:border-l lg:border-t-0 lg:pb-0">
      {/* Desktop active variation indicator bar */}
      <div className="hidden items-center justify-between border-b border-white/[0.06] bg-black/20 px-4 py-2 lg:flex">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: activeVariation.swatchColor }}
          />
          <span className="truncate text-xs font-semibold text-white">{activeVariation.name}</span>
          {activeVariationModified && (
            <span className="shrink-0 rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300">
              Edited
            </span>
          )}
        </div>
        {activeVariationModified && (
          <button
            type="button"
            onClick={onResetVariation}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-zinc-400 transition hover:text-amber-300"
            title="Reset only this variation back to its defaults"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {/* Mobile collapsible sheet header (only shown when drawer is open) */}
      {mobileSheetOpen && (
        <div className="flex items-center justify-between border-b border-white/[0.07] bg-black/30 px-4 py-2 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: activeVariation.swatchColor }}
            />
            <span className="truncate text-xs font-semibold text-white">
              {activeVariation.name} · {TABS.find((t) => t.id === activeTab)?.label}
            </span>
            {activeVariationModified && (
              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-amber-300">
                Edited
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {activeVariationModified && (
              <button
                type="button"
                onClick={onResetVariation}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-400"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-zinc-200"
              aria-label="Collapse editor panel"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Panel body: on mobile it's an isolated scrollable drawer (`overscroll-contain`), hidden when collapsed */}
      <div
        className={`studio-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 ${
          mobileSheetOpen ? 'block max-h-[38dvh] lg:max-h-none' : 'hidden lg:block'
        }`}
      >
        {activeTab === 'framing' && (
          <>
            {/* Interactive tile selector tailored to current layout mode */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Select Tile
                </span>
                <button
                  type="button"
                  onClick={onResetVariation}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 transition hover:text-amber-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset variation
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/30 p-1.5">
                {activeIds.map((id) => {
                  const tile = state.quadrants[id];
                  const selected = safeActiveQuadrant === id;
                  const paired =
                    state.linkLipTwins && isLipTwin && twinPair ? twinPair.includes(id) : false;
                  const spanFull =
                    (state.layout.layoutMode === 'triple-hero' && id === 'tl') ||
                    state.layout.layoutMode === 'split-h';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectQuadrant(id)}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition ${
                        spanFull ? 'col-span-2' : ''
                      } ${
                        selected
                          ? 'border-amber-400/70 bg-amber-400/15 text-white'
                          : paired
                            ? 'border-amber-400/25 bg-amber-400/[0.06] text-zinc-200'
                            : 'border-white/[0.06] bg-white/[0.03] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-xs font-semibold">{id.toUpperCase()}</span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {tile.rotationDeg > 0 ? `+${tile.rotationDeg}°` : `${tile.rotationDeg}°`}
                        </span>
                      </div>
                      <span className="mt-0.5 text-[10px] capitalize text-zinc-400">
                        {tile.anchorMode} · {tile.zoom.toFixed(2)}×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Link paired lip twins toggle */}
            {twinPair && (
              <button
                type="button"
                onClick={onToggleLinkLipTwins}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                  state.linkLipTwins
                    ? 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {state.linkLipTwins ? (
                    <Link2 className="h-3.5 w-3.5" />
                  ) : (
                    <Unlink2 className="h-3.5 w-3.5" />
                  )}
                  Link lip twins ({twinPair[0].toUpperCase()} ↔ {twinPair[1].toUpperCase()})
                </span>
                <span className="text-[10px] uppercase tracking-wider opacity-80">
                  {state.linkLipTwins ? 'On' : 'Off'}
                </span>
              </button>
            )}

            {/* Anchor mode */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  {QUADRANT_LABELS[safeActiveQuadrant]} Target
                </span>
                <button
                  type="button"
                  onClick={() => onResetQuadrant(safeActiveQuadrant)}
                  className="text-[11px] text-zinc-500 transition hover:text-amber-300"
                >
                  Reset tile
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/30 p-1">
                {ANCHOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateQuadrant(safeActiveQuadrant, { anchorMode: opt.id })}
                    className={`rounded-lg py-1.5 text-[10px] font-medium transition ${
                      q.anchorMode === opt.id
                        ? 'bg-amber-400 font-semibold text-zinc-950 shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Zoom & pan sliders */}
            <div className="space-y-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <SliderRow
                label="Zoom"
                value={q.zoom}
                display={`${q.zoom.toFixed(2)}×`}
                min={1}
                max={4.5}
                step={0.02}
                onChange={(zoom) => onUpdateQuadrant(safeActiveQuadrant, { zoom })}
              />
              <SliderRow
                label="Pan X"
                value={q.offsetX}
                display={`${(q.offsetX * 100).toFixed(0)}%`}
                min={-0.45}
                max={0.45}
                step={0.005}
                onChange={(offsetX) => onUpdateQuadrant(safeActiveQuadrant, { offsetX })}
              />
              <SliderRow
                label="Pan Y"
                value={q.offsetY}
                display={`${(q.offsetY * 100).toFixed(0)}%`}
                min={-0.45}
                max={0.45}
                step={0.005}
                onChange={(offsetY) => onUpdateQuadrant(safeActiveQuadrant, { offsetY })}
              />
            </div>

            {/* Rotation & Flip */}
            <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Rotation</span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {q.rotationDeg > 0 ? `+${q.rotationDeg}°` : `${q.rotationDeg}°`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {ROTATION_STEPS.map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => onUpdateQuadrant(safeActiveQuadrant, { rotationDeg: deg })}
                      className={`rounded-lg border py-1.5 font-mono text-[11px] transition ${
                        q.rotationDeg === deg
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                          : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {deg > 0 ? `+${deg}°` : `${deg}°`}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={q.rotationDeg}
                  onChange={(e) =>
                    onUpdateQuadrant(safeActiveQuadrant, { rotationDeg: Number(e.target.value) })
                  }
                  className="studio-slider mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onUpdateQuadrant(safeActiveQuadrant, { flipX: !q.flipX })}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition ${
                    q.flipX
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  Flip H
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateQuadrant(safeActiveQuadrant, { flipY: !q.flipY })}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition ${
                    q.flipY
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                  Flip V
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'track' && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-white">Auto Face &amp; Lip Detection</p>
                  <p className="text-[11px] text-zinc-500">Shared across all variations</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateTracking({ enabled: !state.tracking.enabled })}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    state.tracking.enabled ? 'bg-amber-400' : 'bg-white/15'
                  }`}
                  aria-label="Toggle auto face detection"
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-zinc-950 shadow transition-transform ${
                      state.tracking.enabled ? 'left-[22px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/30 p-1">
                <button
                  type="button"
                  onClick={() => onUpdateTracking({ mode: 'locked' })}
                  className={`rounded-lg py-2 text-xs font-medium transition ${
                    state.tracking.mode === 'locked'
                      ? 'bg-amber-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Locked Crop
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateTracking({ mode: 'smooth' })}
                  className={`rounded-lg py-2 text-xs font-medium transition ${
                    state.tracking.mode === 'smooth'
                      ? 'bg-amber-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Smooth Live
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-zinc-400">
                {state.tracking.mode === 'locked'
                  ? 'Detects face & lips once and locks coordinates for zero camera jitter across every variation.'
                  : 'Follows head and lip movement smoothly across the clip during playback and export.'}
              </p>

              {state.tracking.mode === 'smooth' && (
                <SliderRow
                  label="Follow Speed"
                  value={state.tracking.smoothing}
                  display={`${Math.round(state.tracking.smoothing * 100)}%`}
                  min={0.05}
                  max={0.6}
                  step={0.01}
                  onChange={(smoothing) => onUpdateTracking({ smoothing })}
                />
              )}
            </div>

            <button
              type="button"
              onClick={onRedetect}
              disabled={trackerStatus === 'loading'}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25 disabled:opacity-50"
            >
              <Crosshair className="h-4 w-4" />
              {trackerStatus === 'loading' ? 'Detecting face…' : 'Re-detect at current frame'}
            </button>

            <div className="rounded-xl border border-white/[0.06] bg-black/25 p-3 text-[11px] text-zinc-400">
              <span className="font-semibold text-zinc-300">Status: </span>
              {trackerStatus === 'detected' && 'Face landmarks locked cleanly.'}
              {trackerStatus === 'loading' && 'Loading MediaPipe Face Landmarker model…'}
              {trackerStatus === 'fallback' &&
                'No face detected on scanned frames — drag any tile directly to position it manually.'}
              {trackerStatus === 'error' &&
                'Model unavailable offline — drag any tile manually to frame your video.'}
              {(trackerStatus === 'idle' || trackerStatus === 'ready') && 'Ready to detect.'}
            </div>
          </div>
        )}

        {activeTab === 'look' && (
          <div className="space-y-5">
            {/* Live Adaptive Scene Readout (shown only for adaptive filters) */}
            {isAdaptive && (
              <div className="space-y-3 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.06] p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                      Adaptive Analysis
                    </span>
                  </div>
                  <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-cyan-200">
                    LIVE
                  </span>
                </div>

                {sceneStats && sceneStats.sampled ? (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <div className="rounded-lg bg-black/30 px-2.5 py-1.5">
                        <span className="text-zinc-500">Exposure</span>
                        <div className="font-mono font-semibold text-zinc-100">
                          {Math.round(sceneStats.avgLuma * 100)}%
                          {state.layout.layoutMode === 'auto-grade' && (
                            <span className="ml-1 text-cyan-300">
                              {(() => {
                                const b = Math.round(
                                  computeAutoGrade(sceneStats, state.layout.effectStrength / 100)
                                    .brightness - 100,
                                );
                                return `(${b >= 0 ? '+' : ''}${b}%)`;
                              })()}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/30 px-2.5 py-1.5">
                        <span className="text-zinc-500">Face vs BG</span>
                        <div className="font-mono font-semibold text-zinc-100">
                          {Math.round(sceneStats.faceLuma * 100)}% / {Math.round(sceneStats.bgLuma * 100)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/30 px-2.5 py-1.5">
                        <span className="text-zinc-500">Color Cast</span>
                        <div className="font-mono font-semibold text-zinc-100">
                          {Math.abs(sceneStats.tempBias) < 0.05
                            ? 'Neutral'
                            : sceneStats.tempBias > 0
                              ? `Warm +${Math.round(sceneStats.tempBias * 100)}`
                              : `Cool ${Math.round(sceneStats.tempBias * 100)}`}
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/30 px-2.5 py-1.5">
                        <span className="text-zinc-500">Motion</span>
                        <div className="font-mono font-semibold text-zinc-100">
                          {Math.round(sceneStats.motionEnergy * 100)}%
                        </div>
                      </div>
                    </div>

                    {state.layout.layoutMode === 'smart-mood' && (
                      <div className="rounded-lg bg-black/30 px-2.5 py-1.5 text-[10px]">
                        <span className="font-semibold text-cyan-200">
                          {classifyMood(sceneStats, state.layout.effectStrength / 100).label}
                        </span>
                        <p className="mt-0.5 text-zinc-400">
                          {classifyMood(sceneStats, state.layout.effectStrength / 100).reason}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10px] text-zinc-400">Scene Palette</span>
                      <div className="flex items-center gap-1.5">
                        {sceneStats.palette.map((hex, idx) => (
                          <span
                            key={`${hex}-${idx}`}
                            title={hex.toUpperCase()}
                            className="h-4 w-6 rounded-md ring-1 ring-white/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400">Scanning current video frame…</p>
                )}

                <SliderRow
                  label="Adaptive Strength"
                  value={state.layout.effectStrength}
                  display={`${state.layout.effectStrength}%`}
                  min={0}
                  max={100}
                  step={1}
                  onChange={(effectStrength) => onUpdateLayout({ effectStrength })}
                />
              </div>
            )}

            {/* Variation quick switcher */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Active Variation
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {VARIATION_PRESETS.map((preset) => {
                  const active = activeVariationId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectVariation(preset.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        active
                          ? 'border-amber-400/60 bg-amber-400/12 text-white'
                          : 'border-white/[0.07] bg-white/[0.02] text-zinc-300 hover:border-white/15'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: preset.swatchColor }}
                      />
                      <span className="truncate text-[11px] font-semibold">{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout Structure */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Layout Structure
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/30 p-1">
                {LAYOUT_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateLayout({ layoutMode: opt.id })}
                    className={`rounded-lg py-1.5 text-[10px] font-medium transition ${
                      state.layout.layoutMode === opt.id
                        ? 'bg-amber-400 font-semibold text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Style Effects */}
            <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Texture / FX</span>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-black/30 p-1">
                  {VISUAL_EFFECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateLayout({ visualEffect: opt.id })}
                      className={`rounded-md py-1.5 text-[10px] font-medium transition ${
                        state.layout.visualEffect === opt.id
                          ? 'bg-amber-400 font-semibold text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {state.layout.visualEffect !== 'none' && (
                <SliderRow
                  label="FX Strength"
                  value={state.layout.effectStrength}
                  display={`${state.layout.effectStrength}%`}
                  min={0}
                  max={100}
                  step={1}
                  onChange={(effectStrength) => onUpdateLayout({ effectStrength })}
                />
              )}

              <SliderRow
                label="Corner Radius"
                value={state.layout.cornerRadius}
                display={`${state.layout.cornerRadius} px`}
                min={0}
                max={48}
                step={1}
                onChange={(cornerRadius) => onUpdateLayout({ cornerRadius })}
              />

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateLayout({ backdropBlur: !state.layout.backdropBlur })}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                    state.layout.backdropBlur
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  Blur BG
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateLayout({ showViewfinder: !state.layout.showViewfinder })}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                    state.layout.showViewfinder
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  Viewfinder
                </button>
              </div>
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Canvas Aspect Ratio
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/30 p-1">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateLayout({ aspectRatio: opt.id })}
                    className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                      state.layout.aspectRatio === opt.id
                        ? 'bg-amber-400 font-semibold text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Split & Divider */}
            <div className="space-y-3.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <SliderRow
                label="Vertical Split"
                value={state.layout.splitX}
                display={`${Math.round(state.layout.splitX * 100)}%`}
                min={0.25}
                max={0.75}
                step={0.005}
                onChange={(splitX) => onUpdateLayout({ splitX })}
              />
              <SliderRow
                label="Horizontal Split"
                value={state.layout.splitY}
                display={`${Math.round(state.layout.splitY * 100)}%`}
                min={0.25}
                max={0.75}
                step={0.005}
                onChange={(splitY) => onUpdateLayout({ splitY })}
              />
              <SliderRow
                label="Divider Gap"
                value={state.layout.gapPx}
                display={`${state.layout.gapPx} px`}
                min={0}
                max={20}
                step={1}
                onChange={(gapPx) => onUpdateLayout({ gapPx })}
              />
              {state.layout.gapPx > 0 && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-zinc-300">Divider Color</span>
                  <div className="flex items-center gap-1.5">
                    {['#ffffff', '#000000', '#fbbf24', '#f43f5e'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateLayout({ dividerColor: hex })}
                        style={{ backgroundColor: hex }}
                        className={`h-5 w-5 rounded-full border transition ${
                          state.layout.dividerColor === hex
                            ? 'scale-110 border-amber-400 ring-2 ring-amber-400/40'
                            : 'border-white/25'
                        }`}
                        aria-label={`Set divider color ${hex}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Color Presets */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Color Look
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(FILTER_PRESETS) as FilterPresetId[]).map((pid) => {
                  const p = FILTER_PRESETS[pid];
                  const active = state.filter.preset === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onApplyFilterPreset(pid)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                          : 'border-white/[0.07] bg-white/[0.02] text-zinc-300 hover:border-white/15'
                      }`}
                    >
                      <div className="text-xs font-semibold">{p.label}</div>
                      <div className="line-clamp-1 text-[10px] text-zinc-500">{p.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fine Color Sliders */}
            <div className="space-y-3.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <SliderRow
                label="Warmth"
                value={state.filter.warmth}
                display={`${state.filter.warmth > 0 ? '+' : ''}${state.filter.warmth}`}
                min={-40}
                max={80}
                step={1}
                onChange={(warmth) => onUpdateFilter({ warmth })}
              />
              <SliderRow
                label="Glow"
                value={state.filter.glow}
                display={`${state.filter.glow}%`}
                min={0}
                max={100}
                step={1}
                onChange={(glow) => onUpdateFilter({ glow })}
              />
              <SliderRow
                label="Brightness"
                value={state.filter.brightness}
                display={`${state.filter.brightness}%`}
                min={60}
                max={140}
                step={1}
                onChange={(brightness) => onUpdateFilter({ brightness })}
              />
              <SliderRow
                label="Contrast"
                value={state.filter.contrast}
                display={`${state.filter.contrast}%`}
                min={60}
                max={140}
                step={1}
                onChange={(contrast) => onUpdateFilter({ contrast })}
              />
              <SliderRow
                label="Saturation"
                value={state.filter.saturation}
                display={`${state.filter.saturation}%`}
                min={0}
                max={180}
                step={1}
                onChange={(saturation) => onUpdateFilter({ saturation })}
              />
            </div>
          </div>
        )}

        {activeTab === 'overlay' && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-white">Center Overlay</p>
                  <p className="text-[11px] text-zinc-500">Saved per variation</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateOverlay({ enabled: !state.overlay.enabled })}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    state.overlay.enabled ? 'bg-amber-400' : 'bg-white/15'
                  }`}
                  aria-label="Toggle center overlay"
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-zinc-950 shadow transition-transform ${
                      state.overlay.enabled ? 'left-[22px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>

              {state.overlay.enabled && (
                <div className="space-y-3.5 pt-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300">Center Emojis</label>
                    <input
                      type="text"
                      value={state.overlay.centerEmoji}
                      onChange={(e) => onUpdateOverlay({ centerEmoji: e.target.value })}
                      placeholder="🤍✨🌻"
                      className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/60"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {EMOJI_PRESET_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => onUpdateOverlay({ centerEmoji: chip })}
                          className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs transition hover:border-amber-400/40"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label="Emoji Size"
                    value={state.overlay.emojiSize}
                    display={`${state.overlay.emojiSize} px`}
                    min={28}
                    max={120}
                    step={2}
                    onChange={(emojiSize) => onUpdateOverlay({ emojiSize })}
                  />

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300">Caption (Optional)</label>
                    <input
                      type="text"
                      value={state.overlay.caption}
                      onChange={(e) => onUpdateOverlay({ caption: e.target.value })}
                      placeholder="Add short text above center…"
                      maxLength={60}
                      className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none placeholder:text-zinc-600 focus:border-amber-400/60"
                    />
                  </div>
                </div>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-500">
              Overlays are saved independently for each variation and stay off by default so exports
              are clean.
            </p>
          </div>
        )}
      </div>

      {/* Persistent Tab Bar (bottom dock on mobile, top row on desktop via CSS order) */}
      <div className="grid grid-cols-4 border-t border-white/[0.08] bg-[#101016] p-1.5 lg:order-first lg:border-b lg:border-t-0 lg:bg-transparent">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id && mobileSheetOpen;
          const activeDesktop = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition lg:min-h-0 lg:rounded-lg lg:py-2 ${
                active
                  ? 'bg-amber-400/15 text-amber-300'
                  : activeDesktop
                    ? 'text-zinc-300 lg:bg-amber-400/15 lg:text-amber-300'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              <Icon className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
