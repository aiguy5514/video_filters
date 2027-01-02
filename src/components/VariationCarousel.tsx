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
  const bgStyle =
    gapPx > 0 ? { backgroundColor: dividerColor } : { backgroundColor: 'rgba(255,255,255,0.2)' };

  switch (mode) {
    case 'adaptive-2x2':
      return (
        <div className="grid h-10 w-7 grid-cols-[1.15fr_0.85fr] grid-rows-[0.9fr_1.1fr] gap-[1.5px] overflow-hidden rounded-md bg-cyan-300/80 p-[1.5px] ring-1 ring-cyan-300/70">
          <div className="bg-gradient-to-br from-cyan-300 to-sky-700" />
          <div className="bg-gradient-to-bl from-amber-300 to-rose-500" />
          <div className="bg-gradient-to-tr from-amber-200 to-orange-600" />
          <div className="bg-gradient-to-tl from-emerald-300 to-zinc-800" />
        </div>
      );
    case 'focus-grid':
      return (
        <div className="grid h-10 w-7 grid-cols-2 grid-rows-2 gap-[1.5px] overflow-hidden rounded-md bg-slate-900 p-[1.5px] ring-1 ring-cyan-300/70">
          <div className="bg-gradient-to-br from-sky-300 to-slate-700" />
          <div className="relative bg-gradient-to-bl from-amber-200 to-orange-700">
            <span className="absolute right-[2px] top-[2px] h-[3px] w-[3px] rounded-full bg-white" />
          </div>
          <div className="relative bg-gradient-to-tr from-cyan-300 to-teal-800">
            <span className="absolute left-[2px] bottom-[2px] h-[3px] w-[3px] rounded-full bg-cyan-100" />
          </div>
          <div className="relative bg-gradient-to-tl from-rose-300 to-zinc-900">
            <span className="absolute right-[2px] bottom-[2px] h-[3px] w-[3px] rounded-full bg-amber-200" />
          </div>
        </div>
      );
    case 'motion-split':
      return (
        <div className="grid h-10 w-7 grid-cols-[0.82fr_1.18fr] grid-rows-[1.15fr_0.85fr] gap-[2px] overflow-hidden rounded-md bg-fuchsia-400 p-[1.5px] ring-1 ring-cyan-300/70">
          <div className="bg-gradient-to-br from-violet-400 to-indigo-900" />
          <div className="bg-gradient-to-tr from-cyan-300 to-fuchsia-600" />
          <div className="bg-gradient-to-br from-rose-400 to-zinc-900" />
          <div className="bg-gradient-to-tl from-amber-300 to-violet-800" />
        </div>
      );
    case 'luma-trio':
      return (
        <div className="flex h-10 w-7 flex-col overflow-hidden rounded-md bg-slate-950 p-[1.5px] ring-1 ring-cyan-300/70">
          <div className="h-[54%] bg-gradient-to-br from-sky-300 via-indigo-400 to-slate-800" />
          <div className="flex h-[2px] w-full">
            <span className="flex-1 bg-sky-400" />
            <span className="flex-1 bg-amber-300" />
            <span className="flex-1 bg-rose-300" />
          </div>
          <div className="grid flex-1 grid-cols-2 gap-[1.5px] pt-[1px]">
            <div className="bg-gradient-to-tr from-indigo-400 to-sky-700" />
            <div className="bg-gradient-to-tl from-amber-300 to-orange-700" />
          </div>
        </div>
      );
    case 'palette-2x2':
      return (
        <div className="flex h-10 w-7 flex-col gap-[2px] overflow-hidden rounded-md bg-slate-900 p-[2px] ring-1 ring-cyan-300/70">
          <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-[1.5px]">
            <div className="rounded-[1px] bg-gradient-to-br from-zinc-300 to-zinc-700" />
            <div className="rounded-[1px] bg-gradient-to-bl from-cyan-300 to-sky-800" />
            <div className="rounded-[1px] bg-gradient-to-tr from-amber-300 to-orange-600" />
            <div className="rounded-[1px] bg-gradient-to-tl from-zinc-100 to-zinc-900" />
          </div>
          <div className="flex h-[3.5px] items-center justify-center gap-[1.5px]">
            <span className="h-[2.5px] w-[3.5px] rounded-full bg-slate-600" />
            <span className="h-[2.5px] w-[3.5px] rounded-full bg-cyan-400" />
            <span className="h-[2.5px] w-[3.5px] rounded-full bg-amber-300" />
            <span className="h-[2.5px] w-[3.5px] rounded-full bg-rose-200" />
          </div>
        </div>
      );
    case 'auto-grade':
      return (
        <div className="relative flex h-10 w-7 flex-col justify-end gap-[2px] overflow-hidden rounded-md bg-gradient-to-br from-emerald-400 via-cyan-500 to-sky-900 p-[3px] ring-1 ring-cyan-300/60">
          <div className="flex items-end gap-[1.5px] h-5">
            <span className="h-[35%] flex-1 rounded-t-[1px] bg-white/75" />
            <span className="h-[75%] flex-1 rounded-t-[1px] bg-white" />
            <span className="h-[100%] flex-1 rounded-t-[1px] bg-white/95" />
            <span className="h-[55%] flex-1 rounded-t-[1px] bg-white/75" />
          </div>
          <span className="h-[1px] w-full bg-white/50" />
        </div>
      );
    case 'palette-frame':
      return (
        <div className="flex h-10 w-7 flex-col gap-[2.5px] overflow-hidden rounded-md bg-slate-900 p-[2.5px] ring-1 ring-cyan-300/60">
          <div className={`flex-1 rounded-[2px] bg-gradient-to-br ${accentGradient}`} />
          <div className="flex h-[5px] items-center justify-center gap-[1.5px]">
            <span className="h-[3.5px] w-[4px] rounded-full bg-slate-700" />
            <span className="h-[3.5px] w-[4px] rounded-full bg-teal-400" />
            <span className="h-[3.5px] w-[4px] rounded-full bg-amber-300" />
            <span className="h-[3.5px] w-[4px] rounded-full bg-rose-200" />
          </div>
        </div>
      );
    case 'face-spotlight':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-zinc-950 ring-1 ring-cyan-300/60">
          <div className="h-6 w-6 rounded-full bg-gradient-to-b from-amber-100 via-amber-300/70 to-transparent blur-[1px]" />
          <span className="absolute h-2.5 w-2.5 rounded-full border border-white/80" />
        </div>
      );
    case 'luma-glow':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-amber-500/70 via-orange-900 to-zinc-950 ring-1 ring-cyan-300/60">
          <span className="absolute left-[4px] top-[7px] h-3.5 w-3.5 rounded-full bg-yellow-100/90 blur-[2px]" />
          <span className="absolute bottom-[8px] right-[5px] h-2.5 w-2.5 rounded-full bg-amber-200/85 blur-[1.5px]" />
          <span className="absolute left-[7px] top-[10px] h-1.5 w-1.5 rounded-full bg-white" />
        </div>
      );
    case 'smart-mood':
      return (
        <div className="relative flex h-10 w-7 flex-col overflow-hidden rounded-md ring-1 ring-cyan-300/60">
          <div className="h-1/2 bg-gradient-to-br from-indigo-500 to-sky-400" />
          <div className="h-1/2 bg-gradient-to-tr from-amber-400 to-rose-400" />
          <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold text-white drop-shadow">
            AI
          </span>
        </div>
      );
    case 'motion-pulse':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-gradient-to-tr from-zinc-950 via-violet-600/80 to-cyan-400 ring-1 ring-cyan-300/60">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-white drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M2 12h4l3-7 4 14 3-7h6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'enl-stack':
      return (
        <div className="flex h-10 w-7 flex-col gap-[1.5px] overflow-hidden rounded-md bg-black p-[1px] ring-1 ring-white/25">
          <div className="flex-1 bg-gradient-to-r from-sky-400 to-zinc-700" />
          <div className="flex-1 bg-gradient-to-r from-amber-300 to-orange-600" />
          <div className="flex-1 bg-gradient-to-r from-rose-400 to-pink-700" />
        </div>
      );
    case 'eyes-banner':
      return (
        <div className="relative flex h-10 w-7 items-center overflow-hidden rounded-md bg-zinc-900 ring-1 ring-white/25">
          <div className="h-[10px] w-full border-y border-white/90 bg-gradient-to-r from-sky-400 via-cyan-300 to-blue-500" />
        </div>
      );
    case 'eye-lip-trio':
      return (
        <div className="flex h-10 w-7 flex-col gap-[1.5px] overflow-hidden rounded-md bg-black p-[1px] ring-1 ring-white/25">
          <div className="grid h-[48%] grid-cols-2 gap-[1.5px]">
            <div className="bg-gradient-to-br from-fuchsia-400 to-purple-700" />
            <div className="bg-gradient-to-bl from-fuchsia-400 to-purple-700" />
          </div>
          <div className="flex-1 bg-gradient-to-r from-rose-400 via-pink-500 to-rose-600" />
        </div>
      );
    case 'beat-zoom':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-gradient-to-tr from-zinc-950 via-red-600/80 to-amber-400 ring-1 ring-white/25">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-white drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </div>
      );
    case 'mosaic-5':
      return (
        <div className="grid h-10 w-7 grid-cols-[1.2fr_1fr] gap-[1.5px] overflow-hidden rounded-md bg-black p-[1px] ring-1 ring-white/25">
          <div className="bg-gradient-to-b from-teal-300 to-emerald-800" />
          <div className="flex flex-col gap-[1.5px]">
            <div className="flex-1 bg-sky-400" />
            <div className="flex-1 bg-amber-400" />
            <div className="flex-1 bg-rose-400" />
          </div>
        </div>
      );
    case 'echo-bars':
      return (
        <div className="flex h-10 w-7 flex-col gap-[1px] overflow-hidden rounded-md bg-black p-[1px] ring-1 ring-white/25">
          <div className="flex-1 bg-violet-400" />
          <div className="flex-1 bg-rose-400" />
          <div className="flex-1 bg-indigo-400" />
          <div className="flex-1 bg-rose-400" />
          <div className="flex-1 bg-violet-400" />
        </div>
      );
    case 'vhs-cam':
      return (
        <div className="relative flex h-10 w-7 flex-col justify-between overflow-hidden rounded-md bg-zinc-900 p-[2.5px] ring-1 ring-white/25">
          <div className="flex items-center justify-between">
            <span className="h-[3px] w-[3px] rounded-full bg-red-500 shadow-[0_0_4px_#ef4444]" />
            <span className="text-[5px] font-bold leading-none text-zinc-200">REC</span>
          </div>
          <div className="space-y-[2px] opacity-35">
            <div className="h-[1px] w-full bg-white" />
            <div className="h-[1px] w-full bg-white" />
            <div className="h-[1px] w-full bg-white" />
          </div>
          <span className="self-end text-[5px] font-mono leading-none text-amber-400">VHS</span>
        </div>
      );
    case 'kirakira':
      return (
        <div className={`relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br ${accentGradient} ring-1 ring-white/25`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5 drop-shadow">
            <path d="M12 2l2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1z" fill="#fffef2" />
            <path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8z" fill="#fef08a" />
          </svg>
        </div>
      );
    case 'disposable':
      return (
        <div className="relative flex h-10 w-7 items-end justify-end overflow-hidden rounded-md bg-gradient-to-tr from-orange-600 via-amber-500/70 to-stone-900 p-[2.5px] ring-1 ring-white/25">
          <span className="font-mono text-[5px] font-bold leading-none text-orange-200 drop-shadow">
            '26
          </span>
        </div>
      );
    case 'y2k-blush':
      return (
        <div className={`relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br ${accentGradient} ring-1 ring-white/25`}>
          <span className="text-xs leading-none drop-shadow">🦋</span>
          <span className="absolute bottom-[6px] left-[4px] h-2 w-2 rounded-full bg-rose-400/80 blur-[1px]" />
          <span className="absolute bottom-[6px] right-[4px] h-2 w-2 rounded-full bg-rose-400/80 blur-[1px]" />
        </div>
      );
    case 'fisheye':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-zinc-950 ring-1 ring-white/25">
          <div className={`h-6 w-6 rounded-full bg-gradient-to-tr ${accentGradient} ring-2 ring-indigo-300/60`} />
        </div>
      );
    case 'booth-4':
      return (
        <div className="flex h-10 w-7 flex-col gap-[1.5px] overflow-hidden rounded-md bg-stone-100 p-[2px] pb-[4px] ring-1 ring-white/25">
          <div className="flex-1 rounded-[1px] bg-zinc-700" />
          <div className="flex-1 rounded-[1px] bg-zinc-600" />
          <div className="flex-1 rounded-[1px] bg-zinc-700" />
          <div className="flex-1 rounded-[1px] bg-zinc-500" />
        </div>
      );
    case 'film-strip':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-stone-950 ring-1 ring-white/20">
          <div className="flex h-full w-[5px] flex-col justify-evenly items-center">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="h-[3px] w-[2.5px] rounded-[0.5px] bg-stone-300/80" />
            ))}
          </div>
          <div className="flex h-[34px] flex-1 flex-col gap-[2px] py-[1px]">
            <div className={`flex-1 rounded-[1px] bg-gradient-to-br ${accentGradient}`} />
            <div className={`flex-1 rounded-[1px] bg-gradient-to-br ${accentGradient} opacity-85`} />
            <div className={`flex-1 rounded-[1px] bg-gradient-to-br ${accentGradient} opacity-75`} />
          </div>
          <div className="flex h-full w-[5px] flex-col justify-evenly items-center">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="h-[3px] w-[2.5px] rounded-[0.5px] bg-stone-300/80" />
            ))}
          </div>
        </div>
      );
    case 'polaroid-pip':
      return (
        <div className="relative h-10 w-7 overflow-hidden rounded-md bg-zinc-800/80 ring-1 ring-white/20">
          <div
            className={`absolute left-[3px] top-[5px] h-[24px] w-[18px] -rotate-6 rounded-[1.5px] bg-stone-100 p-[1.5px] pb-[4px] shadow`}
          >
            <div className={`h-full w-full bg-gradient-to-br ${accentGradient}`} />
          </div>
          <div
            className={`absolute bottom-[3px] right-[2px] h-[16px] w-[13px] rotate-6 rounded-[1.5px] bg-stone-100 p-[1px] pb-[3px] shadow`}
          >
            <div className={`h-full w-full bg-gradient-to-tl ${accentGradient}`} />
          </div>
        </div>
      );
    case 'diagonal':
      return (
        <div className="relative h-10 w-7 overflow-hidden rounded-md bg-zinc-900 ring-1 ring-white/20">
          <div
            className={`absolute inset-0 bg-gradient-to-br ${accentGradient}`}
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 26%, 0 74%)' }}
          />
          <div
            className="absolute inset-0 bg-gradient-to-tl from-zinc-950 via-cyan-900 to-cyan-400/70"
            style={{ clipPath: 'polygon(0 74%, 100% 26%, 100% 100%, 0 100%)' }}
          />
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 28 40" preserveAspectRatio="none">
            <line x1="0" y1="29.6" x2="28" y2="10.4" stroke="#ffffff" strokeWidth="1.5" />
          </svg>
        </div>
      );
    case 'kaleido-4':
      return (
        <div className="grid h-10 w-7 grid-cols-2 grid-rows-2 overflow-hidden rounded-md ring-1 ring-white/20">
          <div className={`bg-gradient-to-br ${accentGradient}`} />
          <div className={`bg-gradient-to-bl ${accentGradient}`} />
          <div className={`bg-gradient-to-tr ${accentGradient}`} />
          <div className={`bg-gradient-to-tl ${accentGradient}`} />
        </div>
      );
    case 'center-heart':
      return (
        <div className="relative flex h-10 w-7 items-center justify-center overflow-hidden rounded-md bg-rose-950/80 ring-1 ring-white/20">
          <svg viewBox="0 0 24 24" className="h-5 w-5 drop-shadow">
            <path
              d="M12 21s-7-4.5-9.2-8.7C.9 8.6 3.1 4.5 7.2 4.5c2.2 0 3.7 1.2 4.8 2.8 1.1-1.6 2.6-2.8 4.8-2.8 4.1 0 6.3 4.1 4.4 7.8C19 16.5 12 21 12 21z"
              fill="#fb7185"
              stroke="#fff1f2"
              strokeWidth="1.4"
            />
          </svg>
        </div>
      );
    case 'tri-arch':
      return (
        <div className="relative h-10 w-7 overflow-hidden rounded-md bg-teal-950/80 ring-1 ring-white/20">
          <div
            className={`mx-auto mt-[3px] h-[22px] w-[18px] rounded-t-full border border-white/80 bg-gradient-to-b ${accentGradient}`}
          />
          <div className="absolute bottom-[4px] left-[2px] h-[11px] w-[11px] rounded-full border border-white/80 bg-teal-400/80" />
          <div className="absolute bottom-[4px] right-[2px] h-[11px] w-[11px] rounded-full border border-white/80 bg-emerald-300/80" />
        </div>
      );
    case 'pip-corner':
      return (
        <div className={`relative h-10 w-7 overflow-hidden rounded-md bg-gradient-to-br ${accentGradient} ring-1 ring-white/20`}>
          <div className="absolute bottom-[3px] right-[3px] h-[14px] w-[11px] rounded-[3px] border border-white/90 bg-zinc-900/90 shadow" />
          <span className="absolute left-[2px] top-[2px] h-[3px] w-[3px] border-l border-t border-white/80" />
          <span className="absolute right-[2px] top-[2px] h-[3px] w-[3px] border-r border-t border-white/80" />
        </div>
      );
    case 'strip-3':
      return (
        <div className="flex h-10 w-7 flex-col gap-[2px] overflow-hidden rounded-md bg-black p-[1.5px] ring-1 ring-white/20">
          <div className={`flex-1 bg-gradient-to-r ${accentGradient}`} />
          <div className={`flex-1 bg-gradient-to-l ${accentGradient} opacity-85`} />
          <div className={`flex-1 bg-gradient-to-r ${accentGradient} opacity-75`} />
        </div>
      );
    case 'strip-3-offset':
      return (
        <div className="flex h-10 w-7 flex-col justify-center gap-[2.5px] overflow-hidden rounded-md bg-zinc-950 p-[2px] ring-1 ring-white/20">
          <div className={`h-[9px] w-[85%] rounded-[1px] bg-gradient-to-r ${accentGradient} shadow-[-1px_0_0_#22d3ee,1px_0_0_#f43f5e]`} />
          <div className={`ml-auto h-[9px] w-[85%] rounded-[1px] bg-gradient-to-r ${accentGradient} shadow-[-1px_0_0_#22d3ee,1px_0_0_#f43f5e]`} />
          <div className={`h-[9px] w-[85%] rounded-[1px] bg-gradient-to-r ${accentGradient} shadow-[-1px_0_0_#22d3ee,1px_0_0_#f43f5e]`} />
        </div>
      );
    case 'split-v':
      return (
        <div className={`grid h-10 w-7 grid-cols-2 overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
          <div className={`bg-gradient-to-br ${accentGradient}`} />
          <div className={`bg-gradient-to-bl ${accentGradient} opacity-80`} />
        </div>
      );
    case 'split-h':
      return (
        <div className={`grid h-10 w-7 grid-rows-2 overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
          <div className={`bg-gradient-to-b ${accentGradient}`} />
          <div className={`bg-gradient-to-t ${accentGradient} opacity-80`} />
        </div>
      );
    case 'triple-hero':
      return (
        <div className={`flex h-10 w-7 flex-col overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
          <div className={`h-[54%] w-full bg-gradient-to-br ${accentGradient}`} />
          <div className={`grid flex-1 grid-cols-2 ${gapClass}`}>
            <div className={`bg-gradient-to-tr ${accentGradient} opacity-80`} />
            <div className={`bg-gradient-to-tl ${accentGradient} opacity-70`} />
          </div>
        </div>
      );
    case '2x2':
    default:
      return (
        <div className={`grid h-10 w-7 grid-cols-2 grid-rows-2 overflow-hidden rounded-md p-[1px] ${gapClass}`} style={bgStyle}>
          <div className={`bg-gradient-to-br ${accentGradient}`} />
          <div className={`bg-gradient-to-bl ${accentGradient} opacity-80`} />
          <div className={`bg-gradient-to-tr ${accentGradient} opacity-75`} />
          <div className={`bg-gradient-to-tl ${accentGradient} opacity-95`} />
        </div>
      );
  }
}

export function VariationCarousel({
  activeVariationId,
  variationMap,
  onSelectVariation,
  onStepVariation,
}: VariationCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = itemRefs.current[activeVariationId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeVariationId]);

  const activeIdx = VARIATION_PRESETS.findIndex((v) => v.id === activeVariationId);
  const activeDef = VARIATION_PRESETS[activeIdx] ?? VARIATION_PRESETS[0];

  return (
    <div className="shrink-0 border-t border-white/[0.06] bg-[#0d0d13]/95 px-2 py-1.5 backdrop-blur-md lg:px-3 lg:py-2.5">
      <div className="mx-auto flex max-w-4xl items-center gap-1.5 lg:gap-2">
        <button
          type="button"
          onClick={() => onStepVariation(-1)}
          aria-label="Previous variation"
          title="Previous variation (←)"
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-amber-200 active:scale-95 sm:flex"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {/* Horizontally swipeable variation strip */}
        <div
          ref={scrollerRef}
          className="no-scrollbar flex flex-1 snap-x snap-mandatory items-center gap-1.5 overflow-x-auto overscroll-x-contain px-1 py-0.5 scroll-smooth lg:gap-2"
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
                    ? 'scale-[1.02] border-amber-400/80 bg-amber-400/12 shadow-[0_0_20px_rgba(251,191,36,0.16)]'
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
                      className={`whitespace-nowrap text-[11px] font-semibold ${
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
                  <span
                    className={`text-[10px] ${
                      preset.adaptive ? 'font-medium text-cyan-300' : 'text-zinc-500'
                    }`}
                  >
                    {preset.shortTag}
                  </span>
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
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-amber-200 active:scale-95 sm:flex"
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
