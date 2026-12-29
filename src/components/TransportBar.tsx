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
    <div className="border-t border-white/[0.08] bg-[#101016]/95 px-4 py-3 backdrop-blur-md">
      <div className="mx-auto flex max-w-3xl flex-col gap-2.5">
        {/* Scrub timeline */}
        <div className="flex items-center gap-3">
          <span className="w-12 text-right font-mono text-[11px] tabular-nums text-zinc-400">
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
          <span className="w-12 font-mono text-[11px] tabular-nums text-zinc-500">
            {formatTime(duration)}
          </span>
        </div>

        {/* Transport buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 transition hover:bg-amber-300 active:scale-95"
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current translate-x-[1px]" />}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-zinc-500" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleLoop}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                isLooping
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white'
              }`}
              title="Loop playback"
            >
              <Repeat className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleGuides}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                showGuides
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white'
              }`}
              title="Toggle draggable 50/50 split guide"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Guides</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
                trackerStatus === 'detected'
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                  : trackerStatus === 'loading'
                    ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                    : 'border-white/10 bg-white/[0.04] text-zinc-400'
              }`}
            >
              <ScanFace className="h-3 w-3" />
              {trackerStatus === 'loading' && 'Loading face model…'}
              {trackerStatus === 'detected' && (trackingMode === 'locked' ? 'Face locked' : 'Live tracking')}
              {trackerStatus === 'fallback' && 'Manual crop'}
              {trackerStatus === 'error' && 'Manual crop'}
              {(trackerStatus === 'idle' || trackerStatus === 'ready') && 'Auto-framing ready'}
            </span>

            <button
              type="button"
              onClick={onRedetect}
              disabled={trackerStatus === 'loading'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 transition hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-amber-200 disabled:opacity-50"
              title="Re-detect face and lips at the current frame"
            >
              <Crosshair className="h-3.5 w-3.5 text-amber-400" />
              <span>Re-detect here</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
