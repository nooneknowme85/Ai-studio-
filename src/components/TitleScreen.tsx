import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  ChevronRight,
  FileJson,
  Flame,
  Loader2,
  Lock,
  Menu,
  Play,
  RefreshCw,
  Sparkles,
  Star,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BossConfig, CatalogEntry, GameMode, PlayerProgress, QuizFolder, QuizPack } from '../types/game';
import { extractPackHierarchy } from '../lib/catalog';
import { CatalogPickerModal } from './CatalogPickerModal';
import { GAME_ART } from '../data/gameData';
import {
  BATTLE_SKILLS,
  HEROES,
  INITIAL_VISIBLE_LEVELS,
  MILESTONE_LEVEL_INTERVAL,
  getBossForLevel,
  getDailyFeaturedTrial,
  getDifficultyTierLabel,
  getLevelConfig,
  getTodayDateKey,
} from '../data/levelsData';
import { CustomSelect, CustomSelectOption } from './CustomSelect';
import { GameModeLogo } from './GameModeLogo';

const GAME_MODES: Array<{
  id: GameMode;
  title: string;
  tagline: string;
}> = [
  { id: 'boss', title: 'Boss Duel', tagline: 'Turn Combat' },
  { id: 'range', title: 'Relic Range', tagline: 'Arcane Sling' },
  { id: 'vault', title: 'Relic Vault', tagline: '6 Tumblers' },
  { id: 'defuse', title: 'Relic Defuse', tagline: 'Cut Wires' },
  { id: 'forge', title: 'Relic Forge', tagline: 'Strike Runes' },
  { id: 'snakes', title: 'Serpent Ascent', tagline: 'Snakes & Ladders' },
  { id: 'brew', title: 'Relic Brew', tagline: 'Pour Elixirs' },
  { id: 'slice', title: 'Fruit Cutter', tagline: 'Slice Fruits' },
  { id: 'dash', title: 'Relic Dash', tagline: '4-Lane Rails' },
  { id: 'siege', title: 'Citadel Siege', tagline: 'Tower Defense' },
];

interface TitleScreenProps {
  gameMode: GameMode;
  onSelectGameMode: (mode: GameMode) => void;
  selectedLevel: number;
  onSelectLevel: (level: number) => void;
  packs: QuizPack[];
  folders?: QuizFolder[];
  remoteCatalogEntries?: CatalogEntry[];
  catalogLoadingId?: string | null;
  catalogLoadError?: string | null;
  selectedPackId: string;
  onSelectPack: (packId: string) => void;
  selectedTopic?: string;
  onSelectTopic?: (topic: string) => void;
  onSelectPackAndTopic?: (packId: string, topic: string) => void;
  onLoadRemoteEntry?: (entry: CatalogEntry) => Promise<QuizPack | null>;
  returnUrl?: string | null;
  bosses: BossConfig[];
  selectedBossId: string;
  onSelectBoss: (bossId: string) => void;
  selectedHeroId: string;
  onSelectHero: (heroId: string) => void;
  speedTimerEnabled: boolean;
  onToggleSpeedTimer: () => void;
  progress: PlayerProgress;
  onToggleMute: () => void;
  onStart: () => void;
  onOpenImport: () => void;
  onOpenStudio: () => void;
  onOpenMenu?: () => void;
  resourcesLoading?: boolean;
  resourcesSlow?: boolean;
  resourcesError?: boolean;
  onRetryResources?: () => void;
}

