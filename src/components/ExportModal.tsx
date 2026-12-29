import { useEffect, useState } from 'react';
import { X, Download, Film, CheckCircle2, AlertCircle, Loader2, Smartphone } from 'lucide-react';
import type { ExportResolution, VideoMetadata } from '../types/editor';
import { isLikelyMobileDevice, type ExportProgress, type ExportResult } from '../engine/exporter';
import { getOutputDimensions } from '../engine/compositor';

interface ExportModalProps {
  isOpen: boolean;
  videoMeta: VideoMetadata;
  aspectRatio: '9:16' | '4:5' | '1:1' | 'source';
  resolution: ExportResolution;
  exportFps: number;
  isExporting: boolean;
  progress: ExportProgress | null;
  result: ExportResult | null;
  error: string | null;
  onChangeResolution: (res: ExportResolution) => void;
  onChangeFps: (fps: number) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportModal({
  isOpen,
  videoMeta,
  aspectRatio,
  resolution,
  exportFps,
  isExporting,
  progress,
  result,
  error,
  onChangeResolution,
  onChangeFps,
  onStartExport,
  onCancelExport,
  onClose,
}: ExportModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const mobile = isLikelyMobileDevice();

  useEffect(() => {
    if (!result) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [result]);

  if (!isOpen) return null;

  const dims = getOutputDimensions(aspectRatio, videoMeta.width, videoMeta.height, resolution);
  const fps = exportFps;
  const pct = progress ? Math.round(progress.progress * 100) : 0;

  const handleDownload = () => {
    if (!result || !previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#14141c] shadow-[0_30px_90px_rgba(0,0,0,0.85)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">Export 2×2 Video</h2>
          </div>
          <button
            type="button"
            onClick={isExporting ? onCancelExport : onClose}
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Close export modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {!isExporting && !result && (
            <>
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Output Resolution</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['720p', '1080p'] as ExportResolution[]).map((res) => {
                    const d = getOutputDimensions(aspectRatio, videoMeta.width, videoMeta.height, res);
                    const active = resolution === res;
                    return (
                      <button
                        key={res}
                        type="button"
                        onClick={() => onChangeResolution(res)}
                        className={`rounded-xl border px-3.5 py-3 text-left transition ${
                          active
                            ? 'border-amber-400/60 bg-amber-400/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        <div className="text-sm font-semibold">
                          {res === '1080p' ? '1080p HD' : mobile ? '720p Smooth' : '720p Fast'}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                          {d.width}×{d.height} · {fps} fps
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Frame Rate</span>
                <div className="grid grid-cols-3 gap-2">
                  {[24, 30, 60].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onChangeFps(val)}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        exportFps === val
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      {val} fps{val === 30 ? ' (Rec)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              {mobile && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
                  <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    For smoothest phone exports with zero dropped frames, keep this tab open and
                    screen awake while rendering (720p · 30 fps recommended).
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-white/[0.07] bg-black/30 p-3.5 text-xs space-y-1.5 text-zinc-400">
                <div className="flex justify-between">
                  <span>Dimensions</span>
                  <span className="font-mono text-zinc-200">
                    {dims.width}×{dims.height}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Duration</span>
                  <span className="font-mono text-zinc-200">{videoMeta.duration.toFixed(1)}s</span>
                </div>
                <div className="flex justify-between">
                  <span>Original Audio</span>
                  <span className="text-zinc-200">
                    {videoMeta.hasAudio ? 'Preserved' : 'No audio track'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Processing</span>
                  <span className="text-zinc-200">Local (WebCodecs MP4 / fallback)</span>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                onClick={onStartExport}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 active:scale-[0.99]"
              >
                <Download className="h-4 w-4" />
                Render &amp; Export
              </button>
            </>
          )}

          {isExporting && progress && (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    {progress.phase === 'preparing' && 'Preparing video & audio…'}
                    {progress.phase === 'encoding' && `Rendering frames (${progress.currentFrame}/${progress.totalFrames})`}
                    {progress.phase === 'audio' && 'Muxing original audio…'}
                    {progress.phase === 'finalizing' && 'Finalizing file…'}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Engine: {progress.engine === 'webcodecs-mp4' ? 'WebCodecs H.264 MP4' : 'MediaRecorder'}
                    {progress.etaSeconds !== null && progress.etaSeconds > 0
                      ? ` · ~${Math.ceil(progress.etaSeconds)}s left`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-zinc-400">
                  <span>{pct}%</span>
                  <span>
                    {dims.width}×{dims.height}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onCancelExport}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                Cancel export
              </button>
            </div>
          )}

          {result && previewUrl && !isExporting && (
            <div className="space-y-4">
              <div className="space-y-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-2.5 text-xs text-emerald-200">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    Export complete · {formatBytes(result.blob.size)} · {result.width}×{result.height}
                    {result.hasAudio ? ' · Audio included' : ''}
                  </span>
                </div>
                <p className="pl-6 font-mono text-[10px] text-emerald-300/80">
                  {result.engine === 'webcodecs-mp4' ? 'Direct WebCodecs MP4' : 'MediaRecorder Fallback'} ·{' '}
                  {result.frameCount} frames · {result.fps} fps
                </p>
              </div>

              <div className="flex justify-center overflow-hidden rounded-xl border border-white/10 bg-black p-2">
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  preload="auto"
                  onLoadedMetadata={(e) => {
                    if (e.currentTarget.duration > 0.1) {
                      e.currentTarget.currentTime = 0.05;
                    }
                  }}
                  className="max-h-[280px] w-auto rounded-lg object-contain"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
                >
                  <Download className="h-4 w-4" />
                  Download {result.filename.endsWith('.mp4') ? 'MP4' : 'WebM'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08]"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
