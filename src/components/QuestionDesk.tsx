import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Heart,
  Loader2,
  Lock,
  Maximize2,
  PlayCircle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Sword,
  Swords,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  AnswerKey,
  BattleMove,
  BattleOutcomeEvent,
  GameMode,
  QuizQuestion,
  SnakesTurnResolution,
} from '../types/game';
import { BATTLE_SKILLS } from '../data/levelsData';
import { SvgDiagram } from './SvgDiagrams';

interface CustomZoomPayload {
  imageUrl: string;
  title: string;
  imageAlt?: string;
}

function isBrowserSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (!navigator.onLine) return true;
  const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
  return conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g';
}

function isSafeEmbedUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface QuestionDeskProps {
  gameMode?: GameMode;
  level?: number;
  unlockedBossLevel?: number;
  question: QuizQuestion;
  questionIndex: number;
  totalQuestions: number;
  packTitle: string;
  selectedMove: BattleMove;
  onSelectMove: (move: BattleMove) => void;
  streak: number;
  heroHp: number;
  heroMaxHp: number;
  phase: 'answering' | 'resolved';
  selectedKey: AnswerKey | null;
  lastOutcome: BattleOutcomeEvent | null;
  onAnswer: (key: AnswerKey) => void;
  onNext: () => void;
  onOpenZoom: () => void;
  onOpenImageZoom?: (payload: CustomZoomPayload) => void;
  onOpenExplain: () => void;
  canEndBoss?: boolean;
  snakesPendingSurpriseTile?: number | null;
  snakesResolution?: SnakesTurnResolution | null;
  snakesPlayerTile?: number;
  snakesRivalTile?: number;
  snakesTotalTiles?: number;
}

