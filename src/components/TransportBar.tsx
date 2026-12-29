import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat,
  Crosshair,
  ScanFace,
  Grid2x2,
} from 'lucide-react';
import type { TrackerStatus } from '../types/editor';

interface TransportBarProps {
  isPlaying: boolean;
  isMuted: boolean;
  isLooping: boolean;
  currentTime: number;
  duration: number;
  showGuides: boolean;
  trackerStatus: TrackerStatus;
  trackingMode: 'locked' | 'smooth';
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onToggleGuides: () => void;
  onSeek: (timeSec: number) => void;
  onRedetect: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export function TransportBar({
  isPlaying,
  isMuted,
  isLooping,
  currentTime,
  duration,
  showGuides,
  trackerStatus,
  trackingMode,
  onTogglePlay,
  onToggleMute,
  onToggleLoop,
  onToggleGuides,
  onSeek,
  onRedetect,
}: TransportBarProps) {
  return (
    <div className="shrink-0 border-t border-white/[0.08] bg-[#101016]/95 px-3 py-2 backdrop-blur-md lg:px-4 lg:py-3">
      <div className="mx-auto flex max-w-3xl flex-col gap-1.5 lg:gap-2.5">
        {/* Scrub timeline */}
        <div className="flex items-center gap-2.5">
          <span className="w-10 text-right font-mono text-[10px] tabular-nums text-zinc-400 lg:w-12 lg:text-[11px]">
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, duration)}
            step={0.01}
            value={Math.min(currentTime, Math.max(0.1, duration))}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek timeline"
            className="studio-slider flex-1"
          />
          <span className="w-10 font-mono text-[10px] tabular-nums text-zinc-500 lg:w-12 lg:text-[11px]">
            {formatTime(duration)}
          </span>
        </div>

        {/* Transport buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 transition hover:bg-amber-300 active:scale-95 lg:h-9 lg:w-9"
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-current lg:h-4 lg:w-4" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current lg:h-4 lg:w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.08] hover:text-white lg:h-9 lg:w-9"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500 lg:h-4 lg:w-4" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleLoop}
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition lg:h-9 lg:w-9 ${
                isLooping
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white'
              }`}
              title="Loop playback"
            >
              <Repeat className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleGuides}
              className={`flex h-8 items-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition lg:h-9 lg:px-2.5 ${
                showGuides
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white'
              }`}
              title="Toggle split guide"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Guides</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium lg:gap-1.5 lg:px-2.5 lg:py-1 lg:text-[11px] ${
                trackerStatus === 'detected'
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                  : trackerStatus === 'loading'
                    ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                    : 'border-white/10 bg-white/[0.04] text-zinc-400'
              }`}
            >
              <ScanFace className="h-3 w-3" />
              {trackerStatus === 'loading' && 'Detecting…'}
              {trackerStatus === 'detected' && (trackingMode === 'locked' ? 'Locked' : 'Tracking')}
              {(trackerStatus === 'fallback' || trackerStatus === 'error') && 'Manual'}
              {(trackerStatus === 'idle' || trackerStatus === 'ready') && 'Auto'}
            </span>

            <button
              type="button"
              onClick={onRedetect}
              disabled={trackerStatus === 'loading'}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-2.5 text-[11px] font-medium text-zinc-200 transition hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-amber-200 disabled:opacity-50 lg:h-9 lg:px-3 lg:text-xs"
              title="Re-detect face and lips at the current frame"
            >
              <Crosshair className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Re-detect here</span>
              <span className="sm:hidden">Lock</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
