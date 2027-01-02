import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload, Grid2x2 } from 'lucide-react';
import type {
  EditorState,
  FaceAnchors,
  FilterConfig,
  FilterPresetId,
  QuadrantConfig,
  QuadrantId,
  TrackerStatus,
  VariationSettings,
  VideoMetadata,
} from './types/editor';
import {
  DEFAULT_FALLBACK_ANCHORS,
  FILTER_PRESETS,
  VARIATION_PRESETS,
  cloneVariationSettings,
  createInitialVariationMap,
  getActiveQuadrantIds,
  getTwinPair,
  isVariationModified,
} from './presets/frame2x2';
import { FaceAnchorTracker, seekVideo, smoothAnchors } from './engine/faceTracker';
import type { SceneStats } from './engine/sceneAnalyzer';
import { exportVideo, isLikelyMobileDevice, type ExportProgress, type ExportResult } from './engine/exporter';
import { UploadDropzone } from './components/UploadDropzone';
import { PreviewCanvas } from './components/PreviewCanvas';
import { VariationCarousel } from './components/VariationCarousel';
import { TransportBar } from './components/TransportBar';
import { ControlSidebar } from './components/ControlSidebar';
import { ExportModal } from './components/ExportModal';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function detectVideoHasAudio(video: HTMLVideoElement): boolean {
  const anyVideo = video as HTMLVideoElement & {
    mozHasAudio?: boolean;
    webkitAudioDecodedByteCount?: number;
    audioTracks?: { length: number };
  };
  if (typeof anyVideo.mozHasAudio === 'boolean') return anyVideo.mozHasAudio;
  if (anyVideo.audioTracks && anyVideo.audioTracks.length > 0) return true;
  if (typeof anyVideo.webkitAudioDecodedByteCount === 'number') {
    return anyVideo.webkitAudioDecodedByteCount > 0 || true;
  }
  return true;
}