export function TitleScreen({
  gameMode,
  onSelectGameMode,
  selectedLevel,
  onSelectLevel,
  packs,
  folders = [],
  remoteCatalogEntries = [],
  catalogLoadingId = null,
  catalogLoadError = null,
  selectedPackId,
  onSelectPack,
  selectedTopic = 'ALL',
  onSelectTopic,
  onSelectPackAndTopic,
  onLoadRemoteEntry,
  returnUrl = null,
  bosses,
  selectedBossId,
  onSelectBoss,
  selectedHeroId,
  onSelectHero,
  speedTimerEnabled,
  onToggleSpeedTimer,
  progress,
  onToggleMute,
  onStart,
  onOpenImport,
  onOpenStudio,
  onOpenMenu,
  resourcesLoading = false,
  resourcesSlow = false,
  resourcesError = false,
  onRetryResources,
}: TitleScreenProps) {
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const [backdropLoading, setBackdropLoading] = useState(true);
  const [backdropSlow, setBackdropSlow] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);

  useEffect(() => {
    const imgEl = backdropImgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setBackdropLoading(false);
      setBackdropSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setBackdropSlow(true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);

  // Subtle floating golden dust motes on Title Screen
  useEffect(() => {
    const canvas = dustCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const motes = Array.from({ length: 42 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1.1 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 14,
      vy: -10 - Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const m of motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.phase += dt * 1.4;
        if (m.y < -12) {
          m.y = h + 12;
          m.x = Math.random() * w;
        }
        if (m.x < -12) m.x = w + 12;
        if (m.x > w + 12) m.x = -12;
        const alpha = 0.22 + Math.sin(m.phase) * 0.22;
        ctx.fillStyle = `rgba(240, 195, 96, ${Math.max(0.05, alpha).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const selectedPack = packs.find((p) => p.id === selectedPackId) ?? packs[0];
  const selectedHierarchy = useMemo(
    () => (selectedPack ? extractPackHierarchy(selectedPack, folders) : null),
    [selectedPack, folders]
  );
  const selectedBoss = bosses.find((b) => b.id === selectedBossId) ?? bosses[0];
  const selectedHero = HEROES.find((h) => h.id === selectedHeroId) ?? HEROES[0];
  const dailyTrial = useMemo(() => getDailyFeaturedTrial(), []);
  const todayKey = getTodayDateKey();
  const dailyDone = progress.dailyCompletedDate === todayKey;
  const dailyStreak = progress.dailyStreak ?? 0;

  const unlockedForMode = progress.unlockedLevelByMode?.[gameMode] ?? 1;
  const levelStarsForMode = progress.levelStarsByMode?.[gameMode] ?? {};
  const levelConfig = useMemo(() => getLevelConfig(gameMode, selectedLevel), [gameMode, selectedLevel]);
  const unlockedBossLv = progress.unlockedLevelByMode?.boss ?? 1;

  const hasMultipleTopics = Boolean(selectedPack?.topics && selectedPack.topics.length > 1);

  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!selectedPack) return counts;
    for (const q of selectedPack.questions) {
      if (q.topic) counts[q.topic] = (counts[q.topic] ?? 0) + 1;
    }
    return counts;
  }, [selectedPack]);

  const topicOptions: CustomSelectOption[] = useMemo(() => {
    if (!selectedPack || !selectedPack.topics) return [];
    return [
      {
        value: 'ALL',
        label: 'All topics',
        subtitle: `Mix every question in ${selectedPack.title}`,
        meta: `${selectedPack.questions.length}Q`,
      },
      ...selectedPack.topics.map((topic) => ({
        value: topic,
        label: topic,
        meta: `${topicCounts[topic] ?? 0}Q`,
      })),
    ];
  }, [selectedPack, topicCounts]);

  const canStart = Boolean(selectedPack && selectedPack.questions.length > 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput || catalogOpen) return;

      if (e.key === 'Escape' && detailModalOpen) {
        e.preventDefault();
        setDetailModalOpen(false);
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && detailModalOpen && canStart) {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        setDetailModalOpen(false);
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailModalOpen, catalogOpen, canStart, onStart]);
  const activeModeMeta = GAME_MODES.find((m) => m.id === gameMode) ?? GAME_MODES[0];
  const startLabel =
    gameMode === 'range'
      ? `Start Level ${selectedLevel}`
      : gameMode === 'vault'
        ? `Crack Lv ${selectedLevel}`
        : gameMode === 'defuse'
          ? `Defuse Lv ${selectedLevel}`
          : gameMode === 'forge'
            ? `Forge Lv ${selectedLevel}`
            : gameMode === 'snakes'
              ? `Ascend Lv ${selectedLevel}`
              : gameMode === 'brew'
                ? `Brew Lv ${selectedLevel}`
                : gameMode === 'slice'
                  ? `Slice Lv ${selectedLevel}`
                  : gameMode === 'dash'
                    ? `Dash Lv ${selectedLevel}`
                    : gameMode === 'siege'
                      ? `Defend Lv ${selectedLevel}`
                      : `Fight Lv ${selectedLevel}`;

  return (
    <main className="relative w-full h-full overflow-y-auto overflow-x-hidden bg-[#0e1116] text-[#f3efe6] flex flex-col justify-between dark-scroll">
      {/* Atmospheric Painted World Backdrop (fixed so mobile scroll stays seamless) */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <img
          ref={backdropImgRef}
          src={GAME_ART.arena}
          alt="Sunlit ancient viaduct ruins overlooking misty valleys"
          referrerPolicy="no-referrer"
          onLoad={() => {
            setBackdropLoading(false);
            setBackdropSlow(false);
          }}
          onError={() => {
            setBackdropLoading(false);
            setBackdropSlow(false);
          }}
          className="w-full h-full object-cover animate-ken-burns"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b0f16]/90 via-[#0d121a]/64 to-[#0b0f16]/82" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0d12]/94 via-transparent to-[#0a0d12]/55" />
      </div>

      {/* Transient Slow-Network Resource Loading Notice (hidden automatically once loaded) */}
      {((resourcesLoading && resourcesSlow) || (backdropLoading && backdropSlow)) && (
        <div
          role="status"
          aria-live="polite"
          className="relative z-40 w-full bg-[#2b1f0c]/95 border-b border-[#f0b949]/55 px-4 py-2 text-center"
        >
          <div className="inline-flex items-center justify-center gap-2 text-xs font-medium text-[#ffe59e]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f0b949] shrink-0" />
            <span>Loading resources, please wait — your internet is slow</span>
          </div>
        </div>
      )}

      {/* Drifting Gold Motes */}
      <canvas
        ref={dustCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-10"
      />

      {/* Top Bar: Book/Chapter/Exercise Picker + Optional Topic Select + Best Stats & Mute */}
      <header className="relative z-40 w-full max-w-6xl mx-auto px-3.5 sm:px-10 pt-3 sm:pt-3.5 pb-1.5 sm:pb-2 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        {/* Left: Hamburger Menu + Back to Quizzy (if linked) + Custom Test Style Book/Chapter/Exercise Picker & Topic */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto lg:flex-1 max-w-2xl">
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            {onOpenMenu && (
              <button
                type="button"
                id="hamburger-menu-btn"
                onClick={onOpenMenu}
                aria-label="Open menu"
                className="flex items-center justify-center w-[46px] h-[46px] rounded-xl bg-[#141a24]/88 border border-white/15 text-[#f3efe6] hover:bg-[#202938] hover:border-[#f0b949]/60 transition-colors shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            {returnUrl && (
              <a
                href={returnUrl}
                className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3 rounded-xl bg-[#141a24]/88 border border-white/15 text-xs font-medium text-[#f0b949] hover:bg-[#202938] transition-colors shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Quizzy</span>
              </a>
            )}
          </div>

          {packs.length > 0 || remoteCatalogEntries.length > 0 ? (
            <>
              <button
                type="button"
                id="catalog-picker-trigger"
                onClick={() => setCatalogOpen(true)}
                className="flex items-center justify-between gap-2.5 min-h-[46px] lg:min-w-[270px] lg:max-w-[340px] w-full sm:w-auto px-3 py-1.5 rounded-xl bg-[#111620]/88 border border-white/15 hover:border-[#f0b949]/65 hover:bg-[#19202e]/95 transition-colors text-left min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#f0b949] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#f3efe6] truncate">
                      {selectedHierarchy?.chapter ?? selectedPack?.title ?? 'Choose Book & Chapter'}
                    </div>
                    <div className="text-[10.5px] text-[#e8e1d2]/60 truncate">
                      {selectedHierarchy
                        ? `${selectedHierarchy.subject} · ${selectedHierarchy.book}`
                        : 'Select subject, book & exercise'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-mono-num text-[#f0b949] shrink-0">
                  {selectedPack && <span>{selectedPack.questions.length}Q</span>}
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </button>

              {hasMultipleTopics && onSelectTopic && (
                <div className="sm:w-[220px] lg:w-[240px] min-w-0 shrink-0">
                  <CustomSelect
                    id="topic-picker-select"
                    label="Topic"
                    value={selectedTopic}
                    options={topicOptions}
                    placeholder="All topics"
                    searchable={topicOptions.length > 5}
                    compact
                    menuAlign="right"
                    onChange={onSelectTopic}
                  />
                </div>
              )}
            </>
          ) : resourcesError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#271516]/90 border border-[#e0584f]/50 px-3.5 py-2 text-xs text-[#ffd8d6]">
              <span>Could not load chapters — your internet may be slow or offline</span>
              {onRetryResources && (
                <button
                  type="button"
                  onClick={onRetryResources}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f0b949] text-[#1a1308] font-semibold hover:bg-[#ffd06b] transition-colors shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-[#111620]/85 border border-white/12 px-3.5 py-2 text-xs text-[#f3efe6]/85">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f0b949] shrink-0" />
              <span>
                {resourcesSlow
                  ? 'Loading resources, please wait — your internet is slow'
                  : 'Loading resources, please wait...'}
              </span>
            </div>
          )}
        </div>

        {/* Right: Quiet Stats Summary + Mute */}
        <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
          <div className="text-xs text-[#f3efe6]/75 truncate">
            {progress.totalVictories > 0 ||
            (progress.rangeBestScore ?? 0) > 0 ||
            (progress.vaultBestScore ?? 0) > 0 ||
            (progress.defuseBestScore ?? 0) > 0 ||
            (progress.forgeBestScore ?? 0) > 0 ||
            (progress.snakesBestScore ?? 0) > 0 ||
            (progress.brewBestScore ?? 0) > 0 ||
            (progress.sliceBestScore ?? 0) > 0 ||
            (progress.dashBestScore ?? 0) > 0 ||
            (progress.siegeBestScore ?? 0) > 0 ? (
              <span>
                Best{' '}
                <span className="font-mono-num text-[#f0b949]">
                  {Math.max(
                    progress.bestScore,
                    progress.rangeBestScore ?? 0,
                    progress.vaultBestScore ?? 0,
                    progress.defuseBestScore ?? 0,
                    progress.forgeBestScore ?? 0,
                    progress.snakesBestScore ?? 0,
                    progress.brewBestScore ?? 0,
                    progress.sliceBestScore ?? 0,
                    progress.dashBestScore ?? 0,
                    progress.siegeBestScore ?? 0
                  )}
                </span>{' '}
                · Streak <span className="font-mono-num text-[#f0b949]">{progress.bestStreak}</span> ·{' '}
                Bosses <span className="font-mono-num">{progress.clearedBossIds.length}/{bosses.length}</span>
              </span>
            ) : (
              <span>Decoupled Quiz Arcade</span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#141a24]/82 border border-white/15 text-[#f3efe6] hover:bg-[#202938] transition-colors shrink-0"
          >
            {progress.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Centered Split Hero Composition */}
      <div className="relative z-30 flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-10 flex flex-col lg:flex-row items-center justify-start lg:justify-center gap-5 lg:gap-14 py-2.5 lg:py-4">
        {/* Left: Bespoke SVG Emblem Lockup + Primary CTA */}
        <div className="flex-1 w-full max-w-xl space-y-6 text-left">
          <div className="space-y-4">
            {/* Bespoke Inline SVG Title Lockup */}
            <svg
              viewBox="0 0 420 92"
              className="w-full max-w-[390px] h-auto"
              role="img"
              aria-label="Game Cafe"
            >
              <defs>
                <linearGradient id="gold-blade" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffe194" />
                  <stop offset="52%" stopColor="#d99b26" />
                  <stop offset="100%" stopColor="#9f6c10" />
                </linearGradient>
              </defs>
              {/* Crest Mark */}
              <g transform="translate(4, 8)">
                <path
                  d="M 28 2 L 54 14 L 50 48 L 28 68 L 6 48 L 2 14 Z"
                  fill="#171d28"
                  stroke="url(#gold-blade)"
                  strokeWidth="2.5"
                />
                <path d="M 28 10 L 32 38 L 28 54 L 24 38 Z" fill="url(#gold-blade)" />
                <line x1="17" y1="36" x2="39" y2="36" stroke="#f5e6be" strokeWidth="3" strokeLinecap="round" />
                <circle cx="28" cy="14" r="2.2" fill="#fff7dc" />
              </g>
              {/* Engraved Title Wordmark */}
              <text
                x="76"
                y="56"
                fill="#f7f1e3"
                fontFamily="Cinzel, Georgia, serif"
                fontSize="47"
                fontWeight="700"
                letterSpacing="2.5"
              >
                GAME CAFE
              </text>
              <line x1="78" y1="68" x2="404" y2="68" stroke="url(#gold-blade)" strokeWidth="1.5" opacity="0.7" />
              <text
                x="79"
                y="84"
                fill="#d9c8a4"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontSize="11.2"
                fontWeight="500"
                letterSpacing="2.2"
              >
                QUIZ ARCADE · BOOKS, CHAPTERS &amp; 10 GAMES
              </text>
            </svg>

            <p className="text-[15px] sm:text-base leading-[1.6] text-[#e8e1d2]/88 max-w-[46ch]">
              Pick any subject, book, chapter, exercise, and topic from your library, zoom into diagrams, and turn every right answer into arcade action.
            </p>
          </div>

          {/* Primary Play + Secondary Deck Tools */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              disabled={!canStart}
              onClick={() => onStart()}
              className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#d99b26] text-[#1a1308] text-sm font-bold hover:bg-[#f0b949] active:scale-[0.985] disabled:opacity-45 transition-all shadow-[0_8px_22px_rgba(217,155,38,0.28)] whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play {activeModeMeta.title}</span>
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              className="flex items-center gap-2 px-4 py-3.5 rounded-xl bg-[#161d28]/85 border border-white/16 text-sm font-medium text-[#f3efe6] hover:bg-[#222c3c] transition-colors whitespace-nowrap"
            >
              <FileJson className="w-4 h-4 text-[#d99b26]" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={onOpenStudio}
              className="flex items-center gap-2 px-4 py-3.5 rounded-xl bg-[#161d28]/85 border border-white/16 text-sm font-medium text-[#f3efe6] hover:bg-[#222c3c] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#d99b26]" />
              <span>Quiz Studio</span>
            </button>
          </div>

          {/* Quiet Optional Speed Bonus Toggle */}
          <div className="pt-1">
            <button
              type="button"
              onClick={onToggleSpeedTimer}
              className="inline-flex items-center gap-2 text-xs text-[#f3efe6]/80 hover:text-white transition-colors"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                  speedTimerEnabled
                    ? 'bg-[#d99b26] border-[#d99b26] text-[#1a1308]'
                    : 'border-white/35 bg-transparent'
                }`}
              >
                {speedTimerEnabled && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <Timer className="w-3.5 h-3.5 text-[#f0b949]" />
              <span>Enable 20s speed bonus (never forces wrong answers)</span>
            </button>
          </div>
        </div>

        {/* Right: Today's Daily Trial + 4-Per-Row Game Icon Grid */}
        <div className="w-full max-w-[496px] space-y-3">
          {/* Compact Daily Featured Trial Strip */}
          <div className="rounded-2xl bg-[#141a24]/88 border border-[#f0b949]/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#271f0f] border border-[#f0b949]/50 flex items-center justify-center shrink-0">
                <Flame className={`w-4 h-4 ${dailyDone ? 'text-[#5ee0a4]' : 'text-[#f0b949]'}`} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-display font-semibold text-[#f7f1e3]">
                  <span className="truncate">
                    Daily Trial: {dailyTrial.modeTitle} · {dailyTrial.mutatorName}
                  </span>
                  {dailyStreak > 0 && (
                    <span className="font-mono-num text-[10.5px] text-[#f0b949] shrink-0">
                      {dailyStreak}d Streak
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#e8e1d2]/72 truncate">
                  {dailyDone ? 'Completed today · replay anytime for XP!' : dailyTrial.mutatorDetail}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectGameMode(dailyTrial.mode);
                setDetailModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors shrink-0 whitespace-nowrap"
            >
              {dailyDone ? 'Replay' : 'Play Daily'}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-[#e8e1d2]/70 px-0.5">
            <span className="font-semibold text-[#f3efe6]">Choose a Game (Endless Levels · 10Q / Lv)</span>
            <span>Tap an icon to open &amp; start</span>
          </div>

          <div
            role="list"
            aria-label="Games"
            className="grid grid-cols-4 gap-2 sm:gap-3"
          >
            {GAME_MODES.map(({ id, title }) => {
              const active = gameMode === id;
              const unlockedLv = progress.unlockedLevelByMode?.[id] ?? 1;
              const reachedMilestone = unlockedLv > MILESTONE_LEVEL_INTERVAL || (progress.masteredModes ?? []).includes(id);
              const isDailyMode = dailyTrial.mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectGameMode(id);
                    setDetailModalOpen(true);
                  }}
                  className={`relative flex flex-col items-center justify-center gap-1.5 sm:gap-2 py-3 px-1.5 sm:py-3.5 sm:px-2 rounded-2xl border transition-all duration-150 ${
                    active
                      ? 'bg-[#171e2a]/95 border-[#f0b949] text-[#f7f1e3] shadow-[0_10px_26px_rgba(217,155,38,0.25)] -translate-y-0.5'
                      : 'bg-[#111620]/74 border-white/12 text-[#f3efe6]/85 hover:bg-[#19202e]/92 hover:border-white/30'
                  }`}
                >
                  {isDailyMode && (
                    <span
                      title="Today's Daily Trial (+35% score)"
                      className="absolute top-1.5 right-1.5 text-[#f0b949]"
                    >
                      <Flame className="w-3 h-3" />
                    </span>
                  )}
                  <GameModeLogo mode={id} active={active} className="w-9 h-9 sm:w-11 sm:h-11" />
                  <div className="w-full text-center space-y-0.5 min-w-0">
                    <div
                      className={`text-[10.5px] sm:text-[11.5px] leading-[1.18] min-h-[2.36em] flex items-center justify-center font-display font-semibold tracking-tight ${
                        active ? 'text-[#f0b949]' : 'text-[#f3efe6]'
                      }`}
                    >
                      {title}
                    </div>
                    <div className="hidden sm:flex items-center justify-center gap-1 text-[10px] font-mono-num text-[#e8e1d2]/65 truncate">
                      {reachedMilestone ? (
                        <>
                          <Award className="w-3 h-3 text-[#f0b949]" />
                          <span className="text-[#ffe59e]">Lv {unlockedLv}</span>
                        </>
                      ) : (
                        <span>Lv {unlockedLv}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Game Details, Boss Picker & Start Popup Modal */}
      {detailModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeModeMeta.title} details`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setDetailModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-[#151a24] text-[#f3efe6] border border-white/14 shadow-2xl overflow-hidden animate-modal-rise"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#111620]">
              <div className="flex items-center gap-3 min-w-0">
                <GameModeLogo mode={gameMode} active className="w-10 h-10 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#f0b949] truncate">
                    {activeModeMeta.title}
                  </h3>
                  <p className="text-xs text-[#e8e1d2]/70 truncate">{activeModeMeta.tagline}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                aria-label="Close game popup"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#f3efe6]/70 hover:bg-white/10 hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content: Level 1-10 Selector, Mode Description & Fighter/Boss Selection */}
            <div className="flex-1 overflow-y-auto dark-scroll p-5 space-y-4">
              {/* Expanding Endless Level Selector Strip */}
              <div className="rounded-xl bg-[#0e131b] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-semibold text-[#f3efe6]">
                    Select Level (10 Questions / Level)
                  </span>
                  <span className="font-mono-num text-[#f0b949]">
                    {progress.questionsClearedByMode?.[gameMode] ?? 0} Q Cleared
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5 max-h-[156px] overflow-y-auto dark-scroll pr-1">
                  {Array.from(
                    { length: Math.max(INITIAL_VISIBLE_LEVELS, Math.ceil((unlockedForMode + 4) / 5) * 5) },
                    (_, idx) => {
                      const lv = idx + 1;
                      const unlocked = lv <= unlockedForMode;
                      const stars = levelStarsForMode[lv] ?? 0;
                      const active = selectedLevel === lv;
                      const isMilestoneLv = lv % MILESTONE_LEVEL_INTERVAL === 0;
                      return (
                        <button
                          key={lv}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            onSelectLevel(lv);
                            if (gameMode === 'boss') {
                              const suggestedBoss = bosses[getBossForLevel(lv)];
                              if (suggestedBoss) onSelectBoss(suggestedBoss.id);
                            }
                          }}
                          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border transition-all ${
                            active
                              ? 'bg-[#2a210f] border-[#f0b949] text-[#ffe59e]'
                              : unlocked
                                ? isMilestoneLv
                                  ? 'bg-[#1b2232] border-[#f0b949]/45 text-[#ffe59e] hover:border-[#f0b949]'
                                  : 'bg-[#151c28] border-white/12 text-[#f3efe6] hover:border-white/30'
                                : isMilestoneLv
                                  ? 'bg-[#121622] border-[#f0b949]/18 text-[#f3efe6]/40 cursor-not-allowed'
                                  : 'bg-[#10141c] border-white/6 text-[#f3efe6]/30 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-0.5 text-xs font-mono-num font-bold">
                            {!unlocked && <Lock className="w-2.5 h-2.5" />}
                            <span>{lv}</span>
                          </div>
                          <div className="flex items-center gap-0.5 mt-0.5 h-2.5">
                            {stars > 0 ? (
                              [1, 2, 3].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-2.5 h-2.5 ${
                                    s <= stars ? 'text-[#f0b949] fill-[#f0b949]' : 'text-white/15'
                                  }`}
                                />
                              ))
                            ) : isMilestoneLv ? (
                              <span className="text-[8.5px] font-mono-num text-[#f0b949]/80">
                                {lv * 10}Q
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="rounded-lg bg-[#141a24] border border-white/8 px-3 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-display font-semibold text-[#f0b949] truncate">
                      {levelConfig.title} · {getDifficultyTierLabel(selectedLevel)}
                    </span>
                    <span className="text-[10.5px] font-mono-num text-[#5ee0a4] shrink-0">
                      {levelConfig.twistLabel}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#e8e1d2]/80 leading-snug">
                    {levelConfig.description}
                  </p>
                </div>
              </div>

              {gameMode === 'boss' ? (
                <div className="space-y-3">
                  {/* Playable 3D Fighters */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#f3efe6]/75">
                      <span className="font-semibold text-[#f3efe6]">Select 3D Fighter</span>
                      <span className="font-mono-num text-[#5ee0a4]">
                        {selectedHero.perkLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {HEROES.map((h) => {
                        const unlocked = h.unlockLevel <= unlockedBossLv;
                        const active = h.id === selectedHeroId;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => onSelectHero(h.id)}
                            className={`rounded-xl border px-2 py-2 text-left transition-all ${
                              active
                                ? 'bg-[#1f2636] border-[#f0b949] text-[#ffe59e]'
                                : unlocked
                                  ? 'bg-[#0e131b] border-white/12 text-[#f3efe6] hover:border-white/30'
                                  : 'bg-[#0b0e14] border-white/6 text-[#f3efe6]/35 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: h.primaryHex }}
                              />
                              <span className="text-[10px] font-mono-num opacity-75">
                                {unlocked ? `${h.maxHp}HP` : `Lv${h.unlockLevel}`}
                              </span>
                            </div>
                            <div className="text-xs font-display font-semibold mt-1 truncate">
                              {h.name}
                            </div>
                            <div className="text-[10px] text-[#e8e1d2]/60 truncate">
                              {unlocked ? h.weaponType : 'Locked'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5 Bosses */}
                  <div className="flex items-center justify-between text-xs text-[#f3efe6]/75">
                    <span className="font-semibold text-[#f3efe6]">Select Boss (Tekken 3D Stage)</span>
                    <span className="font-mono-num text-[#f0b949]">
                      Best {progress.bestScore} · HP{' '}
                      {Math.round(selectedBoss.maxHp * (levelConfig.bossHpMultiplier ?? 1))}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-1.5">
                    {bosses.map((boss) => {
                      const active = boss.id === selectedBossId;
                      const unlocked = boss.unlockLevel <= Math.max(unlockedBossLv, selectedLevel);
                      const cleared = progress.clearedBossIds.includes(boss.id);
                      return (
                        <button
                          key={boss.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => onSelectBoss(boss.id)}
                          className={`group relative rounded-xl overflow-hidden border-2 text-left transition-all duration-150 ${
                            active
                              ? 'border-[#f0b949] shadow-[0_0_0_1px_rgba(240,185,73,0.45)] scale-[1.02]'
                              : unlocked
                                ? 'border-white/12 hover:border-white/35 opacity-85 hover:opacity-100'
                                : 'border-white/6 opacity-40 cursor-not-allowed'
                          }`}
                        >
                          <div className="aspect-square w-full bg-[#0e1218] overflow-hidden relative">
                            <img
                              src={boss.imageUrl}
                              alt={boss.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                            {!unlocked && (
                              <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                                <Lock className="w-4 h-4 text-white/80" />
                              </div>
                            )}
                          </div>
                          <div className="px-1.5 py-1 bg-[#10151e]">
                            <div className="text-[10.5px] font-display font-semibold text-[#f3efe6] truncate">
                              {boss.name}
                            </div>
                            <div className="text-[9.5px] font-mono-num text-[#f3efe6]/60 truncate">
                              {!unlocked ? `Lv ${boss.unlockLevel}` : cleared ? 'Cleared' : `${boss.maxHp}HP`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-xl bg-[#0e131b] border border-white/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-display font-semibold text-[#f7f1e3]">
                        {selectedBoss.name} · {selectedBoss.title}
                      </span>
                      <span className="font-mono-num text-[#e8e1d2]/70">
                        ATK {selectedBoss.attackMin}–{selectedBoss.attackMax}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#e8e1d2]/80">
                      {selectedBoss.introLine}
                    </p>
                    <div className="pt-1 flex flex-wrap gap-1">
                      {BATTLE_SKILLS.map((sk) => {
                        const unl = sk.unlockLevel <= Math.max(unlockedBossLv, selectedLevel);
                        return (
                          <span
                            key={sk.id}
                            className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded border ${
                              unl
                                ? 'bg-[#172130] border-[#f0b949]/35 text-[#ffe59e]'
                                : 'bg-[#0c0f15] border-white/8 text-white/35'
                            }`}
                          >
                            {sk.label}
                            {!unl ? ` (Lv${sk.unlockLevel})` : ''}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : gameMode === 'range' ? (
                <div className="rounded-xl bg-[#0e131b] border border-white/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-semibold text-[#f0b949] tracking-wide">
                      Slingshot Target Range
                    </span>
                    <span className="font-mono-num text-[#f3efe6]/75">
                      Best {progress.rangeBestScore ?? 0}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#e8e1d2]/82">
                    Pull back the arcane sling and launch orbs at rune pillars <strong className="text-white">A–D</strong>, or tap any pillar directly. Clear 10 targets per level; Lv 6+ adds crosswinds!
                  </p>
                </div>
              ) : gameMode === 'vault' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.vaultChamber}
                      alt="Sunlit stone treasury chamber housing the Relic Vault"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Relic Vault Heist
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.vaultBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Pull the heavy brass tumbler keys <strong className="text-white">A–D</strong> to retract 10 vault bolts before 3 alarm strikes seal the treasury.
                  </div>
                </div>
              ) : gameMode === 'defuse' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.defuseWorkbench}
                      alt="Candlelit stone alchemist workshop housing the wire-cutting rig"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Relic Defuse Rig
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.defuseBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Swipe across a glowing braided wire <strong className="text-white">A–D</strong>—or tap directly—to neutralize 10 charges cleanly. Lv 3+ weaves crossing wires!
                  </div>
                </div>
              ) : gameMode === 'forge' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.forgeSanctuary}
                      alt="Sunlit stone viaduct forge housing the anvil altar and glowing furnace"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Relic Forge Sanctuary
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.forgeBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Tap any glowing rune seal <strong className="text-white">A–D</strong>—or drag the hammer onto it—to temper 10 runes across the anvil.
                  </div>
                </div>
              ) : gameMode === 'snakes' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.snakesTemple}
                      alt="Sunlit ancient temple courtyard with serpent carvings and sunlit steps"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Serpent Ascent ({levelConfig.snakesBoardSize ?? 6}×{levelConfig.snakesBoardSize ?? 6})
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.snakesBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Answer right to roll 1–6 and race the Computer across <strong className="text-white">{levelConfig.goalCount} tiles</strong>. Watch for Surprise Gates (?), Speed Boosts (+3), and Frost Traps!
                  </div>
                </div>
              ) : gameMode === 'brew' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.brewApothecary}
                      alt="Sunlit ancient stone apothecary hall lined with herb shelves and glass bottles"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Relic Brew Apothecary
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.brewBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Drag glowing potion vials <strong className="text-white">A–D</strong> into the cauldron—or tap directly—to distill 10 pure elixirs.
                  </div>
                </div>
              ) : gameMode === 'slice' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.sliceFruitDojo}
                      alt="Sunlit cedarwood courtyard dojo for Fruit Cutter"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Fruit Cutter Dojo
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.sliceBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Swipe your knife across rotating fruits <strong className="text-white">A–D</strong> to split 10 harvests. Lv 3+ upgrades your blade trail; Lv 6+ spawns spiked Bomb Hazards!
                  </div>
                </div>
              ) : gameMode === 'dash' ? (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.dashRelicRails}
                      alt="Sunlit canyon stone viaduct railway for 4-Lane Relic Dash"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        4-Lane Relic Dash
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.dashBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Steer your minecart onto tracks <strong className="text-white">A–D</strong> (tap, swipe, or arrow keys) to smash through 10 relic gates before 3 hull hits. Lv 6+ sends rolling boulders!
                  </div>
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#0e131b]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src={GAME_ART.siegeCitadelWall}
                      alt="Sunlit stone citadel battlements guarding the arcane crystal gate"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e131b] via-[#0e131b]/30 to-transparent" />
                    <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#f7f1e3] tracking-wide">
                        Citadel Siege
                      </span>
                      <span className="font-mono-num text-xs text-[#f0b949]">
                        Best {progress.siegeBestScore ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-[#e8e1d2]/82">
                    Fire elemental turrets <strong className="text-white">A–D</strong> along the winding bastion road to shatter 10 raiding waves. Streaks upgrade turrets to Tier II &amp; III twin bolts!
                  </div>
                </div>
              )}

              {/* Active Chapter Context */}
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0e131b]/90 border border-white/10 px-3.5 py-2 text-xs text-[#e8e1d2]/80">
                <span className="truncate">
                  {selectedPack ? (
                    <>
                      <strong className="text-[#f3efe6]">{selectedHierarchy?.chapter ?? selectedPack.title}</strong>
                      {selectedHierarchy ? ` · ${selectedHierarchy.book}` : ''}
                      {hasMultipleTopics && selectedTopic !== 'ALL' ? ` · ${selectedTopic}` : ''}
                    </>
                  ) : (
                    'Choose a book, chapter, or import a quiz JSON first.'
                  )}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedPack && (
                    <span className="font-mono-num text-[#f0b949]">
                      {selectedPack.questions.length}Q
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCatalogOpen(true)}
                    className="text-[#f0b949] hover:text-[#ffe194] font-semibold transition-colors"
                  >
                    Change
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer with Start Button */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-white/10 bg-[#111620]">
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-white/14 text-xs font-medium text-[#f3efe6]/80 hover:bg-white/8 transition-colors"
              >
                Close
              </button>

              <button
                type="button"
                data-start="true"
                disabled={!canStart}
                onClick={() => {
                  setDetailModalOpen(false);
                  onStart();
                }}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#d99b26] text-[#1a1308] text-sm font-bold hover:bg-[#f0b949] active:scale-[0.985] disabled:opacity-45 transition-all shadow-[0_8px_22px_rgba(217,155,38,0.3)] whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{startLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Test Style Book -> Chapter -> Exercise -> Topic Picker */}
      {catalogOpen && (
        <CatalogPickerModal
          packs={packs}
          folders={folders}
          remoteEntries={remoteCatalogEntries}
          selectedPackId={selectedPack?.id ?? ''}
          selectedTopic={selectedTopic}
          loadingEntryId={catalogLoadingId}
          loadError={catalogLoadError}
          onSelectPackAndTopic={(packId, topic) => {
            if (onSelectPackAndTopic) {
              onSelectPackAndTopic(packId, topic);
            } else {
              onSelectPack(packId);
              if (onSelectTopic) onSelectTopic(topic);
            }
          }}
          onLoadRemoteEntry={onLoadRemoteEntry}
          onOpenImport={onOpenImport}
          onClose={() => setCatalogOpen(false)}
        />
      )}

      {/* Single Flat Control-Hint Line */}
      <footer className="relative z-20 px-6 py-3.5 text-center text-xs text-[#e8e1d2]/68">
        Tap any game icon to view details &amp; start · Z Zoom Diagram · M Mute
      </footer>
    </main>
  );
}
