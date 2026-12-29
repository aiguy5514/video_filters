import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LayoutMode, VariationSettings } from '../types/editor';
import { VARIATION_PRESETS, isVariationModified } from '../presets/frame2x2';

interface VariationCarouselProps {
  activeVariationId: string;
  variationMap: Record<string, VariationSettings>;
  onSelectVariation: (id: string) => void;
  onStepVariation: (delta: -1 | 1) => void;
}

function MiniLayoutIcon({
  mode,
  accentGradient,
  gapPx,
  dividerColor,
}: {
  mode: LayoutMode;
  accentGradient: string;
  gapPx: number;
  dividerColor: string;
}) {
  const gapClass = gapPx > 0 ? 'gap-[1.5px]' : 'gap-[0.5px]';
  const bgStyle = gapPx > 0 ? { backgroundColor: dividerColor } : { backgroundColor: 'rgba(255,255,255,0.2)' };

  if (mode === 'split-v') {
    return (
      <div className={`grid h-10 w-7 grid-cols-2 overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
        <div className={`bg-gradient-to-br ${accentGradient}`} />
        <div className={`bg-gradient-to-bl ${accentGradient} opacity-80`} />
      </div>
    );
  }
  if (mode === 'split-h') {
    return (
      <div className={`grid h-10 w-7 grid-rows-2 overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
        <div className={`bg-gradient-to-b ${accentGradient}`} />
        <div className={`bg-gradient-to-t ${accentGradient} opacity-80`} />
      </div>
    );
  }
  if (mode === 'triple-hero') {
    return (
      <div className={`flex h-10 w-7 flex-col overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
        <div className={`h-[54%] w-full bg-gradient-to-br ${accentGradient}`} />
        <div className={`grid flex-1 grid-cols-2 ${gapClass}`}>
          <div className={`bg-gradient-to-tr ${accentGradient} opacity-80`} />
          <div className={`bg-gradient-to-tl ${accentGradient} opacity-70`} />
        </div>
      </div>
    );
  }
  return (
    <div className={`grid h-10 w-7 grid-cols-2 grid-rows-2 overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
      <div className={`bg-gradient-to-br ${accentGradient}`} />
      <div className={`bg-gradient-to-bl ${accentGradient} opacity-80`} />
      <div className={`bg-gradient-to-tr ${accentGradient} opacity-75`} />
      <div className={`bg-gradient-to-tl ${accentGradient} opacity-95`} />
    </div>
  );
}

export function VariationCarousel({
  activeVariationId,
  variationMap,
  onSelectVariation,
  onStepVariation,
}: VariationCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Smoothly scroll the active variation card into center view whenever it changes
  useEffect(() => {
    const el = itemRefs.current[activeVariationId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeVariationId]);

  const activeIdx = VARIATION_PRESETS.findIndex((v) => v.id === activeVariationId);
  const activeDef = VARIATION_PRESETS[activeIdx] ?? VARIATION_PRESETS[0];

  return (
    <div className="border-t border-white/[0.06] bg-[#0d0d13]/95 px-3 py-2.5 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl items-center gap-2">
        <button
          type="button"
          onClick={() => onStepVariation(-1)}
          aria-label="Previous variation"
          title="Previous variation (←)"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-amber-200 active:scale-95"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {/* Horizontally swipeable variation strip */}
        <div
          ref={scrollerRef}
          className="no-scrollbar flex flex-1 snap-x snap-mandatory items-center gap-2 overflow-x-auto px-1 py-0.5 scroll-smooth"
        >
          {VARIATION_PRESETS.map((preset) => {
            const current = variationMap[preset.id] ?? preset.defaults;
            const active = preset.id === activeVariationId;
            const modified = isVariationModified(preset.id, current);
            return (
              <button
                key={preset.id}
                ref={(node) => {
                  itemRefs.current[preset.id] = node;
                }}
                type="button"
                onClick={() => onSelectVariation(preset.id)}
                className={`group relative flex shrink-0 snap-center items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition-all ${
                  active
                    ? 'border-amber-400/80 bg-amber-400/12 shadow-[0_0_20px_rgba(251,191,36,0.16)] scale-[1.02]'
                    : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                }`}
              >
                <MiniLayoutIcon
                  mode={current.layout.layoutMode}
                  accentGradient={preset.accentGradient}
                  gapPx={current.layout.gapPx}
                  dividerColor={current.layout.dividerColor}
                />
                <div className="pr-1 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        active ? 'text-amber-200' : 'text-zinc-200'
                      }`}
                    >
                      {preset.name}
                    </span>
                    {modified && (
                      <span
                        title="Custom tweaks saved for this variation"
                        className="h-1.5 w-1.5 rounded-full bg-amber-400"
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-zinc-500">{preset.shortTag}</span>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onStepVariation(1)}
          aria-label="Next variation"
          title="Next variation (→)"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-amber-200 active:scale-95"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        <div className="hidden shrink-0 flex-col items-end pl-1 text-right sm:flex">
          <span className="font-mono text-[10px] font-semibold text-zinc-400">
            {activeIdx + 1} / {VARIATION_PRESETS.length}
          </span>
          <span className="text-[10px] text-zinc-500">{activeDef.shortTag} · ← →</span>
        </div>
      </div>
    </div>
  );
}