export function App() {
  // Each variation keeps its own independently tweaked layout, quadrants, filter & overlay
  const [variationMap, setVariationMap] = useState<Record<string, VariationSettings>>(() =>
    createInitialVariationMap(),
  );
  const [activeVariationId, setActiveVariationId] = useState<string>(VARIATION_PRESETS[0].id);

  // Shared global studio settings
  const [tracking, setTracking] = useState<EditorState['tracking']>({
    enabled: true,
    mode: 'locked',
    smoothing: 0.22,
  });
  const [exportResolution, setExportResolution] = useState<EditorState['exportResolution']>(() =>
    isLikelyMobileDevice() ? '720p' : '1080p',
  );
  const [exportFps, setExportFps] = useState<number>(30);
  const [showGuides, setShowGuides] = useState(false);
  // On touch phones or narrow viewports, lock direct canvas pan by default so swipes never drag the crop
  const [cropUnlocked, setCropUnlocked] = useState<boolean>(
    () => !isLikelyMobileDevice() && (typeof window === 'undefined' || window.innerWidth >= 1024),
  );

  const activeVariation =
    variationMap[activeVariationId] ?? VARIATION_PRESETS[0].defaults;

  const state: EditorState = useMemo(
    () => ({
      ...activeVariation,
      tracking,
      exportResolution,
      showGuides,
    }),
    [activeVariation, tracking, exportResolution, showGuides],
  );

  const activeVariationModified = useMemo(
    () => isVariationModified(activeVariationId, activeVariation),
    [activeVariationId, activeVariation],
  );

  const [videoMeta, setVideoMeta] = useState<VideoMetadata | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [activeQuadrant, setActiveQuadrant] = useState<QuadrantId>('tr');

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [renderTick, setRenderTick] = useState(0);

  const [trackerStatus, setTrackerStatus] = useState<TrackerStatus>('idle');
  const [sceneStats, setSceneStats] = useState<SceneStats | null>(null);
  const trackerRef = useRef<FaceAnchorTracker | null>(null);
  const anchorsRef = useRef<FaceAnchors>({ ...DEFAULT_FALLBACK_ANCHORS });
  const lockedAnchorsRef = useRef<FaceAnchors>({ ...DEFAULT_FALLBACK_ANCHORS });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const lastLiveTrackMsRef = useRef(0);

  // Export modal state
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const bumpRender = useCallback(() => setRenderTick((n) => n + 1), []);

  // Update helper scoped strictly to the currently active variation
  const updateActiveVariation = useCallback(
    (updater: (prev: VariationSettings) => VariationSettings) => {
      setVariationMap((prevMap) => {
        const current = prevMap[activeVariationId] ?? VARIATION_PRESETS[0].defaults;
        return {
          ...prevMap,
          [activeVariationId]: updater(current),
        };
      });
    },
    [activeVariationId],
  );

  // Initialize tracker lazily once
  const getTracker = useCallback(() => {
    if (!trackerRef.current) {
      trackerRef.current = new FaceAnchorTracker();
    }
    return trackerRef.current;
  }, []);

  useEffect(() => {
    return () => {
      trackerRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (videoMeta?.url) {
        URL.revokeObjectURL(videoMeta.url);
      }
    };
  }, [videoMeta?.url]);

  const runLockedDetection = useCallback(
    async (videoEl: HTMLVideoElement, preferredTime?: number) => {
      if (!tracking.enabled) {
        anchorsRef.current = { ...DEFAULT_FALLBACK_ANCHORS };
        lockedAnchorsRef.current = { ...DEFAULT_FALLBACK_ANCHORS };
        setTrackerStatus('fallback');
        bumpRender();
        return;
      }

      setTrackerStatus('loading');
      const tracker = getTracker();
      const detected = await tracker.detectBestLockedFrame(videoEl, preferredTime);
      anchorsRef.current = detected;
      lockedAnchorsRef.current = detected;
      setTrackerStatus(
        detected.detected ? 'detected' : tracker.hasFailed() ? 'error' : 'fallback',
      );
      bumpRender();
    },
    [tracking.enabled, getTracker, bumpRender],
  );

  // Variation selection & arrow swiping
  const handleSelectVariation = useCallback(
    (id: string) => {
      setActiveVariationId(id);
      const next = variationMap[id] ?? VARIATION_PRESETS.find((v) => v.id === id)?.defaults;
      if (next) {
        const visible = getActiveQuadrantIds(next.layout.layoutMode);
        setActiveQuadrant((cur) => (visible.includes(cur) ? cur : visible[visible.length - 1]));
      }
      bumpRender();
    },
    [variationMap, bumpRender],
  );

  const handleStepVariation = useCallback(
    (delta: -1 | 1) => {
      const idx = VARIATION_PRESETS.findIndex((v) => v.id === activeVariationId);
      const nextIdx = (idx + delta + VARIATION_PRESETS.length) % VARIATION_PRESETS.length;
      handleSelectVariation(VARIATION_PRESETS[nextIdx].id);
    },
    [activeVariationId, handleSelectVariation],
  );

  // Handle video file upload
  const handleFileSelected = useCallback((file: File) => {
    setUploadError(null);
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name)) {
      setUploadError('Please upload a valid video file (MP4, MOV, or WebM).');
      return;
    }

    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;
    probe.playsInline = true;
    probe.src = url;

    probe.onloadedmetadata = () => {
      if (!probe.videoWidth || !probe.videoHeight || !Number.isFinite(probe.duration)) {
        URL.revokeObjectURL(url);
        setUploadError('Could not read video dimensions or duration. Try another file.');
        return;
      }
      anchorsRef.current = { ...DEFAULT_FALLBACK_ANCHORS };
      lockedAnchorsRef.current = { ...DEFAULT_FALLBACK_ANCHORS };
      setTrackerStatus('idle');
      setCurrentTime(0);
      setIsPlaying(false);
      setExportResult(null);
      setExportError(null);
      setVideoMeta({
        file,
        url,
        name: file.name,
        width: probe.videoWidth,
        height: probe.videoHeight,
        duration: probe.duration,
        fps: 30,
        hasAudio: detectVideoHasAudio(probe),
      });
    };

    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setUploadError('This video format could not be decoded by your browser.');
    };
  }, []);

  const handleVideoLoadedData = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.currentTime === 0 && v.duration > 0.05) {
      v.currentTime = 0.001;
    }
    requestAnimationFrame(() => bumpRender());
    void runLockedDetection(v, 0);
  }, [bumpRender, runLockedDetection]);

  // Video playback & live-tracking loop
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoMeta) return;

    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) return;
      if (video.readyState >= 2) {
        setCurrentTime(video.currentTime);

        if (tracking.enabled && tracking.mode === 'smooth' && trackerRef.current?.isLoaded()) {
          const now = performance.now();
          if (now - lastLiveTrackMsRef.current > 60) {
            lastLiveTrackMsRef.current = now;
            const sample = trackerRef.current.detectFrame(video, video.currentTime);
            if (sample) {
              anchorsRef.current = smoothAnchors(anchorsRef.current, sample, tracking.smoothing);
              setTrackerStatus('detected');
            }
          }
        }
        bumpRender();
      }
      if (!video.paused && !video.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPlay = () => {
      setIsPlaying(true);
      rafId = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setIsPlaying(false);
      cancelAnimationFrame(rafId);
      bumpRender();
    };
    const onEnded = () => {
      setIsPlaying(false);
      cancelAnimationFrame(rafId);
      bumpRender();
    };
    const onSeeked = () => {
      setCurrentTime(video.currentTime);
      bumpRender();
    };

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('seeked', onSeeked);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('seeked', onSeeked);
    };
  }, [videoMeta, tracking.enabled, tracking.mode, tracking.smoothing, bumpRender]);

  // Lazy-load model if switching to smooth live tracking
  useEffect(() => {
    if (!videoMeta || !tracking.enabled || tracking.mode !== 'smooth') return;
    const tracker = getTracker();
    if (!tracker.isLoaded()) {
      setTrackerStatus('loading');
      void tracker.ensureLoaded().then((ok) => {
        setTrackerStatus(ok ? 'detected' : 'error');
      });
    }
  }, [videoMeta, tracking.enabled, tracking.mode, getTracker]);

  // Keyboard shortcuts (Space play/pause, Left/Right swipe variations, R reset tile)
  useEffect(() => {
    if (!videoMeta) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          if (v.paused) v.play().catch(() => {});
          else v.pause();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepVariation(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepVariation(1);
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const def = VARIATION_PRESETS.find((v) => v.id === activeVariationId);
        if (def) {
          updateActiveVariation((prev) => ({
            ...prev,
            quadrants: {
              ...prev.quadrants,
              [activeQuadrant]: { ...def.defaults.quadrants[activeQuadrant] },
            },
          }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoMeta, activeQuadrant, activeVariationId, handleStepVariation, updateActiveVariation]);

  // Per-variation quadrant updaters (respecting twin lip linking for current layoutMode)
  const handleUpdateQuadrant = useCallback(
    (id: QuadrantId, patch: Partial<QuadrantConfig>) => {
      updateActiveVariation((prev) => {
        const nextQuadrants = { ...prev.quadrants };
        nextQuadrants[id] = { ...nextQuadrants[id], ...patch };

        const pair = getTwinPair(prev.layout.layoutMode);
        if (prev.linkLipTwins && pair && pair.includes(id)) {
          const twinId = pair[0] === id ? pair[1] : pair[0];
          const mirroredPatch: Partial<QuadrantConfig> = {};
          if (patch.anchorMode !== undefined) mirroredPatch.anchorMode = patch.anchorMode;
          if (patch.zoom !== undefined) mirroredPatch.zoom = patch.zoom;
          if (patch.offsetX !== undefined) mirroredPatch.offsetX = patch.offsetX;
          if (patch.offsetY !== undefined) mirroredPatch.offsetY = patch.offsetY;
          if (patch.flipX !== undefined) mirroredPatch.flipX = patch.flipX;
          if (patch.flipY !== undefined) mirroredPatch.flipY = patch.flipY;
          nextQuadrants[twinId] = { ...nextQuadrants[twinId], ...mirroredPatch };
        }

        return { ...prev, quadrants: nextQuadrants };
      });
    },
    [updateActiveVariation],
  );

  const handlePanQuadrant = useCallback(
    (id: QuadrantId, dOffsetX: number, dOffsetY: number) => {
      updateActiveVariation((prev) => {
        const cur = prev.quadrants[id];
        const nextX = clamp(cur.offsetX + dOffsetX, -0.48, 0.48);
        const nextY = clamp(cur.offsetY + dOffsetY, -0.48, 0.48);
        const nextQuadrants = {
          ...prev.quadrants,
          [id]: { ...cur, offsetX: nextX, offsetY: nextY },
        };
        const pair = getTwinPair(prev.layout.layoutMode);
        if (prev.linkLipTwins && pair && pair.includes(id)) {
          const twinId = pair[0] === id ? pair[1] : pair[0];
          nextQuadrants[twinId] = { ...nextQuadrants[twinId], offsetX: nextX, offsetY: nextY };
        }
        return { ...prev, quadrants: nextQuadrants };
      });
    },
    [updateActiveVariation],
  );

  const handleZoomQuadrant = useCallback(
    (id: QuadrantId, deltaZoom: number) => {
      updateActiveVariation((prev) => {
        const cur = prev.quadrants[id];
        const nextZoom = clamp(Number((cur.zoom + deltaZoom).toFixed(2)), 1, 4.5);
        const nextQuadrants = {
          ...prev.quadrants,
          [id]: { ...cur, zoom: nextZoom },
        };
        const pair = getTwinPair(prev.layout.layoutMode);
        if (prev.linkLipTwins && pair && pair.includes(id)) {
          const twinId = pair[0] === id ? pair[1] : pair[0];
          nextQuadrants[twinId] = { ...nextQuadrants[twinId], zoom: nextZoom };
        }
        return { ...prev, quadrants: nextQuadrants };
      });
    },
    [updateActiveVariation],
  );

  const handleResetQuadrant = useCallback(
    (id: QuadrantId) => {
      const def = VARIATION_PRESETS.find((v) => v.id === activeVariationId);
      if (!def) return;
      updateActiveVariation((prev) => ({
        ...prev,
        quadrants: {
          ...prev.quadrants,
          [id]: { ...def.defaults.quadrants[id] },
        },
      }));
    },
    [activeVariationId, updateActiveVariation],
  );

  const handleResetVariation = useCallback(() => {
    const def = VARIATION_PRESETS.find((v) => v.id === activeVariationId);
    if (!def) return;
    setVariationMap((prev) => ({
      ...prev,
      [activeVariationId]: cloneVariationSettings(def.defaults),
    }));
  }, [activeVariationId]);

  const handleApplyFilterPreset = useCallback(
    (presetId: FilterPresetId) => {
      updateActiveVariation((prev) => ({
        ...prev,
        filter: { ...FILTER_PRESETS[presetId].values },
      }));
    },
    [updateActiveVariation],
  );

  const handleUpdateFilter = useCallback(
    (patch: Partial<FilterConfig>) => {
      updateActiveVariation((prev) => ({
        ...prev,
        filter: { ...prev.filter, ...patch },
      }));
    },
    [updateActiveVariation],
  );

  const handleTogglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.ended) v.currentTime = 0;
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, []);

  const handleSeek = useCallback(
    (timeSec: number) => {
      const v = videoRef.current;
      if (!v) return;
      setCurrentTime(timeSec);
      void seekVideo(v, timeSec).then(() => bumpRender());
    },
    [bumpRender],
  );

  const handleRedetect = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    void runLockedDetection(v, v.currentTime);
  }, [runLockedDetection]);

  const handleStartExport = useCallback(async () => {
    if (!videoMeta) return;
    videoRef.current?.pause();
    setExportError(null);
    setExportResult(null);
    setIsExporting(true);

    const abort = new AbortController();
    exportAbortRef.current = abort;

    try {
      const result = await exportVideo(
        videoMeta,
        state,
        lockedAnchorsRef.current,
        trackerRef.current,
        (prog) => setExportProgress(prog),
        abort.signal,
        exportFps,
      );
      setExportResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // user cancelled cleanly
      } else {
        setExportError(err instanceof Error ? err.message : 'Export failed unexpectedly.');
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  }, [videoMeta, state, exportFps]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  return (
    <div
      className={`flex flex-col bg-[#09090d] text-zinc-100 ${
        videoMeta ? 'h-[100dvh] overflow-hidden overscroll-none' : 'min-h-[100dvh]'
      }`}
    >
      {/* Top Studio Header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0e0e14]/95 px-3 backdrop-blur-md lg:h-14 lg:px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950 shadow">
            <Grid2x2 className="h-4 w-4 stroke-[2.5]" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-white">FRAME</span>
              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                2×2
              </span>
            </div>
            <p className="hidden text-[10px] text-zinc-500 sm:block">
              {videoMeta
                ? `${videoMeta.name} · ${videoMeta.width}×${videoMeta.height}`
                : 'Client-side split video studio'}
            </p>
          </div>
        </div>

        {videoMeta && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Replace video</span>
            </button>
            <input
              ref={replaceInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFileSelected(e.target.files[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => {
                setExportResult(null);
                setExportError(null);
                setIsExportOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      {!videoMeta ? (
        <UploadDropzone onFileSelected={handleFileSelected} error={uploadError} />
      ) : (
        <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <video
            ref={videoRef}
            src={videoMeta.url}
            muted={isMuted}
            loop={isLooping}
            playsInline
            crossOrigin="anonymous"
            preload="auto"
            onLoadedData={handleVideoLoadedData}
            className="hidden"
          />

          {/* Preview + Swipeable Variation Carousel + Transport */}
          <section className="flex min-h-0 min-w-0 flex-1 flex-col">
            <PreviewCanvas
              videoRef={videoRef}
              videoMeta={videoMeta}
              state={state}
              anchorsRef={anchorsRef}
              activeQuadrant={activeQuadrant}
              cropUnlocked={cropUnlocked}
              onToggleCropUnlocked={() => setCropUnlocked((u) => !u)}
              onTogglePlay={handleTogglePlay}
              onStepVariation={handleStepVariation}
              onSelectQuadrant={setActiveQuadrant}
              onPanQuadrant={handlePanQuadrant}
              onZoomQuadrant={handleZoomQuadrant}
              onResetQuadrant={handleResetQuadrant}
              onUpdateSplit={(splitX, splitY) =>
                updateActiveVariation((prev) => ({
                  ...prev,
                  layout: { ...prev.layout, splitX, splitY },
                }))
              }
              onSceneStats={setSceneStats}
              renderTick={renderTick}
            />

            <VariationCarousel
              activeVariationId={activeVariationId}
              variationMap={variationMap}
              onSelectVariation={handleSelectVariation}
              onStepVariation={handleStepVariation}
            />

            <TransportBar
              isPlaying={isPlaying}
              isMuted={isMuted}
              isLooping={isLooping}
              currentTime={currentTime}
              duration={videoMeta.duration}
              showGuides={showGuides}
              trackerStatus={trackerStatus}
              trackingMode={tracking.mode}
              onTogglePlay={handleTogglePlay}
              onToggleMute={() => setIsMuted((m) => !m)}
              onToggleLoop={() => setIsLooping((l) => !l)}
              onToggleGuides={() => setShowGuides((g) => !g)}
              onSeek={handleSeek}
              onRedetect={handleRedetect}
            />
          </section>

          {/* Right Inspector Sidebar */}
          <ControlSidebar
            state={state}
            activeVariationId={activeVariationId}
            activeVariationModified={activeVariationModified}
            activeQuadrant={activeQuadrant}
            trackerStatus={trackerStatus}
            sceneStats={sceneStats}
            onSelectQuadrant={setActiveQuadrant}
            onUpdateQuadrant={handleUpdateQuadrant}
            onToggleLinkLipTwins={() =>
              updateActiveVariation((prev) => ({ ...prev, linkLipTwins: !prev.linkLipTwins }))
            }
            onResetQuadrant={handleResetQuadrant}
            onResetVariation={handleResetVariation}
            onSelectVariation={handleSelectVariation}
            onUpdateLayout={(patch) =>
              updateActiveVariation((prev) => ({
                ...prev,
                layout: { ...prev.layout, ...patch },
              }))
            }
            onApplyFilterPreset={handleApplyFilterPreset}
            onUpdateFilter={handleUpdateFilter}
            onUpdateOverlay={(patch) =>
              updateActiveVariation((prev) => ({
                ...prev,
                overlay: { ...prev.overlay, ...patch },
              }))
            }
            onUpdateTracking={(patch) => setTracking((prev) => ({ ...prev, ...patch }))}
            onRedetect={handleRedetect}
          />
        </main>
      )}

      {videoMeta && (
        <ExportModal
          isOpen={isExportOpen}
          videoMeta={videoMeta}
          aspectRatio={state.layout.aspectRatio}
          resolution={exportResolution}
          exportFps={exportFps}
          isExporting={isExporting}
          progress={exportProgress}
          result={exportResult}
          error={exportError}
          onChangeResolution={setExportResolution}
          onChangeFps={setExportFps}
          onStartExport={() => void handleStartExport()}
          onCancelExport={handleCancelExport}
          onClose={() => {
            if (!isExporting) setIsExportOpen(false);
          }}
        />
      )}
    </div>
  );
}

export default App;
