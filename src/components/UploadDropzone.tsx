import { useRef, useState } from 'react';
import { Film, Sparkles, Upload, AlertCircle, ScanFace } from 'lucide-react';

interface UploadDropzoneProps {
  onFileSelected: (file: File) => void;
  error?: string | null;
}

export function UploadDropzone({ onFileSelected, error }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 py-6 sm:px-6 sm:py-10 stage-grid">
      <div className="mx-auto flex w-full max-w-4xl flex-col-reverse items-center gap-8 lg:flex-row lg:items-center lg:gap-14">
        {/* Left: Visual 2x2 layout preview schematic */}
        <div className="relative flex flex-col items-center">
          <div className="relative h-[340px] w-[192px] overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-amber-400/20">
            <div className="grid h-full w-full grid-cols-2 grid-rows-2">
              <div className="relative flex flex-col items-center justify-center border-b border-r border-white/10 bg-gradient-to-br from-amber-500/20 via-zinc-900 to-zinc-950 p-2 text-center">
                <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-amber-300">
                  TL
                </span>
                <span className="mt-1.5 text-[11px] font-medium text-zinc-200">Full</span>
                <span className="text-[9px] text-zinc-400">0° upright</span>
              </div>
              <div className="relative flex flex-col items-center justify-center border-b border-white/10 bg-gradient-to-bl from-rose-500/20 via-zinc-900 to-zinc-950 p-2 text-center">
                <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-rose-300">
                  TR
                </span>
                <span className="mt-1.5 text-[11px] font-medium text-zinc-200">Lips</span>
                <span className="text-[9px] text-zinc-400">−90° CCW</span>
              </div>
              <div className="relative flex flex-col items-center justify-center border-r border-white/10 bg-gradient-to-tr from-rose-500/20 via-zinc-900 to-zinc-950 p-2 text-center">
                <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-rose-300">
                  BL
                </span>
                <span className="mt-1.5 text-[11px] font-medium text-zinc-200">Lips</span>
                <span className="text-[9px] text-zinc-400">+90° CW</span>
              </div>
              <div className="relative flex flex-col items-center justify-center bg-gradient-to-tl from-amber-400/25 via-zinc-900 to-zinc-950 p-2 text-center">
                <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-amber-300">
                  BR
                </span>
                <span className="mt-1.5 text-[11px] font-medium text-zinc-200">Face</span>
                <span className="text-[9px] text-zinc-400">Close-up</span>
              </div>
            </div>
            {/* Exact center 50/50 crosshair marker */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300 bg-amber-400/40 shadow" />
          </div>
          <span className="mt-3 text-[11px] font-medium tracking-wide text-zinc-500">
            9:16 • Exact 50/50 Split
          </span>
        </div>

        {/* Right: Hero Dropzone */}
        <div className="flex w-full max-w-lg flex-col gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Instant 2×2 Split Video Editor
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Turn any clip into a <span className="text-amber-400">FRAME 2×2</span> edit
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
              Automatically crops, rotates, and arranges your video into the signature four-tile
              collage — full portrait, rotated lip twins, and face close-up — right in your browser.
              Zero uploads to any server, original audio preserved.
            </p>
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label="Upload video"
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-7 sm:py-10 text-center transition-all duration-200 ${
              isDragging
                ? 'border-amber-400 bg-amber-400/10 scale-[1.01]'
                : 'border-white/15 bg-white/[0.03] hover:border-amber-400/60 hover:bg-white/[0.05]'
            }`}
          >
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl transition-colors ${
                isDragging
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-amber-400/15 text-amber-300 group-hover:bg-amber-400/25'
              }`}
            >
              <Upload className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-semibold text-white">
              Drop your video here, or <span className="text-amber-400 underline underline-offset-4">browse</span>
            </p>
            <p className="mt-1.5 text-xs text-zinc-500">
              Supports MP4, WebM, MOV • Portrait &amp; landscape clips
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <ScanFace className="h-3.5 w-3.5 text-amber-400/80" />
              Auto face &amp; lip framing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-amber-400/80" />
              MP4 export with audio
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
