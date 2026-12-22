import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface SplitPaneProps {
  first: ReactNode;
  second: ReactNode;
  /** Minimum pixel width for the game panel in desktop horizontal split */
  minFirstWidth?: number;
  /** Minimum pixel width for the question panel in desktop horizontal split */
  minSecondWidth?: number;
  /** Minimum pixel height for the game panel in mobile vertical split */
  minFirstHeight?: number;
  /** Minimum pixel height for the question panel in mobile vertical split */
  minSecondHeight?: number;
}

const STORAGE_DESKTOP_KEY = 'loreblade_split_desktop_v1';
const STORAGE_MOBILE_KEY = 'loreblade_split_mobile_v2';
const DEFAULT_DESKTOP_PCT = 57;
const DEFAULT_MOBILE_PCT = 40;

function loadPct(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = Number(window.localStorage.getItem(key));
    return Number.isFinite(val) && val >= 20 && val <= 80 ? val : fallback;
  } catch {
    return fallback;
  }
}

export function SplitPane({
  first,
  second,
  minFirstWidth = 440,
  minSecondWidth = 360,
  minFirstHeight = 195,
  minSecondHeight = 210,
}: SplitPaneProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [desktopPct, setDesktopPct] = useState<number>(() =>
    loadPct(STORAGE_DESKTOP_KEY, DEFAULT_DESKTOP_PCT)
  );
  const [mobilePct, setMobilePct] = useState<number>(() =>
    loadPct(STORAGE_MOBILE_KEY, DEFAULT_MOBILE_PCT)
  );
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const clampPct = (rawPct: number, totalPx: number, minFirst: number, minSecond: number) => {
    if (totalPx <= minFirst + minSecond) {
      // Viewport is ultra-short: preserve a balanced split so neither pane collapses.
      return Math.min(60, Math.max(36, (minFirst / Math.max(1, totalPx)) * 100));
    }
    const minPct = (minFirst / totalPx) * 100;
    const maxPct = ((totalPx - minSecond) / totalPx) * 100;
    return Math.min(maxPct, Math.max(minPct, rawPct));
  };

  const persistPct = (desktop: boolean, pct: number) => {
    try {
      window.localStorage.setItem(
        desktop ? STORAGE_DESKTOP_KEY : STORAGE_MOBILE_KEY,
        pct.toFixed(1)
      );
    } catch {
      // Ignore storage errors safely.
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    if (isDesktop) {
      const pct = clampPct(
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
        rect.width,
        minFirstWidth,
        minSecondWidth
      );
      setDesktopPct(pct);
    } else {
      const pct = clampPct(
        ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100,
        rect.height,
        minFirstHeight,
        minSecondHeight
      );
      setMobilePct(pct);
    }
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    persistPct(isDesktop, isDesktop ? desktopPct : mobilePct);
  };

  const handleReset = () => {
    if (isDesktop) {
      setDesktopPct(DEFAULT_DESKTOP_PCT);
      persistPct(true, DEFAULT_DESKTOP_PCT);
    } else {
      setMobilePct(DEFAULT_MOBILE_PCT);
      persistPct(false, DEFAULT_MOBILE_PCT);
    }
  };

  const nudgeMobilePct = (delta: number) => {
    const totalH = rootRef.current?.getBoundingClientRect().height ?? 660;
    const next = clampPct(mobilePct + delta, totalH, minFirstHeight, minSecondHeight);
    setMobilePct(next);
    persistPct(false, next);
  };

  const activeFirstStyle = isDesktop
    ? {
        width: `${desktopPct.toFixed(2)}%`,
        minWidth: `${minFirstWidth}px`,
        maxWidth: `calc(100% - ${minSecondWidth}px)`,
      }
    : {
        height: `${mobilePct.toFixed(2)}%`,
        minHeight: `${minFirstHeight}px`,
        maxHeight: `calc(100% - ${minSecondHeight}px)`,
      };

  return (
    <main
      ref={rootRef}
      className={`w-full h-[100dvh] min-h-[360px] flex overflow-hidden bg-[#0e1116] ${
        isDesktop ? 'flex-row' : 'flex-col'
      } ${dragging ? 'select-none' : ''}`}
    >
      {/* Game Viewport */}
      <div style={activeFirstStyle} className="relative shrink-0 overflow-hidden">
        {first}
      </div>

      {/* Adjustable Divider Handle */}
      <div
        role="separator"
        aria-orientation={isDesktop ? 'vertical' : 'horizontal'}
        aria-label="Resize game and question panels"
        title="Drag to resize · Double-click to reset"
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleReset}
        onKeyDown={(e) => {
          const step = 3;
          if (isDesktop && e.key === 'ArrowLeft') {
            e.preventDefault();
            setDesktopPct((p) => Math.max(32, p - step));
          } else if (isDesktop && e.key === 'ArrowRight') {
            e.preventDefault();
            setDesktopPct((p) => Math.min(72, p + step));
          } else if (!isDesktop && e.key === 'ArrowUp') {
            e.preventDefault();
            nudgeMobilePct(-step);
          } else if (!isDesktop && e.key === 'ArrowDown') {
            e.preventDefault();
            nudgeMobilePct(step);
          }
        }}
        className={`group relative z-40 shrink-0 flex items-center justify-center touch-none transition-colors focus-visible:outline-2 focus-visible:outline-[#f0b949] ${
          isDesktop
            ? 'w-[10px] h-full cursor-col-resize bg-[#18140f] border-x border-[#3b3224]'
            : 'h-[20px] w-full cursor-row-resize bg-[#18140f] border-y border-[#3b3224] px-3 justify-between'
        } ${dragging ? 'bg-[#3c2f14]' : 'hover:bg-[#2a2216]'}`}
      >
        {!isDesktop && (
          <button
            type="button"
            onClick={() => nudgeMobilePct(-8)}
            aria-label="Give more room to question panel"
            className="flex items-center justify-center min-w-[44px] h-full text-[#cbb68a]/80 hover:text-[#f0b949] transition-colors"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        )}

        <span
          aria-hidden="true"
          className={`rounded-full transition-colors ${
            isDesktop ? 'w-[3px] h-10' : 'h-[3px] w-12'
          } ${dragging ? 'bg-[#f0b949]' : 'bg-[#a38b5a]/75 group-hover:bg-[#f0b949]'}`}
        />

        {!isDesktop && (
          <button
            type="button"
            onClick={() => nudgeMobilePct(8)}
            aria-label="Give more room to game stage"
            className="flex items-center justify-center min-w-[44px] h-full text-[#cbb68a]/80 hover:text-[#f0b949] transition-colors"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Question Desk Viewport */}
      <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
        {dragging && <div className="absolute inset-0 z-50 bg-transparent" />}
        {second}
      </div>
    </main>
  );
}