export function QuestionDesk({
  gameMode = 'boss',
  level = 1,
  unlockedBossLevel = 1,
  question,
  questionIndex,
  totalQuestions,
  packTitle,
  selectedMove,
  onSelectMove,
  streak,
  heroHp,
  heroMaxHp,
  phase,
  selectedKey,
  lastOutcome,
  onAnswer,
  onNext,
  onOpenZoom,
  onOpenImageZoom,
  onOpenExplain,
  canEndBoss = false,
  snakesPendingSurpriseTile = null,
  snakesResolution = null,
  snakesPlayerTile = 1,
  snakesRivalTile = 1,
  snakesTotalTiles = 36,
}: QuestionDeskProps) {
  const hasRemoteQuestionImg = Boolean(!question.svgDiagramId && question.imageUrl);
  const [imgStatus, setImgStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>(() =>
    hasRemoteQuestionImg ? 'loading' : 'idle'
  );
  const [imgSlow, setImgSlow] = useState(false);
  const [imgRetryNonce, setImgRetryNonce] = useState(0);

  const [solutionImgStatus, setSolutionImgStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>(
    'idle'
  );
  const [solutionImgSlow, setSolutionImgSlow] = useState(false);
  const [solutionRetryNonce, setSolutionRetryNonce] = useState(0);

  const [showVideo, setShowVideo] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const resultBannerRef = useRef<HTMLDivElement | null>(null);
  const questionImgRef = useRef<HTMLImageElement | null>(null);
  const solutionImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setShowVideo(false);
    setImgRetryNonce(0);
    setSolutionRetryNonce(0);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [question.id]);

  // Reset question image state immediately when question or URL changes so stale previous images never show
  useEffect(() => {
    if (!hasRemoteQuestionImg) {
      setImgStatus('idle');
      setImgSlow(false);
      return;
    }

    const imgEl = questionImgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setImgStatus('loaded');
      setImgSlow(false);
      return;
    }

    setImgStatus('loading');
    setImgSlow(isBrowserSlowConnection());

    const slowTimer = window.setTimeout(() => {
      setImgSlow(true);
    }, 2200);

    return () => window.clearTimeout(slowTimer);
  }, [question.id, question.imageUrl, hasRemoteQuestionImg, imgRetryNonce]);

  // Track worked-solution image loading & slow-internet status once answer is resolved
  useEffect(() => {
    if (phase !== 'resolved' || !question.explanationImageUrl) {
      setSolutionImgStatus('idle');
      setSolutionImgSlow(false);
      return;
    }

    const solEl = solutionImgRef.current;
    if (solEl && solEl.complete && solEl.naturalWidth > 0) {
      setSolutionImgStatus('loaded');
      setSolutionImgSlow(false);
      return;
    }

    setSolutionImgStatus('loading');
    setSolutionImgSlow(isBrowserSlowConnection());

    const slowTimer = window.setTimeout(() => {
      setSolutionImgSlow(true);
    }, 2200);

    return () => window.clearTimeout(slowTimer);
  }, [phase, question.id, question.explanationImageUrl, solutionRetryNonce]);

  useEffect(() => {
    if (phase === 'resolved') {
      const id = window.setTimeout(() => {
        resultBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
      return () => window.clearTimeout(id);
    }
  }, [phase, question.id]);

  const specialReady = streak >= 3;
  const hasVisual = Boolean(question.svgDiagramId || question.imageUrl);
  const isFullImageCard = !question.prompt && hasVisual;
  const isGameOnlyAnswer =
    gameMode === 'range' ||
    gameMode === 'vault' ||
    gameMode === 'defuse' ||
    gameMode === 'forge' ||
    gameMode === 'brew' ||
    gameMode === 'slice' ||
    gameMode === 'dash' ||
    gameMode === 'siege';
  const areCompactLetterOptions =
    question.options.length === 0 ||
    (question.options.length === 4 &&
      question.options.every((opt, idx) => {
        const normalized = opt.text.trim().toUpperCase().replace(/[().[\]]/g, '').trim();
        return (
          !normalized ||
          normalized === opt.key ||
          normalized === String(idx + 1) ||
          normalized === `OPTION ${opt.key}` ||
          normalized === `OPTION ${idx + 1}` ||
          normalized.length <= 1
        );
      }));

  const safeEmbedUrl =
    question.video?.embedUrl && isSafeEmbedUrl(question.video.embedUrl)
      ? question.video.embedUrl
      : undefined;

  const formatLabel = isFullImageCard
    ? 'Image card'
    : question.format === 'diagram'
      ? 'Diagram'
      : question.format === 'passage'
        ? 'Reading passage'
        : 'Concept check';

  const difficultyLabel =
    question.difficulty.charAt(0).toUpperCase() + question.difficulty.slice(1);

  const renderMoveIcon = (id: BattleMove) => {
    switch (id) {
      case 'strike':
        return <Sword className="w-3.5 h-3.5" />;
      case 'shield':
        return <Shield className="w-3.5 h-3.5" />;
      case 'heal':
        return <Heart className="w-3.5 h-3.5" />;
      case 'special':
        return <Zap className="w-3.5 h-3.5" />;
      case 'parry':
        return <Swords className="w-3.5 h-3.5" />;
      case 'cleave':
        return <Flame className="w-3.5 h-3.5" />;
      case 'aegis':
        return <ShieldCheck className="w-3.5 h-3.5" />;
      case 'finisher':
        return <Sparkles className="w-3.5 h-3.5" />;
    }
  };
  const effectiveBossLevel = Math.max(level, unlockedBossLevel);

  return (
    <aside
      aria-label="Question Desk"
      className="flex flex-col h-full w-full bg-[#f5f0e6] text-[#1e1b17] border-t lg:border-t-0 lg:border-l border-[#d5c8b0]"
    >
      {/* Top Unboxed Metadata Strip */}
      <div className="flex items-center justify-between gap-2.5 px-3.5 py-2 sm:px-5 sm:py-3.5 border-b border-[#dfd4be] bg-[#efe8da] shrink-0">
        <div className="flex items-center gap-2 text-xs text-[#5b5346] min-w-0">
          <span className="font-semibold text-[#1e1b17] truncate">{packTitle}</span>
          {question.topic && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline truncate max-w-[180px]">{question.topic}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums whitespace-nowrap">
            Q{questionIndex + 1}/{totalQuestions}
          </span>
          {!question.topic && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline whitespace-nowrap">{formatLabel}</span>
            </>
          )}
          <span aria-hidden="true" className="hidden md:inline">
            ·
          </span>
          <span className="hidden md:inline whitespace-nowrap">{difficultyLabel}</span>
        </div>

        {hasVisual && (
          <button
            type="button"
            onClick={onOpenZoom}
            className="flex items-center gap-1.5 px-2.5 py-1 sm:py-1.5 rounded-md bg-[#1e1b17] text-[#f5f0e6] text-xs font-medium hover:bg-[#332e27] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d99b26]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Zoom<span className="hidden sm:inline"> image</span></span>
          </button>
        )}
      </div>

      {/* Scrollable Reading & Diagram Area */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto scroll-smooth vellum-scroll px-3.5 py-2.5 sm:px-5 sm:py-4 space-y-2.5 sm:space-y-4"
      >
        {/* Zoomable Diagram / Full-Image Question Viewer */}
        {hasVisual && (
          <div className="relative w-full rounded-xl overflow-hidden border border-[#dfd5c1] bg-[#f5f0e6]">
            {question.svgDiagramId ? (
              <button
                type="button"
                onClick={onOpenZoom}
                aria-label="Open full-screen zoomed diagram"
                className={`group relative block w-full overflow-hidden bg-[#f5f0e6] focus-visible:outline-2 focus-visible:outline-[#d99b26] ${
                  isFullImageCard ? 'min-h-[200px] max-h-[460px]' : 'aspect-[16/10] max-h-[280px]'
                }`}
              >
                <SvgDiagram id={question.svgDiagramId} className="w-full h-full object-contain" />
                <span className="absolute right-2.5 bottom-2.5 flex items-center gap-1 px-2 py-1 rounded bg-[#1e1b17]/82 text-[#f5f0e6] text-[11px] font-medium opacity-90 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3 h-3" />
                  <span>Inspect (Z)</span>
                </span>
              </button>
            ) : imgStatus !== 'error' && question.imageUrl ? (
              <button
                type="button"
                onClick={onOpenZoom}
                aria-label="Open full-screen zoomed diagram"
                className={`group relative block w-full overflow-hidden bg-[#f5f0e6] focus-visible:outline-2 focus-visible:outline-[#d99b26] ${
                  isFullImageCard ? 'min-h-[220px] max-h-[460px]' : 'aspect-[16/10] max-h-[280px]'
                }`}
              >
                <img
                  ref={questionImgRef}
                  key={`${question.id}-${question.imageUrl}-${imgRetryNonce}`}
                  src={question.imageUrl}
                  alt={question.imageAlt || 'Question reference diagram'}
                  referrerPolicy="no-referrer"
                  onLoad={() => {
                    setImgStatus('loaded');
                    setImgSlow(false);
                  }}
                  onError={() => {
                    setImgStatus('error');
                    setImgSlow(false);
                  }}
                  className={`w-full object-contain mix-blend-multiply contrast-[1.03] transition-opacity duration-200 ${
                    isFullImageCard ? 'h-auto max-h-[460px]' : 'h-full'
                  } ${imgStatus === 'loaded' ? 'opacity-100' : 'opacity-0'}`}
                />

                {imgStatus === 'loading' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#efe8da]/92 text-[#3a3123] p-4"
                  >
                    <Loader2 className="w-6 h-6 text-[#b87b12] animate-spin" />
                    <span className="text-xs font-semibold">Image is loading...</span>
                    {imgSlow && (
                      <span className="text-[11px] font-medium text-[#8a5508] text-center max-w-[260px]">
                        Loading resources, please wait — your internet is slow
                      </span>
                    )}
                  </div>
                )}

                {imgStatus === 'loaded' && (
                  <>
                    {question.diagramPins?.map((pin) => (
                      <span
                        key={pin.key}
                        style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#d99b26] border-2 border-[#1e1b17] text-[#1e1b17] font-mono-num text-xs font-bold flex items-center justify-center shadow"
                      >
                        {pin.key}
                      </span>
                    ))}
                    <span className="absolute right-2.5 bottom-2.5 flex items-center gap-1 px-2 py-1 rounded bg-[#1e1b17]/82 text-[#f5f0e6] text-[11px] font-medium opacity-90 group-hover:opacity-100 transition-opacity">
                      <Maximize2 className="w-3 h-3" />
                      <span>Inspect (Z)</span>
                    </span>
                  </>
                )}
              </button>
            ) : (
              <div className="w-full min-h-[200px] flex flex-col items-center justify-center gap-2.5 text-[#5b5346] p-4 bg-[#efe8da]/75">
                <BookOpen className="w-7 h-7 opacity-60" />
                <span className="text-xs font-medium text-center">
                  Question image could not be loaded (check your internet connection)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setImgStatus('loading');
                    setImgSlow(isBrowserSlowConnection());
                    setImgRetryNonce((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1b17] text-[#f5f0e6] text-xs font-semibold hover:bg-[#332d25] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry image</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Long-Sentence Reading Passage */}
        {question.passage && (
          <div className="rounded-lg bg-[#ece4d4]/75 border border-[#ddd1b9] px-4 py-3.5 max-w-[68ch]">
            <p className="text-[14px] sm:text-[15px] leading-[1.68] text-[#2a251f] whitespace-pre-line">
              {question.passage}
            </p>
          </div>
        )}

        {/* Surprise Gate Notice for Serpent Ascent */}
        {gameMode === 'snakes' && snakesPendingSurpriseTile !== null && phase === 'answering' && (
          <div className="rounded-lg border border-[#d99b26]/65 bg-[#f7ebd2] px-4 py-2.5 text-xs text-[#4a3208] flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#b87b12] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Surprise Fate on Tile {snakesPendingSurpriseTile}:</span>{' '}
              Answer correctly to conjure a Golden Ladder upward, or miss and slide down a Shadow Snake!
            </div>
          </div>
        )}

        {/* Question Prompt (omitted on full-image question cards where prompt is baked into the image) */}
        {question.prompt && (
          <h2 className="text-[15px] sm:text-[17.5px] font-semibold leading-[1.42] sm:leading-[1.48] text-[#1b1814] max-w-[66ch] whitespace-pre-line">
            {question.prompt}
          </h2>
        )}

        {/* Answer Options:
            - In Relic Range & Relic Vault: hide completely when options are empty/A–D placeholders,
              and render as NON-clickable read-only reference rows when options contain text.
            - In Boss Battle: interactive buttons choose your answer and trigger your combat move. */}
        {isGameOnlyAnswer && areCompactLetterOptions ? null : (
          <div
            className={`pt-1 ${
              areCompactLetterOptions
                ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
                : 'grid grid-cols-1 gap-2.5'
            }`}
          >
            {question.options.map((opt, idx) => {
              const isSelected = selectedKey === opt.key;
              const isCorrectOpt = opt.key === question.correctKey;

              let cardClasses = isGameOnlyAnswer
                ? 'bg-[#efe8da]/75 border-[#dbd0ba] text-[#1e1b17]'
                : 'bg-[#fcf9f3] border-[#d3c6ae] text-[#1e1b17] hover:bg-[#fffdf9] hover:border-[#b98c35]';

              if (phase === 'resolved') {
                if (isCorrectOpt) {
                  cardClasses = 'bg-[#e3f2eb] border-[#2e8b63] text-[#144732]';
                } else if (isSelected && !isCorrectOpt) {
                  cardClasses = 'bg-[#fae7e6] border-[#c8413d] text-[#6d1f1d]';
                } else {
                  cardClasses = 'bg-[#efe9dc] border-[#ddd2bd] text-[#706758] opacity-75';
                }
              }

              if (isGameOnlyAnswer) {
                return (
                  <div
                    key={opt.key}
                    className={`flex items-start gap-3 w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border text-left select-text ${cardClasses}`}
                  >
                    <span
                      className={`flex items-center justify-center w-6 h-6 rounded-md font-mono-num text-xs font-bold shrink-0 mt-0.5 border ${
                        phase === 'resolved' && isCorrectOpt
                          ? 'bg-[#2e8b63] border-[#2e8b63] text-white'
                          : phase === 'resolved' && isSelected && !isCorrectOpt
                            ? 'bg-[#c8413d] border-[#c8413d] text-white'
                            : 'bg-[#e6dcc8] border-[#cbbea4] text-[#2b261f]'
                      }`}
                    >
                      {opt.key}
                    </span>

                    <span className="flex-1 text-[14px] sm:text-[14.5px] leading-[1.45] font-medium">
                      {opt.text}
                    </span>

                    {phase === 'resolved' && (
                      <span className="shrink-0 mt-0.5">
                        {isCorrectOpt ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2e8b63]" />
                        ) : isSelected ? (
                          <XCircle className="w-4 h-4 text-[#c8413d]" />
                        ) : null}
                      </span>
                    )}
                  </div>
                );
              }

              if (areCompactLetterOptions) {
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={phase === 'resolved'}
                    onClick={() => onAnswer(opt.key)}
                    className={`group flex items-center justify-center gap-2 w-full min-h-[52px] px-3 py-2.5 rounded-lg border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#d99b26] ${
                      phase === 'answering' ? 'active:scale-[0.985]' : ''
                    } ${cardClasses}`}
                  >
                    <span
                      className={`flex items-center justify-center w-7 h-7 rounded-md font-mono-num text-sm font-bold shrink-0 border ${
                        phase === 'resolved' && isCorrectOpt
                          ? 'bg-[#2e8b63] border-[#2e8b63] text-white'
                          : phase === 'resolved' && isSelected && !isCorrectOpt
                            ? 'bg-[#c8413d] border-[#c8413d] text-white'
                            : 'bg-[#ede4d3] border-[#cfbfa3] text-[#2b261f] group-hover:bg-[#d99b26] group-hover:border-[#d99b26] group-hover:text-[#18130a]'
                      }`}
                    >
                      {opt.key}
                    </span>
                    {phase === 'resolved' ? (
                      isCorrectOpt ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2e8b63]" />
                      ) : isSelected ? (
                        <XCircle className="w-4 h-4 text-[#c8413d]" />
                      ) : null
                    ) : (
                      <span className="text-[11px] font-mono-num text-[#7a7162] opacity-70">
                        {idx + 1}
                      </span>
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={phase === 'resolved'}
                  onClick={() => onAnswer(opt.key)}
                  className={`group flex items-start gap-2.5 sm:gap-3 w-full min-h-[44px] sm:min-h-[50px] px-3 py-2 sm:px-3.5 sm:py-3 rounded-lg border text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#d99b26] ${
                    phase === 'answering' ? 'active:scale-[0.992]' : ''
                  } ${cardClasses}`}
                >
                  <span
                    className={`flex items-center justify-center w-6 h-6 rounded-md font-mono-num text-xs font-bold shrink-0 mt-0.5 border ${
                      phase === 'resolved' && isCorrectOpt
                        ? 'bg-[#2e8b63] border-[#2e8b63] text-white'
                        : phase === 'resolved' && isSelected && !isCorrectOpt
                          ? 'bg-[#c8413d] border-[#c8413d] text-white'
                          : 'bg-[#ede4d3] border-[#cfbfa3] text-[#2b261f] group-hover:bg-[#d99b26] group-hover:border-[#d99b26] group-hover:text-[#18130a]'
                    }`}
                  >
                    {opt.key}
                  </span>

                  <span className="flex-1 text-[14px] sm:text-[14.5px] leading-[1.45] font-medium">
                    {opt.text}
                  </span>

                  <span className="shrink-0 mt-0.5 text-[11px] font-mono-num text-[#7a7162]">
                    {phase === 'resolved' ? (
                      isCorrectOpt ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2e8b63]" />
                      ) : isSelected ? (
                        <XCircle className="w-4 h-4 text-[#c8413d]" />
                      ) : null
                    ) : (
                      <span className="opacity-70">{idx + 1}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Post-Turn Result & Deep Explanation Strip */}
        {phase === 'resolved' && lastOutcome && (
          <div
            ref={resultBannerRef}
            className={`rounded-xl border p-4 space-y-2.5 animate-modal-rise ${
              lastOutcome.isCorrect
                ? 'bg-[#e7f3ed] border-[#2e8b63]/55 text-[#174632]'
                : 'bg-[#faeae9] border-[#c8413d]/55 text-[#641e1c]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {lastOutcome.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2e8b63] shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#c8413d] shrink-0" />
                )}
                <span className="leading-snug">
                  {gameMode === 'range'
                    ? lastOutcome.isCorrect
                      ? `Direct hit on ${lastOutcome.selectedKey}!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× combo)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                      : `Missed — ${lastOutcome.selectedKey} wasn't right (−1 life).`
                    : gameMode === 'vault'
                      ? lastOutcome.isCorrect
                        ? `Lock cracked with key ${lastOutcome.selectedKey}!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× streak)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                        : `Alarm tripped — key ${lastOutcome.selectedKey} jammed (−1 strike).`
                      : gameMode === 'defuse'
                        ? lastOutcome.isCorrect
                          ? `Wire ${lastOutcome.selectedKey} neutralized cleanly!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× streak)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                          : `Short circuit on wire ${lastOutcome.selectedKey} (−1 integrity).`
                        : gameMode === 'forge'
                          ? lastOutcome.isCorrect
                            ? `Rune ${lastOutcome.selectedKey} tempered into the blade!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× streak)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                            : `Slag crack on rune ${lastOutcome.selectedKey} (−1 integrity).`
                          : gameMode === 'brew'
                            ? lastOutcome.isCorrect
                              ? `Elixir ${lastOutcome.selectedKey} distilled cleanly!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× streak)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                              : `Toxic boilover from vial ${lastOutcome.selectedKey} (−1 stability).`
                            : gameMode === 'slice'
                              ? lastOutcome.isCorrect
                                ? `Fruit ${lastOutcome.selectedKey} sliced cleanly!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× combo)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                                : `Wrong cut on fruit ${lastOutcome.selectedKey} (−1 blade).`
                              : gameMode === 'dash'
                                ? lastOutcome.isCorrect
                                  ? `Cleared Gate ${lastOutcome.selectedKey} at full speed!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× turbo)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                                  : `Barricade hit on track ${lastOutcome.selectedKey} (−1 hull).`
                                : gameMode === 'siege'
                                  ? lastOutcome.isCorrect
                                    ? `Turret ${lastOutcome.selectedKey} obliterated the wave!${lastOutcome.streak >= 2 ? ` (${lastOutcome.streak}× volley)` : ''}${lastOutcome.speedBonus ? ' · speed bonus' : ''}`
                                    : `Turret ${lastOutcome.selectedKey} missed — gate damaged (−1 wall).`
                                  : gameMode === 'snakes' && snakesResolution
                            ? (() => {
                                const playerText = snakesResolution.wasSurpriseCheck
                                  ? snakesResolution.surpriseOutcome === 'ladder'
                                    ? `Surprise Gate raised a Golden Ladder! Climbed to Tile ${snakesResolution.playerFinal}`
                                    : `Surprise Gate spawned a Shadow Snake! Slid down to Tile ${snakesResolution.playerFinal}`
                                  : !snakesResolution.isCorrect
                                    ? 'Wrong — your roll was lost'
                                    : snakesResolution.playerLink
                                      ? snakesResolution.playerLink.kind === 'ladder'
                                        ? `Rolled ${snakesResolution.playerRoll} and climbed Ladder ${snakesResolution.playerLink.from}→${snakesResolution.playerFinal}`
                                        : `Rolled ${snakesResolution.playerRoll} but slid down Snake ${snakesResolution.playerLink.from}→${snakesResolution.playerFinal}`
                                      : snakesResolution.landedOnSurpriseTile
                                        ? `Rolled ${snakesResolution.playerRoll} onto Surprise Gate ${snakesResolution.landedOnSurpriseTile}`
                                        : snakesResolution.triggeredSpecial === 'boost'
                                          ? `Rolled ${snakesResolution.playerRoll} & hit Speed Boost (+3) to Tile ${snakesResolution.playerFinal}`
                                          : snakesResolution.triggeredSpecial === 'freeze'
                                            ? `Rolled ${snakesResolution.playerRoll} & triggered Frost Trap (Computer frozen!)`
                                            : `Rolled ${snakesResolution.playerRoll} to Tile ${snakesResolution.playerFinal}`;

                                if (snakesResolution.rivalSkippedByFreeze) {
                                  return `${playerText} · Computer frozen & skipped its turn.`;
                                }
                                if (!snakesResolution.rivalTookTurn) {
                                  return `${playerText}. Answer next to resolve the Gate!`;
                                }
                                const rivalText = snakesResolution.rivalLink
                                  ? snakesResolution.rivalLink.kind === 'ladder'
                                    ? `Computer rolled ${snakesResolution.rivalRoll} & climbed to ${snakesResolution.rivalFinal}.`
                                    : `Computer rolled ${snakesResolution.rivalRoll} & slid to ${snakesResolution.rivalFinal}.`
                                  : `Computer rolled ${snakesResolution.rivalRoll} to Tile ${snakesResolution.rivalFinal}.`;
                                return `${playerText} · ${rivalText}`;
                              })()
                            : (() => {
                        const playerPart = lastOutcome.isCorrect
                          ? lastOutcome.action === 'strike' ||
                            lastOutcome.action === 'special' ||
                            lastOutcome.action === 'finisher'
                            ? `You dealt ${lastOutcome.playerDamageDealt} dmg${
                                (lastOutcome.playerDamageBlockedByBoss ?? 0) > 0
                                  ? ` (${lastOutcome.playerDamageBlockedByBoss} guarded)`
                                  : ''
                              }${lastOutcome.speedBonus ? ' · speed' : ''}`
                            : lastOutcome.action === 'cleave'
                              ? `Cleave dealt ${lastOutcome.playerDamageDealt} dmg & drained +${lastOutcome.healedAmount} HP`
                              : lastOutcome.action === 'parry'
                                ? `Parry raised +${lastOutcome.shieldGained} guard${
                                    (lastOutcome.parryReflected ?? 0) > 0
                                      ? ` & reflected ${lastOutcome.parryReflected} dmg`
                                      : ''
                                  }`
                                : lastOutcome.action === 'shield' || lastOutcome.action === 'aegis'
                                  ? `You gained +${lastOutcome.shieldGained} shield`
                                  : lastOutcome.healedAmount > 0
                                    ? `You healed +${lastOutcome.healedAmount} HP`
                                    : `You gained +${lastOutcome.shieldGained} shield`
                          : 'Wrong — your turn was lost';

                        if (!lastOutcome.bossAction) return `${playerPart}.`;

                        const bossPart =
                          lastOutcome.bossAction === 'defend'
                            ? `Boss raised +${lastOutcome.bossShieldGained ?? 0} guard.`
                            : lastOutcome.bossDamageDealt === 0
                              ? `Shield absorbed all ${lastOutcome.blockedAmount} boss dmg.`
                              : `Boss countered for ${lastOutcome.bossDamageDealt} dmg${
                                  lastOutcome.blockedAmount > 0
                                    ? ` (${lastOutcome.blockedAmount} blocked)`
                                    : ''
                                }.`;
                        return `${playerPart} · ${bossPart}`;
                      })()}
                </span>
              </div>
            </div>

            {question.explanation && (
              <p className="text-[13.5px] leading-[1.58] text-[#2c261f] whitespace-pre-line">
                {question.explanation}
              </p>
            )}

            {/* Zoomable Worked Solution Image */}
            {question.explanationImageUrl && (
              <div className="rounded-lg overflow-hidden border border-[#1e1b17]/15 bg-[#f5f0e6]">
                {solutionImgStatus !== 'error' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenImageZoom && question.explanationImageUrl) {
                        onOpenImageZoom({
                          imageUrl: question.explanationImageUrl,
                          title: `Worked solution · ${question.topic || packTitle}`,
                          imageAlt: 'Worked solution diagram',
                        });
                      } else {
                        onOpenZoom();
                      }
                    }}
                    className={`group relative block w-full bg-[#f5f0e6] focus-visible:outline-2 focus-visible:outline-[#d99b26] ${
                      solutionImgStatus === 'loading' ? 'min-h-[120px]' : ''
                    }`}
                    aria-label="Zoom worked solution image"
                  >
                    <img
                      ref={solutionImgRef}
                      key={`${question.id}-sol-${question.explanationImageUrl}-${solutionRetryNonce}`}
                      src={question.explanationImageUrl}
                      alt="Worked solution"
                      referrerPolicy="no-referrer"
                      onLoad={() => {
                        setSolutionImgStatus('loaded');
                        setSolutionImgSlow(false);
                      }}
                      onError={() => {
                        setSolutionImgStatus('error');
                        setSolutionImgSlow(false);
                      }}
                      className={`w-full h-auto max-h-[240px] object-contain mix-blend-multiply contrast-[1.03] transition-opacity duration-200 ${
                        solutionImgStatus === 'loaded' ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    {solutionImgStatus === 'loading' && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#efe8da]/92 text-[#3a3123] p-3"
                      >
                        <Loader2 className="w-5 h-5 text-[#b87b12] animate-spin" />
                        <span className="text-xs font-semibold">Solution image is loading...</span>
                        {solutionImgSlow && (
                          <span className="text-[11px] font-medium text-[#8a5508] text-center">
                            Loading resources, please wait — your internet is slow
                          </span>
                        )}
                      </div>
                    )}
                    {solutionImgStatus === 'loaded' && (
                      <span className="absolute right-2 bottom-2 flex items-center gap-1 px-2 py-1 rounded bg-[#1e1b17]/82 text-[#f5f0e6] text-[10.5px] font-medium opacity-90 group-hover:opacity-100 transition-opacity">
                        <Maximize2 className="w-3 h-3" />
                        <span>Zoom solution</span>
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-[#5b5346]">
                    <span>Solution image could not be loaded.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSolutionImgStatus('loading');
                        setSolutionImgSlow(isBrowserSlowConnection());
                        setSolutionRetryNonce((n) => n + 1);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1e1b17] text-[#f5f0e6] text-[11px] font-semibold hover:bg-[#332d25] transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Inline Video Solution Embed */}
            {showVideo && safeEmbedUrl && (
              <div className="rounded-lg overflow-hidden border border-[#1e1b17]/20 bg-[#0e1218] aspect-video w-full">
                <iframe
                  src={safeEmbedUrl}
                  title={question.video?.title || 'Video solution'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="w-full h-full border-0"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenExplain}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1e1b17]/20 bg-white/80 text-xs font-semibold text-[#1e1b17] hover:bg-white transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#c48715]" />
                <span>Deep explanation</span>
              </button>

              {safeEmbedUrl && (
                <button
                  type="button"
                  onClick={() => setShowVideo((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1e1b17]/20 bg-white/80 text-xs font-semibold text-[#1e1b17] hover:bg-white transition-colors whitespace-nowrap"
                >
                  <PlayCircle className="w-3.5 h-3.5 text-[#c8413d]" />
                  <span>{showVideo ? 'Hide video' : 'Watch solution'}</span>
                  {question.video?.duration && (
                    <span className="font-mono-num text-[11px] text-[#5b5346]">
                      {question.video.duration}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onNext}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e1b17] text-[#f5f0e6] text-xs font-semibold hover:bg-[#332d25] transition-colors whitespace-nowrap ml-auto"
              >
                <span>{canEndBoss ? 'View result' : 'Next turn'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Tactical Move Bar (Boss Battle) or Compact Status Strip (Other Modes) */}
      {isGameOnlyAnswer || gameMode === 'snakes' ? (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2 sm:px-5 sm:py-3 border-t border-[#dfd4be] bg-[#efe8da] shrink-0 text-[11.5px] sm:text-xs text-[#5b5346]">
          <span className="truncate">
            {gameMode === 'snakes'
              ? snakesPendingSurpriseTile !== null && phase === 'answering'
                ? `Surprise Gate on Tile ${snakesPendingSurpriseTile} — choose A–D to summon Ladder or Snake`
                : `Lv ${level} · You: Tile ${snakesPlayerTile}/${snakesTotalTiles} · CPU: Tile ${snakesRivalTile}/${snakesTotalTiles}`
              : gameMode === 'vault'
                ? `Lv ${level} · Read here, then pull a brass key A–D in Relic Vault`
                : gameMode === 'defuse'
                  ? `Lv ${level} · Read here, then cut wire A–D in Relic Defuse`
                  : gameMode === 'forge'
                    ? `Lv ${level} · Read here, then strike rune A–D in Relic Forge`
                    : gameMode === 'brew'
                      ? `Lv ${level} · Read here, then pour vial A–D in Relic Brew`
                      : gameMode === 'slice'
                        ? `Lv ${level} · Read here, then slice fruit A–D in Fruit Cutter`
                        : gameMode === 'dash'
                          ? `Lv ${level} · Read here, then steer to gate A–D in Relic Dash`
                          : gameMode === 'siege'
                            ? `Lv ${level} · Read here, then fire turret A–D in Citadel Siege`
                            : `Lv ${level} · Read here, then shoot a pillar A–D in Relic Range`}
          </span>
          <span className="font-mono-num font-semibold text-[#1e1b17] whitespace-nowrap shrink-0">
            Streak {streak}
          </span>
        </div>
      ) : (
        <div className="px-3 sm:px-5 py-2 sm:py-3 border-t border-[#dfd4be] bg-[#efe8da] shrink-0">
          <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] text-[#5b5346] mb-1.5 sm:mb-2">
            <span className="font-medium truncate">
              <span className="hidden sm:inline">Lv {level} · Choose combat skill before answering</span>
              <span className="sm:hidden">Lv {level} · Combat skill</span>
            </span>
            <span className="font-mono-num shrink-0">
              Streak {streak} {heroHp < heroMaxHp * 0.45 ? '· Low HP' : ''}
            </span>
          </div>

          <div className="flex items-stretch gap-1.5 overflow-x-auto pb-0.5 sm:overflow-visible sm:pb-0 sm:grid sm:grid-cols-4 sm:gap-2">
            {BATTLE_SKILLS.map((move) => {
              const skillLockedByLevel = move.unlockLevel > effectiveBossLevel;
              const needsCharge = Boolean(move.requiresFullCharge && !specialReady);
              const isLocked = skillLockedByLevel || needsCharge;
              const isSelected = selectedMove === move.id;
              return (
                <button
                  key={move.id}
                  type="button"
                  title={move.description}
                  disabled={phase === 'resolved' || isLocked}
                  onClick={() => onSelectMove(move.id)}
                  className={`shrink-0 min-w-[78px] sm:min-w-0 flex flex-col items-center justify-center py-1 px-2 sm:py-1.5 sm:px-1 rounded-lg border text-center transition-all duration-150 min-h-[40px] sm:min-h-[48px] focus-visible:outline-2 focus-visible:outline-[#d99b26] ${
                    isSelected
                      ? move.id === 'special' || move.id === 'finisher'
                        ? 'bg-[#d99b26] border-[#9e6e10] text-[#1a1409] shadow-sm'
                        : move.id === 'shield' || move.id === 'aegis' || move.id === 'parry'
                          ? 'bg-[#3575b8] border-[#255589] text-white shadow-sm'
                          : move.id === 'heal' || move.id === 'cleave'
                            ? 'bg-[#2e8b63] border-[#1f6346] text-white shadow-sm'
                            : 'bg-[#1e1b17] border-[#1e1b17] text-[#f5f0e6] shadow-sm'
                      : 'bg-[#faf6ee] border-[#d3c6ae] text-[#2e2922] hover:border-[#b08d47]'
                  } ${isLocked ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap">
                    {skillLockedByLevel ? <Lock className="w-3 h-3" /> : renderMoveIcon(move.id)}
                    <span>{move.label}</span>
                  </div>
                  <span
                    className={`text-[9px] sm:text-[9.5px] font-mono-num mt-0.5 truncate max-w-full ${
                      isSelected ? 'opacity-90' : 'text-[#6a6152]'
                    }`}
                  >
                    {skillLockedByLevel
                      ? `Lv${move.unlockLevel}`
                      : move.requiresFullCharge
                        ? specialReady
                          ? `Ready · ${move.hotkey}`
                          : `${Math.min(3, streak)}/3`
                        : `${move.hint} · ${move.hotkey}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
