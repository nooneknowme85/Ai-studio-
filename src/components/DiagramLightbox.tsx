import { useEffect, useRef, useState } from 'react';
import { Loader2, Minus, Plus, RefreshCw, RotateCcw, X } from 'lucide-react';
import { DiagramPin, QuizQuestion } from '../types/game';
import { SvgDiagram } from './SvgDiagrams';

function isBrowserSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (!navigator.onLine) return true;
  const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
  return conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g';
}

interface DiagramLightboxProps {
  question?: QuizQuestion;
  imageUrl?: string;
  imageAlt?: string;
  title?: string;
  pins?: DiagramPin[];
  onClose: () => void;
}

const ZOOM_LEVELS = [1, 1.5, 2.25, 3];

export function DiagramLightbox({
  question,
  imageUrl,
  imageAlt,
  title,
  pins,
  onClose,
}: DiagramLightboxProps) {
  const [zoomIndex, setZoomIndex] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const zoom = ZOOM_LEVELS[zoomIndex];
  const resolvedImageUrl = imageUrl ?? question?.imageUrl;
  const resolvedAlt = imageAlt ?? question?.imageAlt ?? 'Zoomed diagram';
  const resolvedTitle = title ?? (question?.prompt || 'Full-resolution diagram view');
  const resolvedPins = pins ?? question?.diagramPins;
  const resolvedSvgId = imageUrl ? undefined : question?.svgDiagramId;

  const hasRemoteImage = Boolean(!resolvedSvgId && resolvedImageUrl);
  const [imgStatus, setImgStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>(() =>
    hasRemoteImage ? 'loading' : 'idle'
  );
  const [imgSlow, setImgSlow] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!hasRemoteImage) {
      setImgStatus('idle');
      setImgSlow(false);
      return;
    }

    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgStatus('loaded');
      setImgSlow(false);
      return;
    }

    setImgStatus('loading');
    setImgSlow(isBrowserSlowConnection());
    const slowTimer = window.setTimeout(() => setImgSlow(true), 2200);
    return () => window.clearTimeout(slowTimer);
  }, [hasRemoteImage, resolvedImageUrl, retryNonce]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setZoomIndex((i) => Math.min(ZOOM_LEVELS.length - 1, i + 1));
      } else if (e.key === '-') {
        setZoomIndex((i) => {
          const next = Math.max(0, i - 1);
          if (next === 0) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleReset = () => {
    setZoomIndex(0);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    setDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || zoom <= 1) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Zoomed diagram viewer"
      className="fixed inset-0 z-50 flex flex-col bg-[#0b0e13]/95 animate-modal-rise"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10 bg-[#121720]">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#f3efe6] truncate">{resolvedTitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-lg bg-white/8 p-1">
            <button
              type="button"
              onClick={() =>
                setZoomIndex((i) => {
                  const next = Math.max(0, i - 1);
                  if (next === 0) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              disabled={zoomIndex === 0}
              aria-label="Zoom out"
              className="w-8 h-8 flex items-center justify-center rounded-md text-[#f3efe6] hover:bg-white/10 disabled:opacity-35 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono-num text-xs text-[#f0b949] min-w-[46px] text-center">
              {zoom}×
            </span>
            <button
              type="button"
              onClick={() => setZoomIndex((i) => Math.min(ZOOM_LEVELS.length - 1, i + 1))}
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              aria-label="Zoom in"
              className="w-8 h-8 flex items-center justify-center rounded-md text-[#f3efe6] hover:bg-white/10 disabled:opacity-35 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 h-9 rounded-lg border border-white/15 text-xs font-medium text-[#f3efe6] hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close zoom viewer"
            className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#d99b26] text-[#1a150b] text-xs font-semibold hover:bg-[#f0b949] transition-colors whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Interactive Pan/Zoom Canvas */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex-1 overflow-hidden flex items-center justify-center p-4 sm:p-8 select-none ${
          zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
        onDoubleClick={() => {
          if (zoomIndex < ZOOM_LEVELS.length - 1) setZoomIndex(zoomIndex + 1);
          else handleReset();
        }}
      >
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
          className={`relative max-w-5xl w-full max-h-[82vh] flex items-center justify-center rounded-xl overflow-hidden shadow-2xl bg-[#f5f0e6] ${
            dragging ? '' : 'transition-transform duration-180 ease-[cubic-bezier(0.16,1,0.3,1)]'
          }`}
        >
          {resolvedSvgId ? (
            <div className="w-full aspect-[4/3]">
              <SvgDiagram id={resolvedSvgId} className="w-full h-full" />
            </div>
          ) : resolvedImageUrl ? (
            <div className="relative inline-flex items-center justify-center w-full min-h-[280px] h-full bg-[#f5f0e6]">
              {imgStatus !== 'error' ? (
                <>
                  <img
                    ref={imgRef}
                    key={`${resolvedImageUrl}-${retryNonce}`}
                    src={resolvedImageUrl}
                    alt={resolvedAlt}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={() => {
                      setImgStatus('loaded');
                      setImgSlow(false);
                    }}
                    onError={() => {
                      setImgStatus('error');
                      setImgSlow(false);
                    }}
                    className={`max-w-full max-h-[82vh] object-contain mix-blend-multiply contrast-[1.03] transition-opacity duration-200 ${
                      imgStatus === 'loaded' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {imgStatus === 'loading' && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#efe8da]/92 text-[#3a3123] p-6"
                    >
                      <Loader2 className="w-7 h-7 text-[#b87b12] animate-spin" />
                      <span className="text-sm font-semibold">Image is loading...</span>
                      {imgSlow && (
                        <span className="text-xs font-medium text-[#8a5508] text-center max-w-sm">
                          Loading resources, please wait — your internet is slow
                        </span>
                      )}
                    </div>
                  )}

                  {imgStatus === 'loaded' &&
                    resolvedPins?.map((pin) => (
                      <div
                        key={pin.key}
                        style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#d99b26] border-2 border-[#1e1b17] text-[#1e1b17] font-mono-num text-sm font-bold flex items-center justify-center shadow-lg pointer-events-none"
                      >
                        {pin.key}
                      </div>
                    ))}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-[#5b5346]">
                  <span className="text-sm font-medium text-center">
                    Image could not be loaded (check your internet connection)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setImgStatus('loading');
                      setImgSlow(isBrowserSlowConnection());
                      setRetryNonce((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e1b17] text-[#f5f0e6] text-xs font-semibold hover:bg-[#332d25] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry image</span>
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <div className="px-5 py-2.5 text-center text-xs text-[#f3efe6]/60 border-t border-white/10">
        {zoom > 1 ? 'Drag to pan around the image · ' : 'Double-click or use + to zoom closer · '}
        Press Esc or Z to return to battle
      </div>
    </div>
  );
}
