import { useEffect, useRef, useState } from 'react';
import {
  computeAssetProgress,
  getPreloadStageLabel,
  markFirstVisitAssetsReady,
} from '../lib/assetPreloader';

interface AssetPreloaderProps {
  imageUrls: string[];
  dataUrls: string[];
  onComplete: () => void;
}

const MAX_WAIT_MS = 10000;
const SKIP_BUTTON_DELAY_MS = 4000;
const MIN_DISPLAY_MS = 700;
const READY_HOLD_MS = 280;
const FADE_OUT_MS = 320;

export function AssetPreloader({
  imageUrls,
  dataUrls,
  onComplete,
}: AssetPreloaderProps) {
  const totalCount = imageUrls.length + dataUrls.length;
  const [completedCount, setCompletedCount] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let cancelled = false;
    let done = 0;
    const startedAt = Date.now();
    const fadeTimers: number[] = [];

    const finish = () => {
      if (finishedRef.current || cancelled) return;
      finishedRef.current = true;
      markFirstVisitAssetsReady(
        typeof window !== 'undefined' ? window.localStorage : null
      );
      const elapsed = Date.now() - startedAt;
      const waitBeforeFade = Math.max(READY_HOLD_MS, MIN_DISPLAY_MS - elapsed);

      const t1 = window.setTimeout(() => {
        if (cancelled) return;
        setFadingOut(true);
        const t2 = window.setTimeout(() => {
          if (!cancelled) onCompleteRef.current();
        }, FADE_OUT_MS);
        fadeTimers.push(t2);
      }, waitBeforeFade);
      fadeTimers.push(t1);
    };

    const bump = () => {
      if (cancelled || finishedRef.current) return;
      done += 1;
      setCompletedCount(done);
      if (done >= totalCount) {
        finish();
      }
    };

    const skipTimer = window.setTimeout(() => {
      if (!cancelled && !finishedRef.current) {
        setShowSkip(true);
      }
    }, SKIP_BUTTON_DELAY_MS);

    const maxWaitTimer = window.setTimeout(() => {
      finish();
    }, MAX_WAIT_MS);

    if (totalCount === 0) {
      finish();
    } else {
      imageUrls.forEach((url) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = bump;
        img.onerror = bump;
        img.src = url;
      });

      dataUrls.forEach((url) => {
        fetch(url, { cache: 'force-cache' })
          .catch(() => undefined)
          .finally(bump);
      });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(skipTimer);
      window.clearTimeout(maxWaitTimer);
      fadeTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [imageUrls, dataUrls, totalCount]);

  const percent = computeAssetProgress(completedCount, totalCount);
  const stageLabel = getPreloadStageLabel(
    completedCount,
    totalCount,
    imageUrls.length
  );

  const handleSkip = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    markFirstVisitAssetsReady(
      typeof window !== 'undefined' ? window.localStorage : null
    );
    setFadingOut(true);
    window.setTimeout(() => onCompleteRef.current(), FADE_OUT_MS);
  };

  return (
    <div
      id="asset-preloader"
      role="status"
      aria-live="polite"
      aria-label="Preparing Game Cafe"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0b0f16] text-[#f3efe6] px-6 transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d99b26]/10 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center">
        {/* Game Cafe Crest Emblem */}
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-[#f0b949]/35 bg-[#141a24] shadow-[0_12px_40px_rgba(217,155,38,0.18)]">
          <svg
            viewBox="0 0 56 70"
            className="h-12 w-12"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="preload-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffe194" />
                <stop offset="52%" stopColor="#d99b26" />
                <stop offset="100%" stopColor="#9f6c10" />
              </linearGradient>
            </defs>
            <path
              d="M 28 2 L 54 14 L 50 48 L 28 68 L 6 48 L 2 14 Z"
              fill="#171d28"
              stroke="url(#preload-gold)"
              strokeWidth="2.5"
            />
            <path
              d="M 28 10 L 32 38 L 28 54 L 24 38 Z"
              fill="url(#preload-gold)"
            />
            <line
              x1="17"
              y1="36"
              x2="39"
              y2="36"
              stroke="#f5e6be"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="28" cy="14" r="2.2" fill="#fff7dc" />
          </svg>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#f7f1e3]">
          Preparing Game Cafe
        </h1>

        <p className="mt-2.5 text-sm leading-relaxed text-[#e8e1d2]/72 max-w-sm">
          Downloading artwork and chapter resources for smoother play. This setup runs only on your first visit.
        </p>

        {/* Progress Bar */}
        <div className="mt-8 w-full space-y-2.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[#e8e1d2]/85">{stageLabel}</span>
            <span className="font-mono-num text-[#f0b949]">{percent}%</span>
          </div>

          <div
            className="h-2 w-full overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b87b12] via-[#d99b26] to-[#ffe194] transition-[width] duration-150 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#e8e1d2]/52 font-mono-num">
            <span>First-time setup</span>
            <span>
              {completedCount} / {totalCount} assets ready
            </span>
          </div>
        </div>

        {showSkip && (
          <button
            type="button"
            onClick={handleSkip}
            className="mt-7 rounded-lg border border-white/15 bg-[#141a24] px-4 py-2 text-xs font-medium text-[#f3efe6]/85 hover:border-[#f0b949]/60 hover:text-[#ffe59e] transition-colors"
          >
            Continue now
          </button>
        )}
      </div>
    </div>
  );
}
