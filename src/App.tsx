import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnswerKey,
  BattleMove,
  BattleOutcomeEvent,
  BossIntent,
  CatalogEntry,
  DeepExplanation,
  FullBackupPayload,
  GameMode,
  GameState,
  PlayerProgress,
  QuizFolder,
  QuizPack,
  QuizQuestion,
  RunStats,
  SnakesBoardConfig,
  SnakesTurnResolution,
} from './types/game';
import { BOSSES, BUILTIN_PACKS, GAME_ART } from './data/gameData';
import {
  BATTLE_SKILLS,
  HEROES,
  MILESTONE_LEVEL_INTERVAL,
  getBossForLevel,
  getDailyFeaturedTrial,
  getLevelConfig,
  getTodayDateKey,
} from './data/levelsData';
import { soundEngine } from './lib/audio';
import {
  generateSnakesBoard,
  pickSurpriseTarget,
} from './lib/snakesBoard';
import {
  loadCustomPacks,
  loadProgress,
  parseAndValidateQuizJson,
  saveCustomPacks,
  saveProgress,
} from './lib/storage';
import {
  deleteFoldersFromDb,
  deleteQuizzesFromDb,
  loadStudioFromDb,
  replaceStudioInDb,
  saveFolderToDb,
  saveFoldersToDb,
  saveQuizToDb,
  saveQuizzesToDb,
} from './lib/indexedDb';
import {
  createFolderRecord,
  deleteFolderCascade,
  mergeBackupData,
  moveFolderRecord,
  renameFolderRecord,
} from './lib/quizFolders';
import { parseCatalogManifest, sanitizeExternalUrl } from './lib/catalog';
import { shouldShowFirstVisitPreloader } from './lib/assetPreloader';

const SAMPLE_SITE_CHAPTERS = [
  {
    id: 'site-sample-biological-classification',
    url: `${import.meta.env.BASE_URL}assets/aistudio/biological-classification_f734e187.json`,
  },
  {
    id: 'site-sample-living-world',
    url: `${import.meta.env.BASE_URL}assets/aistudio/chapter-3-the-living-world--prarambh-exercise-1-topicwise_d253ab26.json`,
  },
];

const DEFAULT_QUIZZY_CATALOG_URL = 'https://nooneknowme85.github.io/QUIZZY/catalog.json';
const DEFAULT_QUIZZY_RETURN_URL = 'https://nooneknowme85.github.io/QUIZZY/';

const PRELOAD_IMAGE_URLS = Object.values(GAME_ART);
const PRELOAD_DATA_URLS = SAMPLE_SITE_CHAPTERS.map((sample) => sample.url);

type LightboxConfig =
  | { mode: 'question' }
  | { mode: 'custom'; imageUrl: string; title: string; imageAlt?: string }
  | null;
import { TitleScreen } from './components/TitleScreen';
import { BattleArena } from './components/BattleArena';
import { RelicRange } from './components/RelicRange';
import { RelicVault } from './components/RelicVault';
import { RelicDefuse } from './components/RelicDefuse';
import { RelicForge } from './components/RelicForge';
import { SerpentBoard } from './components/SerpentBoard';
import { RelicBrew } from './components/RelicBrew';
import { RelicSlice } from './components/RelicSlice';
import { RelicDash } from './components/RelicDash';
import { CitadelSiege } from './components/CitadelSiege';
import { SplitPane } from './components/SplitPane';
import { QuestionDesk } from './components/QuestionDesk';
import { DiagramLightbox } from './components/DiagramLightbox';
import { ExplainModal } from './components/ExplainModal';
import { ImportExportModal } from './components/ImportExportModal';
import { QuizStudioPage } from './components/QuizStudioPage';
import { MenuDrawer } from './components/MenuDrawer';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { CatalogPickerModal } from './components/CatalogPickerModal';
import { OutcomeModal } from './components/OutcomeModal';
import { AssetPreloader } from './components/AssetPreloader';

const SPEED_BONUS_SECONDS = 20;

function getYesterdayDateKey(todayKey: string): string {
  const [y, m, d] = todayKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const EMPTY_STATS: RunStats = {
  score: 0,
  turns: 0,
  correctCount: 0,
  wrongCount: 0,
  damageDealt: 0,
  damageTaken: 0,
  bestStreak: 0,
  bossDefeated: false,
};

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildLevelOrderedDeck(questions: QuizQuestion[], level: number): number[] {
  const easy: number[] = [];
  const medium: number[] = [];
  const hard: number[] = [];
  questions.forEach((q, idx) => {
    if (q.difficulty === 'hard') hard.push(idx);
    else if (q.difficulty === 'medium') medium.push(idx);
    else easy.push(idx);
  });

  const e = shuffleArray(easy);
  const m = shuffleArray(medium);
  const h = shuffleArray(hard);

  if (level <= 3) return [...e, ...m, ...h];
  if (level <= 6) return [...m, ...e, ...h];
  if (level <= 9) return [...m, ...h, ...e];
  return [...h, ...m, ...e];
}

export default function App() {
  const [customPacks, setCustomPacks] = useState<QuizPack[]>(() => loadCustomPacks());
  const [folders, setFolders] = useState<QuizFolder[]>([]);
  const [usingIndexedDb, setUsingIndexedDb] = useState(true);
  const [preloadedPacks, setPreloadedPacks] = useState<QuizPack[]>([]);
  const [remoteCatalogEntries, setRemoteCatalogEntries] = useState<CatalogEntry[]>([]);
  const [catalogFetching, setCatalogFetching] = useState<boolean>(true);
  const [catalogRetryNonce, setCatalogRetryNonce] = useState<number>(0);
  const [catalogLoadingId, setCatalogLoadingId] = useState<string | null>(null);
  const [catalogLoadError, setCatalogLoadError] = useState<string | null>(null);
  const [returnUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_QUIZZY_RETURN_URL;
    const params = new URLSearchParams(window.location.search);
    return sanitizeExternalUrl(params.get('returnUrl')) || DEFAULT_QUIZZY_RETURN_URL;
  });
  const [samplesLoading, setSamplesLoading] = useState(true);
  const [samplesError, setSamplesError] = useState(false);
  const [samplesRetryNonce, setSamplesRetryNonce] = useState(0);
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldShowFirstVisitPreloader(window.localStorage, window.location.search);
  });

  // Hydrate folders and custom quizzes from IndexedDB (migrating legacy localStorage packs once)
  useEffect(() => {
    let cancelled = false;
    void loadStudioFromDb().then((snapshot) => {
      if (cancelled) return;
      setFolders(snapshot.folders);
      setCustomPacks(snapshot.customPacks);
      setUsingIndexedDb(snapshot.usingIndexedDb);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const allPacks = useMemo(
    () => [...BUILTIN_PACKS, ...preloadedPacks, ...customPacks],
    [preloadedPacks, customPacks]
  );

  // Always load Quizzy's live catalog manifest (or ?catalogUrl= override).
  useEffect(() => {
    let cancelled = false;
    setCatalogFetching(true);
    setCatalogLoadError(null);

    async function loadCatalogManifest() {
      const params =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const catalogUrlParam =
        sanitizeExternalUrl(params?.get('catalogUrl')) || DEFAULT_QUIZZY_CATALOG_URL;

      try {
        const catRes = await fetch(catalogUrlParam);
        if (!catRes.ok) {
          if (!cancelled) {
            setCatalogLoadError(`Could not load Quizzy catalog (HTTP ${catRes.status}).`);
          }
          return;
        }
        const catText = await catRes.text();
        const parsedCat = parseCatalogManifest(catText);
        if (cancelled) return;
        if (parsedCat.entries.length > 0) {
          setRemoteCatalogEntries(parsedCat.entries);
          setCatalogLoadError(null);
        } else {
          setCatalogLoadError(parsedCat.error || 'Quizzy catalog returned no entries.');
        }
      } catch {
        if (!cancelled) {
          setCatalogLoadError('Could not reach Quizzy catalog. Please check your connection and try again.');
        }
      } finally {
        if (!cancelled) {
          setCatalogFetching(false);
        }
      }
    }

    void loadCatalogManifest();
    return () => {
      cancelled = true;
    };
  }, [catalogRetryNonce]);

  const handleRetryCatalog = useCallback(() => {
    setCatalogRetryNonce((n) => n + 1);
  }, []);

  // Preload the two real sample site JSON chapters and optional ?packUrl= link.
  useEffect(() => {
    let cancelled = false;
    setSamplesLoading(true);
    setSamplesError(false);

    async function loadSamples() {
      const params =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const packUrlParam = sanitizeExternalUrl(params?.get('packUrl'));

      const remoteLoaded: QuizPack[] = [];
      let hadRemotePackError = false;

      if (packUrlParam) {
        try {
          const res = await fetch(packUrlParam);
          if (!res.ok) {
            hadRemotePackError = true;
          } else {
            const text = await res.text();
            const parsed = parseAndValidateQuizJson(text, {
              idOverride: `quizzy-linked-${encodeURIComponent(packUrlParam).slice(0, 48)}`,
              source: 'builtin',
            });
            if (parsed.pack) {
              remoteLoaded.push(parsed.pack);
            } else {
              hadRemotePackError = true;
            }
          }
        } catch {
          hadRemotePackError = true;
        }
      }

      const results = await Promise.all(
        SAMPLE_SITE_CHAPTERS.map(async (sample) => {
          try {
            const res = await fetch(sample.url);
            if (!res.ok) return { pack: null, err: true };
            const text = await res.text();
            const parsed = parseAndValidateQuizJson(text, {
              idOverride: sample.id,
              source: 'builtin',
            });
            return { pack: parsed.pack ?? null, err: false };
          } catch {
            return { pack: null, err: true };
          }
        })
      );
      const loaded: QuizPack[] = [...remoteLoaded];
      let hadNetworkError = hadRemotePackError;
      for (const r of results) {
        if (r.pack) loaded.push(r.pack);
        if (r.err) hadNetworkError = true;
      }
      if (cancelled) return;
      if (loaded.length > 0) {
        setPreloadedPacks(loaded);
        if (remoteLoaded.length > 0) {
          setSelectedPackId(remoteLoaded[0].id);
          setSelectedTopic('ALL');
        } else {
          setSelectedPackId((prev) => prev || loaded[0].id);
        }
      } else if (hadNetworkError) {
        setSamplesError(true);
      }
      setSamplesLoading(false);
    }

    void loadSamples();
    return () => {
      cancelled = true;
    };
  }, [samplesRetryNonce]);

  const [progress, setProgress] = useState<PlayerProgress>(() => {
    const loaded = loadProgress();
    soundEngine.setMuted(loaded.muted);
    return loaded;
  });

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [gameMode, setGameMode] = useState<GameMode>('boss');
  const [selectedLevelByMode, setSelectedLevelByMode] = useState<Partial<Record<GameMode, number>>>(
    () => ({ ...(progress.unlockedLevelByMode ?? {}) })
  );
  const [selectedPackId, setSelectedPackId] = useState<string>(() => customPacks[0]?.id ?? '');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [selectedBossId, setSelectedBossId] = useState<string>(BOSSES[0].id);
  const [speedTimerEnabled, setSpeedTimerEnabled] = useState(false);

  const selectedHeroId = progress.selectedHeroId ?? HEROES[0].id;
  const activeHero = useMemo(
    () => HEROES.find((h) => h.id === selectedHeroId) ?? HEROES[0],
    [selectedHeroId]
  );

  const unlockedForMode = progress.unlockedLevelByMode?.[gameMode] ?? 1;
  const unlockedBossLevel = progress.unlockedLevelByMode?.boss ?? 1;
  const activeLevel = Math.max(
    1,
    selectedLevelByMode[gameMode] ?? unlockedForMode
  );
  const activeLevelConfig = useMemo(
    () => getLevelConfig(gameMode, activeLevel),
    [gameMode, activeLevel]
  );

  const dailyTrial = useMemo(() => getDailyFeaturedTrial(), []);
  const isDailyTrialRun = dailyTrial.mode === gameMode;
  const dailyScoreMult = isDailyTrialRun ? dailyTrial.scoreMultiplier : 1;

  // Active battle / range state
  const [deckOrder, setDeckOrder] = useState<number[]>([]);
  const [deckCursor, setDeckCursor] = useState(0);
  const [heroHp, setHeroHp] = useState(activeHero.maxHp);
  const [heroShield, setHeroShield] = useState(0);
  const [bossHp, setBossHp] = useState(BOSSES[0].maxHp);
  const [bossShield, setBossShield] = useState(0);
  const [bossNextIntent, setBossNextIntent] = useState<BossIntent>('attack');
  const [rangeLives, setRangeLives] = useState(3);
  const [rangeCleared, setRangeCleared] = useState(0);
  const [rangeShotTrigger, setRangeShotTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [vaultStrikes, setVaultStrikes] = useState(3);
  const [vaultCracked, setVaultCracked] = useState(0);
  const [vaultPullTrigger, setVaultPullTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [defuseIntegrity, setDefuseIntegrity] = useState(3);
  const [defuseCleared, setDefuseCleared] = useState(0);
  const [defuseCutTrigger, setDefuseCutTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [forgeIntegrity, setForgeIntegrity] = useState(3);
  const [forgeCleared, setForgeCleared] = useState(0);
  const [forgeStrikeTrigger, setForgeStrikeTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [snakesBoard, setSnakesBoard] = useState<SnakesBoardConfig>(() => generateSnakesBoard(6));
  const [snakesPlayerTile, setSnakesPlayerTile] = useState(1);
  const [snakesRivalTile, setSnakesRivalTile] = useState(1);
  const [snakesPendingSurprise, setSnakesPendingSurprise] = useState<number | null>(null);
  const [snakesRivalFrozen, setSnakesRivalFrozen] = useState(false);
  const [snakesResolution, setSnakesResolution] = useState<SnakesTurnResolution | null>(null);
  const [brewStability, setBrewStability] = useState(3);
  const [brewDistilled, setBrewDistilled] = useState(0);
  const [brewPourTrigger, setBrewPourTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [sliceBlades, setSliceBlades] = useState(3);
  const [sliceCleared, setSliceCleared] = useState(0);
  const [sliceTrigger, setSliceTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [dashHull, setDashHull] = useState(3);
  const [dashCleared, setDashCleared] = useState(0);
  const [dashTrigger, setDashTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [siegeGate, setSiegeGate] = useState(3);
  const [siegeCleared, setSiegeCleared] = useState(0);
  const [siegeFireTrigger, setSiegeFireTrigger] = useState<{
    id: number;
    key: AnswerKey;
    fromCanvas: boolean;
  } | null>(null);
  const [streak, setStreak] = useState(0);
  const [selectedMove, setSelectedMove] = useState<BattleMove>('strike');
  const [phase, setPhase] = useState<'answering' | 'resolved'>('answering');
  const [selectedKey, setSelectedKey] = useState<AnswerKey | null>(null);
  const [lastOutcome, setLastOutcome] = useState<BattleOutcomeEvent | null>(null);
  const [turnNumber, setTurnNumber] = useState(1);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number | null>(null);
  const [runStats, setRunStats] = useState<RunStats>(EMPTY_STATS);
  const [lastStarsEarned, setLastStarsEarned] = useState(3);
  const [lastUnlocks, setLastUnlocks] = useState<string[]>([]);
  const eventCounterRef = useRef(0);
  const autostartDoneRef = useRef(false);
  const runStatsRef = useRef<RunStats>(EMPTY_STATS);
  runStatsRef.current = runStats;

  // Views, modals & explanation cache
  const [activeView, setActiveView] = useState<'games' | 'studio'>('games');
  const [studioTab, setStudioTab] = useState<'create' | 'library'>('create');
  const [menuOpen, setMenuOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [studioCatalogOpen, setStudioCatalogOpen] = useState(false);
  const [lightboxConfig, setLightboxConfig] = useState<LightboxConfig>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explanationCache, setExplanationCache] = useState<Record<string, DeepExplanation>>({});

  const zoomOpen = lightboxConfig !== null;

  const activePack = allPacks.find((p) => p.id === selectedPackId) ?? allPacks[0];
  const filteredQuestions = useMemo(() => {
    if (!activePack) return [];
    if (selectedTopic === 'ALL' || !activePack.topics || activePack.topics.length <= 1) {
      return activePack.questions;
    }
    const subset = activePack.questions.filter((q) => q.topic === selectedTopic);
    return subset.length > 0 ? subset : activePack.questions;
  }, [activePack, selectedTopic]);

  const activeBossIndex = Math.max(
    0,
    BOSSES.findIndex((b) => b.id === selectedBossId)
  );
  const activeBoss = BOSSES[activeBossIndex] ?? BOSSES[0];
  const effectiveBoss = useMemo(
    () => ({
      ...activeBoss,
      maxHp: Math.round(activeBoss.maxHp * (activeLevelConfig.bossHpMultiplier ?? 1)),
      attackMin: Math.round(activeBoss.attackMin * (1 + (activeLevel - 1) * 0.08)),
      attackMax: Math.round(activeBoss.attackMax * (1 + (activeLevel - 1) * 0.08)),
    }),
    [activeBoss, activeLevelConfig.bossHpMultiplier, activeLevel]
  );
  const nextBoss = activeBossIndex + 1 < BOSSES.length ? BOSSES[activeBossIndex + 1] : null;

  const currentQuestionIndex =
    deckOrder.length > 0 ? deckOrder[deckCursor % deckOrder.length] : 0;
  const currentQuestion =
    filteredQuestions[currentQuestionIndex] ?? filteredQuestions[0] ?? activePack?.questions[0];

  const handleSelectPack = useCallback((packId: string) => {
    setSelectedPackId(packId);
    setSelectedTopic('ALL');
  }, []);

  const handleSelectPackAndTopic = useCallback((packId: string, topic: string) => {
    setSelectedPackId(packId);
    setSelectedTopic(topic || 'ALL');
  }, []);

  const handleLoadRemoteEntry = useCallback(async (entry: CatalogEntry): Promise<QuizPack | null> => {
    const safeUrl = sanitizeExternalUrl(entry.url);
    if (!safeUrl) {
      setCatalogLoadError('Invalid chapter URL.');
      return null;
    }
    setCatalogLoadingId(entry.id);
    setCatalogLoadError(null);
    try {
      const res = await fetch(safeUrl);
      if (!res.ok) {
        setCatalogLoadError(`Failed to load "${entry.exercise}" (${res.status}).`);
        return null;
      }
      const text = await res.text();
      const parsed = parseAndValidateQuizJson(text, {
        idOverride: entry.packId || entry.id,
        source: 'builtin',
      });
      if (!parsed.pack) {
        setCatalogLoadError(parsed.error || 'Could not parse chapter JSON.');
        return null;
      }
      const enrichedPack: QuizPack = {
        ...parsed.pack,
        subject: parsed.pack.subject ?? entry.subject,
        book: parsed.pack.book ?? entry.book,
        chapter: parsed.pack.chapter ?? entry.chapter,
        exercise: parsed.pack.exercise ?? entry.exercise,
      };
      setPreloadedPacks((prev) => {
        const exists = prev.some((p) => p.id === enrichedPack.id);
        return exists ? prev.map((p) => (p.id === enrichedPack.id ? enrichedPack : p)) : [...prev, enrichedPack];
      });
      return enrichedPack;
    } catch {
      setCatalogLoadError('Network error while loading this chapter. Ensure CORS is enabled on Quizzy.');
      return null;
    } finally {
      setCatalogLoadingId(null);
    }
  }, []);

  const updateProgress = useCallback((updater: (prev: PlayerProgress) => PlayerProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  const handleSelectHero = useCallback(
    (heroId: string) => {
      updateProgress((p) => ({ ...p, selectedHeroId: heroId }));
    },
    [updateProgress]
  );

  const handleSelectLevel = useCallback(
    (level: number) => {
      const clamped = Math.max(1, level);
      setSelectedLevelByMode((prev) => ({ ...prev, [gameMode]: clamped }));
      if (gameMode === 'boss') {
        const tierBoss = BOSSES[getBossForLevel(clamped)] ?? BOSSES[0];
        setSelectedBossId(tierBoss.id);
      }
    },
    [gameMode]
  );

  const handleToggleMute = useCallback(() => {
    soundEngine.setMuted(!progress.muted);
    updateProgress((p) => ({ ...p, muted: !p.muted }));
  }, [progress.muted, updateProgress]);

  const startBattle = useCallback(
    (bossOverrideId?: string, packOverride?: QuizPack, levelOverride?: number) => {
      const pack = packOverride ?? activePack;
      if (!pack || pack.questions.length === 0) return;

      const targetLevel = Math.max(1, levelOverride ?? activeLevel);
      const levelCfg = getLevelConfig(gameMode, targetLevel);

      const boss = bossOverrideId
        ? BOSSES.find((b) => b.id === bossOverrideId) ?? activeBoss
        : activeBoss;

      if (packOverride) {
        setSelectedPackId(packOverride.id);
        setSelectedTopic('ALL');
      }
      if (bossOverrideId) setSelectedBossId(boss.id);
      if (levelOverride !== undefined) {
        setSelectedLevelByMode((prev) => ({ ...prev, [gameMode]: targetLevel }));
      }

      const questionsForBattle = packOverride ? packOverride.questions : filteredQuestions;
      if (questionsForBattle.length === 0) return;
      const scaledBossHp = Math.round(boss.maxHp * (levelCfg.bossHpMultiplier ?? 1));

      setDeckOrder(buildLevelOrderedDeck(questionsForBattle, targetLevel));
      setDeckCursor(0);
      setHeroHp(activeHero.maxHp);
      setHeroShield(0);
      setBossHp(scaledBossHp);
      setBossShield(0);
      setBossNextIntent('attack');
      setRangeLives(levelCfg.livesCount);
      setRangeCleared(0);
      setRangeShotTrigger(null);
      setVaultStrikes(levelCfg.livesCount);
      setVaultCracked(0);
      setVaultPullTrigger(null);
      setDefuseIntegrity(levelCfg.livesCount);
      setDefuseCleared(0);
      setDefuseCutTrigger(null);
      setForgeIntegrity(levelCfg.livesCount);
      setForgeCleared(0);
      setForgeStrikeTrigger(null);
      setSnakesBoard(generateSnakesBoard(levelCfg.snakesBoardSize ?? 6, targetLevel));
      setSnakesPlayerTile(1);
      setSnakesRivalTile(1);
      setSnakesPendingSurprise(null);
      setSnakesRivalFrozen(false);
      setSnakesResolution(null);
      setBrewStability(levelCfg.livesCount);
      setBrewDistilled(0);
      setBrewPourTrigger(null);
      setSliceBlades(levelCfg.livesCount);
      setSliceCleared(0);
      setSliceTrigger(null);
      setDashHull(levelCfg.livesCount);
      setDashCleared(0);
      setDashTrigger(null);
      setSiegeGate(levelCfg.livesCount);
      setSiegeCleared(0);
      setSiegeFireTrigger(null);
      setStreak(0);
      setSelectedMove('strike');
      setPhase('answering');
      setSelectedKey(null);
      setLastOutcome(null);
      setTurnNumber(1);
      setTurnSecondsLeft(speedTimerEnabled ? SPEED_BONUS_SECONDS : null);
      setRunStats(EMPTY_STATS);
      setLastStarsEarned(3);
      setLastUnlocks([]);
      setLightboxConfig(null);
      setExplainOpen(false);
      setGameState('PLAYING');
      soundEngine.playSelect();
    },
    [activePack, activeLevel, gameMode, filteredQuestions, activeBoss, activeHero.maxHp, speedTimerEnabled]
  );

  // Speed bonus countdown (purely additive bonus — never forces a wrong answer)
  useEffect(() => {
    if (gameState !== 'PLAYING' || phase !== 'answering' || !speedTimerEnabled || zoomOpen || explainOpen) {
      return;
    }
    if (turnSecondsLeft === null || turnSecondsLeft <= 0) return;
    const id = window.setTimeout(() => {
      setTurnSecondsLeft((s) => (s === null ? null : Math.max(0, s - 1)));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [gameState, phase, speedTimerEnabled, turnSecondsLeft, zoomOpen, explainOpen]);

  const handleSliceBombHazard = useCallback(() => {
    if (gameState !== 'PLAYING' || gameMode !== 'slice' || phase !== 'answering') return;
    soundEngine.playFruitSplash(false);
    const nextBlades = Math.max(0, sliceBlades - 1);
    const snapScore = runStatsRef.current.score;
    const snapStreak = runStatsRef.current.bestStreak;
    setStreak(0);
    setSliceBlades(nextBlades);
    setRunStats((rs) => ({
      ...rs,
      wrongCount: rs.wrongCount + 1,
    }));
    if (nextBlades <= 0) {
      soundEngine.playDefeat();
      updateProgress((p) => ({
        ...p,
        sliceBestScore: Math.max(p.sliceBestScore ?? 0, snapScore),
        bestStreak: Math.max(p.bestStreak, snapStreak),
      }));
      setGameState('DEFEAT');
    }
  }, [gameState, gameMode, phase, sliceBlades, updateProgress]);

  const handleAnswer = useCallback(
    (key: AnswerKey, fromCanvas = false) => {
      if (gameState !== 'PLAYING' || phase !== 'answering' || !currentQuestion) return;

      const isCorrect = key === currentQuestion.correctKey;
      const speedBonus = Boolean(speedTimerEnabled && turnSecondsLeft !== null && turnSecondsLeft > 0);
      const diffBonus =
        currentQuestion.difficulty === 'hard'
          ? 8
          : currentQuestion.difficulty === 'medium'
            ? 3
            : 0;
      const levelGoal = activeLevelConfig.goalCount;

      if (gameMode === 'range') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextCleared = isCorrect ? rangeCleared + 1 : rangeCleared;
        const nextLives = isCorrect ? rangeLives : Math.max(0, rangeLives - 1);
        const scoreDelta = isCorrect
          ? Math.round((120 + diffBonus * 10 + nextStreak * 25 + (speedBonus ? 40 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setRangeShotTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setRangeCleared(nextCleared);
        setRangeLives(nextLives);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextCleared >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'vault') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextCracked = isCorrect ? vaultCracked + 1 : vaultCracked;
        const nextStrikes = isCorrect ? vaultStrikes : Math.max(0, vaultStrikes - 1);
        const scoreDelta = isCorrect
          ? Math.round((140 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setVaultPullTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setVaultCracked(nextCracked);
        setVaultStrikes(nextStrikes);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextCracked >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'defuse') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextDefused = isCorrect ? defuseCleared + 1 : defuseCleared;
        const nextIntegrity = isCorrect ? defuseIntegrity : Math.max(0, defuseIntegrity - 1);
        const scoreDelta = isCorrect
          ? Math.round((145 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setDefuseCutTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setDefuseCleared(nextDefused);
        setDefuseIntegrity(nextIntegrity);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextDefused >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'forge') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextForged = isCorrect ? forgeCleared + 1 : forgeCleared;
        const nextIntegrity = isCorrect ? forgeIntegrity : Math.max(0, forgeIntegrity - 1);
        const scoreDelta = isCorrect
          ? Math.round((150 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setForgeStrikeTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setForgeCleared(nextForged);
        setForgeIntegrity(nextIntegrity);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextForged >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'brew') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextBrewed = isCorrect ? brewDistilled + 1 : brewDistilled;
        let nextStability = isCorrect ? brewStability : Math.max(0, brewStability - 1);
        let healedAmount = 0;
        if (isCorrect && activeLevel >= 6 && nextStreak > 0 && nextStreak % 3 === 0) {
          const restored = Math.min(activeLevelConfig.livesCount, brewStability + 1);
          healedAmount = restored - brewStability;
          nextStability = restored;
        }
        const scoreDelta = isCorrect
          ? Math.round((150 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount,
          shieldGained: 0,
          speedBonus,
        };

        setBrewPourTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setBrewDistilled(nextBrewed);
        setBrewStability(nextStability);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextBrewed >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'slice') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextSliced = isCorrect ? sliceCleared + 1 : sliceCleared;
        const nextBlades = isCorrect ? sliceBlades : Math.max(0, sliceBlades - 1);
        const scoreDelta = isCorrect
          ? Math.round((150 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setSliceTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setSliceCleared(nextSliced);
        setSliceBlades(nextBlades);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextSliced >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'dash') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextDashed = isCorrect ? dashCleared + 1 : dashCleared;
        const nextHull = isCorrect ? dashHull : Math.max(0, dashHull - 1);
        const scoreDelta = isCorrect
          ? Math.round((150 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setDashTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setDashCleared(nextDashed);
        setDashHull(nextHull);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextDashed >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'siege') {
        const nextStreak = isCorrect ? streak + 1 : 0;
        const nextWaves = isCorrect ? siegeCleared + 1 : siegeCleared;
        const nextGate = isCorrect ? siegeGate : Math.max(0, siegeGate - 1);
        const scoreDelta = isCorrect
          ? Math.round((155 + diffBonus * 10 + nextStreak * 30 + (speedBonus ? 45 : 0)) * dailyScoreMult)
          : 0;

        eventCounterRef.current += 1;
        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setSiegeFireTrigger({ id: eventCounterRef.current, key, fromCanvas });
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setSiegeCleared(nextWaves);
        setSiegeGate(nextGate);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextWaves >= levelGoal,
        }));
        return;
      }

      if (gameMode === 'snakes') {
        const totalTiles = snakesBoard.totalTiles;
        const nextStreak = isCorrect ? streak + 1 : 0;
        let nextBoard = snakesBoard;
        let nextPlayerTile = snakesPlayerTile;
        let nextPendingSurprise: number | null = null;
        let nextRivalFrozen = snakesRivalFrozen;
        let playerRoll = 0;
        let playerSteppedTo = snakesPlayerTile;
        let playerLink = undefined as SnakesTurnResolution['playerLink'];
        let landedOnSurpriseTile: number | null = null;
        let surpriseOutcome: 'ladder' | 'snake' | undefined;
        let triggeredSpecial: 'boost' | 'freeze' | undefined;
        let scoreDelta = 0;
        const wasSurpriseCheck = snakesPendingSurprise !== null;

        if (wasSurpriseCheck && snakesPendingSurprise !== null) {
          surpriseOutcome = isCorrect ? 'ladder' : 'snake';
          const targetTile = pickSurpriseTarget(snakesBoard, snakesPendingSurprise, surpriseOutcome);
          const morphedLink = {
            id: `surprise-${snakesPendingSurprise}`,
            kind: surpriseOutcome,
            from: snakesPendingSurprise,
            to: targetTile,
            variant: 'surprise' as const,
          };
          nextBoard = {
            ...snakesBoard,
            links: [...snakesBoard.links, morphedLink],
            surprises: snakesBoard.surprises.map((s) =>
              s.tile === snakesPendingSurprise
                ? { ...s, status: surpriseOutcome!, targetTile }
                : s
            ),
          };
          playerLink = morphedLink;
          playerSteppedTo = snakesPendingSurprise;
          nextPlayerTile = targetTile;
          if (isCorrect) {
            scoreDelta = Math.round(
              (150 + diffBonus * 10 + nextStreak * 25 + (speedBonus ? 40 : 0)) * dailyScoreMult
            );
          }
        } else if (isCorrect) {
          playerRoll = 1 + Math.floor(Math.random() * 6);
          playerSteppedTo = Math.min(totalTiles, snakesPlayerTile + playerRoll);
          const hitLink = snakesBoard.links.find((l) => l.from === playerSteppedTo);
          const hitSurprise = snakesBoard.surprises.find(
            (s) => s.tile === playerSteppedTo && s.status === 'unopened'
          );
          const hitSpecial = snakesBoard.specialTiles?.find(
            (sp) => sp.tile === playerSteppedTo && !sp.triggered
          );

          if (hitLink) {
            playerLink = hitLink;
            nextPlayerTile = hitLink.to;
          } else if (hitSurprise) {
            nextPlayerTile = playerSteppedTo;
            nextPendingSurprise = hitSurprise.tile;
            landedOnSurpriseTile = hitSurprise.tile;
          } else if (hitSpecial) {
            triggeredSpecial = hitSpecial.kind;
            nextBoard = {
              ...snakesBoard,
              specialTiles: snakesBoard.specialTiles?.map((sp) =>
                sp.tile === hitSpecial.tile ? { ...sp, triggered: true } : sp
              ),
            };
            if (hitSpecial.kind === 'boost') {
              nextPlayerTile = Math.min(totalTiles, playerSteppedTo + 3);
            } else {
              nextPlayerTile = playerSteppedTo;
              nextRivalFrozen = true;
            }
          } else {
            nextPlayerTile = playerSteppedTo;
          }

          scoreDelta = Math.round(
            (110 + playerRoll * 10 + diffBonus * 10 + nextStreak * 20 + (speedBonus ? 40 : 0)) *
              dailyScoreMult
          );
        }

        const rivalEligible =
          nextPlayerTile < totalTiles && nextPendingSurprise === null;
        let rivalTookTurn = false;
        let rivalSkippedByFreeze = false;
        let rivalRoll = 0;
        let rivalSteppedTo = snakesRivalTile;
        let rivalLink = undefined as SnakesTurnResolution['rivalLink'];
        let nextRivalTile = snakesRivalTile;

        if (rivalEligible) {
          if (nextRivalFrozen) {
            rivalSkippedByFreeze = true;
            nextRivalFrozen = false;
          } else {
            rivalTookTurn = true;
            rivalRoll = 1 + Math.floor(Math.random() * 6);
            if (activeLevel >= 8 && Math.random() < Math.min(0.45, (activeLevel - 7) * 0.08)) {
              rivalRoll = Math.min(activeLevel >= 10 ? 7 : 6, rivalRoll + 1);
            }
            rivalSteppedTo = Math.min(totalTiles, snakesRivalTile + rivalRoll);
            const rHitLink = nextBoard.links.find((l) => l.from === rivalSteppedTo);
            if (rHitLink) {
              rivalLink = rHitLink;
              nextRivalTile = rHitLink.to;
            } else {
              nextRivalTile = rivalSteppedTo;
            }
          }
        }

        eventCounterRef.current += 1;
        const resolution: SnakesTurnResolution = {
          id: eventCounterRef.current,
          wasSurpriseCheck,
          surpriseTile: snakesPendingSurprise ?? undefined,
          surpriseOutcome,
          isCorrect,
          playerRoll,
          playerFrom: snakesPlayerTile,
          playerSteppedTo,
          playerLink,
          playerFinal: nextPlayerTile,
          landedOnSurpriseTile,
          triggeredSpecial,
          rivalTookTurn,
          rivalSkippedByFreeze,
          rivalRoll,
          rivalFrom: snakesRivalTile,
          rivalSteppedTo,
          rivalLink,
          rivalFinal: nextRivalTile,
        };

        const outcome: BattleOutcomeEvent = {
          id: eventCounterRef.current,
          action: 'strike',
          selectedKey: key,
          isCorrect,
          streak: nextStreak,
          difficulty: currentQuestion.difficulty,
          playerDamageDealt: 0,
          bossDamageDealt: 0,
          blockedAmount: 0,
          healedAmount: 0,
          shieldGained: 0,
          speedBonus,
        };

        setSnakesBoard(nextBoard);
        setSnakesPlayerTile(nextPlayerTile);
        setSnakesRivalTile(nextRivalTile);
        setSnakesPendingSurprise(nextPendingSurprise);
        setSnakesRivalFrozen(nextRivalFrozen);
        setSnakesResolution(resolution);
        setSelectedKey(key);
        setPhase('resolved');
        setLastOutcome(outcome);
        setStreak(nextStreak);
        setRunStats((prev) => ({
          score: prev.score + scoreDelta,
          turns: prev.turns + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          damageDealt: prev.damageDealt,
          damageTaken: prev.damageTaken,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bossDefeated: nextPlayerTile >= totalTiles,
        }));
        return;
      }

      // --- BOSS DUEL (3D TEKKEN STAGE) ---
      let playerDamageDealt = 0;
      let playerDamageBlockedByBoss = 0;
      let bossDamageDealt = 0;
      let bossShieldGained = 0;
      let blockedAmount = 0;
      let healedAmount = 0;
      let shieldGained = 0;
      let parryReflected = 0;
      let nextStreak = streak;
      let nextHeroHp = heroHp;
      let nextHeroShield = heroShield;
      let nextBossHp = bossHp;
      let nextBossShield = bossShield;
      let scoreDelta = 0;

      const skillMeta = BATTLE_SKILLS.find((s) => s.id === selectedMove);
      const effectiveUnlock = Math.max(activeLevel, unlockedBossLevel);
      const skillAllowed = skillMeta ? skillMeta.unlockLevel <= effectiveUnlock : true;
      const chargeMissing = Boolean(skillMeta?.requiresFullCharge && streak < 3);
      const activeAction: BattleMove = !skillAllowed || chargeMissing ? 'strike' : selectedMove;

      if (isCorrect) {
        nextStreak = streak + 1;
        scoreDelta = Math.round(
          (105 + diffBonus * 10 + nextStreak * 20 + (speedBonus ? 40 : 0)) * dailyScoreMult
        );

        if (activeAction === 'special' || activeAction === 'finisher' || activeAction === 'strike' || activeAction === 'cleave') {
          const isFinisher = activeAction === 'finisher';
          const isSpecial = activeAction === 'special';
          const isCleave = activeAction === 'cleave';
          const baseDmg = isFinisher
            ? 74 + diffBonus * 2 + (speedBonus ? 10 : 0)
            : isSpecial
              ? 58 + diffBonus * 2 + (speedBonus ? 8 : 0)
              : isCleave
                ? 34 + diffBonus + Math.min(8, streak * 2) + (speedBonus ? 6 : 0)
                : 26 + diffBonus + Math.min(8, streak * 2) + (speedBonus ? 5 : 0);
          const rawDmg = Math.round(baseDmg * activeHero.damageMultiplier);

          if (isFinisher) {
            playerDamageBlockedByBoss = 0;
            playerDamageDealt = rawDmg;
          } else {
            playerDamageBlockedByBoss = Math.min(nextBossShield, rawDmg);
            playerDamageDealt = Math.max(0, rawDmg - playerDamageBlockedByBoss);
            nextBossShield = Math.max(0, nextBossShield - playerDamageBlockedByBoss);
          }

          nextBossHp = Math.max(0, bossHp - playerDamageDealt);

          if (isCleave && playerDamageDealt > 0) {
            const drain = Math.min(activeHero.maxHp - nextHeroHp, Math.max(4, Math.round(playerDamageDealt * 0.35)));
            healedAmount = drain;
            nextHeroHp = Math.min(activeHero.maxHp, nextHeroHp + drain);
          }

          if (isSpecial || isFinisher) {
            nextStreak = 0;
            soundEngine.playSpecial();
          } else {
            soundEngine.playStrike();
          }
        } else if (activeAction === 'shield' || activeAction === 'aegis' || activeAction === 'parry') {
          const baseShield =
            activeAction === 'aegis' ? 36 : activeAction === 'parry' ? 26 : 24;
          const cap = activeAction === 'aegis' ? 90 : 75;
          shieldGained = baseShield + activeHero.shieldBonus + Math.floor(diffBonus * 0.5);
          nextHeroShield = Math.min(cap, heroShield + shieldGained);
          soundEngine.playShield();
        } else if (activeAction === 'heal') {
          healedAmount = Math.min(
            activeHero.maxHp - heroHp,
            26 + Math.floor(diffBonus * 0.6)
          );
          nextHeroHp = Math.min(activeHero.maxHp, heroHp + Math.max(1, healedAmount));
          if (healedAmount === 0) {
            shieldGained = 12 + activeHero.shieldBonus;
            nextHeroShield = Math.min(75, heroShield + shieldGained);
          }
          soundEngine.playHeal();
        }
      } else {
        nextStreak = 0;
      }

      let bossAction: BossIntent | undefined;
      if (nextBossHp > 0) {
        bossAction = isCorrect ? bossNextIntent : 'attack';

        if (bossAction === 'defend') {
          bossShieldGained = 14 + Math.floor(diffBonus * 0.6) + Math.floor((activeLevel - 1) * 1.2);
          nextBossShield = Math.min(75, nextBossShield + bossShieldGained);
        } else {
          const baseIncoming =
            effectiveBoss.attackMin +
            Math.floor(Math.random() * (effectiveBoss.attackMax - effectiveBoss.attackMin + 1));
          const rightCounterMult = Math.min(0.92, 0.6 + (activeLevel - 1) * 0.03);
          const scaledIncoming = isCorrect
            ? Math.max(6, Math.round(baseIncoming * rightCounterMult))
            : baseIncoming;
          blockedAmount = Math.min(nextHeroShield, scaledIncoming);
          bossDamageDealt = Math.max(0, scaledIncoming - blockedAmount);
          nextHeroShield = Math.max(0, nextHeroShield - blockedAmount);
          nextHeroHp = Math.max(0, nextHeroHp - bossDamageDealt);

          if (isCorrect && activeAction === 'parry') {
            parryReflected = Math.max(
              12,
              Math.round(scaledIncoming * 0.72 * activeHero.damageMultiplier)
            );
            nextBossHp = Math.max(0, nextBossHp - parryReflected);
          }
        }
      }

      const nextIntent: BossIntent =
        nextBossShield > 0
          ? 'attack'
          : Math.random() < 0.36
            ? 'defend'
            : 'attack';

      eventCounterRef.current += 1;
      const outcome: BattleOutcomeEvent = {
        id: eventCounterRef.current,
        action: activeAction,
        selectedKey: key,
        isCorrect,
        streak: nextStreak,
        difficulty: currentQuestion.difficulty,
        playerDamageDealt,
        playerDamageBlockedByBoss,
        bossAction,
        bossDamageDealt,
        bossShieldGained,
        blockedAmount,
        healedAmount,
        shieldGained,
        parryReflected,
        speedBonus,
      };

      setSelectedKey(key);
      setPhase('resolved');
      setLastOutcome(outcome);
      setHeroHp(nextHeroHp);
      setHeroShield(nextHeroShield);
      setBossHp(nextBossHp);
      setBossShield(nextBossShield);
      setBossNextIntent(nextIntent);
      setStreak(nextStreak);

      if (
        activeAction === 'special' ||
        activeAction === 'finisher' ||
        (!isCorrect && (selectedMove === 'special' || selectedMove === 'finisher'))
      ) {
        setSelectedMove('strike');
      }

      setRunStats((prev) => ({
        score: prev.score + scoreDelta,
        turns: prev.turns + 1,
        correctCount: prev.correctCount + (isCorrect ? 1 : 0),
        wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
        damageDealt: prev.damageDealt + playerDamageDealt + parryReflected,
        damageTaken: prev.damageTaken + bossDamageDealt,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
        bossDefeated: nextBossHp <= 0,
      }));
    },
    [
      gameState,
      gameMode,
      phase,
      currentQuestion,
      speedTimerEnabled,
      turnSecondsLeft,
      activeLevel,
      activeLevelConfig,
      dailyScoreMult,
      streak,
      rangeCleared,
      rangeLives,
      vaultCracked,
      vaultStrikes,
      defuseCleared,
      defuseIntegrity,
      forgeCleared,
      forgeIntegrity,
      brewDistilled,
      brewStability,
      sliceCleared,
      sliceBlades,
      dashCleared,
      dashHull,
      siegeCleared,
      siegeGate,
      snakesBoard,
      snakesPlayerTile,
      snakesRivalTile,
      snakesPendingSurprise,
      snakesRivalFrozen,
      heroHp,
      heroShield,
      bossHp,
      bossShield,
      bossNextIntent,
      selectedMove,
      unlockedBossLevel,
      activeHero,
      effectiveBoss,
    ]
  );

  const recordModeVictory = useCallback(
    (mode: GameMode, clearedBossId?: string) => {
      const stars =
        runStats.wrongCount === 0 && (mode !== 'boss' || heroHp >= activeHero.maxHp * 0.6)
          ? 3
          : runStats.wrongCount <= 1
            ? 2
            : 1;

      const prevUnlocked = progress.unlockedLevelByMode?.[mode] ?? 1;
      const nextUnlocked = Math.max(prevUnlocked, activeLevel + 1);
      const newUnlocks: string[] = [];

      if (nextUnlocked > prevUnlocked) {
        newUnlocks.push(`Level ${nextUnlocked} unlocked!`);
        if (mode === 'boss') {
          for (const h of HEROES) {
            if (h.unlockLevel === nextUnlocked) {
              newUnlocks.push(`Fighter: ${h.name} (${h.title})`);
            }
          }
          for (const s of BATTLE_SKILLS) {
            if (s.unlockLevel === nextUnlocked) {
              newUnlocks.push(`Skill: ${s.label} (${s.hotkey})`);
            }
          }
          for (const b of BOSSES) {
            if (b.unlockLevel === nextUnlocked) {
              newUnlocks.push(`Boss Challenger: ${b.name}`);
            }
          }
        }
      }

      setLastStarsEarned(stars);
      setLastUnlocks(newUnlocks);

      const today = getTodayDateKey();
      const yesterday = getYesterdayDateKey(today);

      updateProgress((prev) => {
        const prevDailyStreak = prev.dailyStreak ?? 0;
        const nextDailyStreak =
          prev.lastPlayedDate === today
            ? Math.max(1, prevDailyStreak)
            : prev.lastPlayedDate === yesterday
              ? prevDailyStreak + 1
              : 1;

        const prevModeStars = prev.levelStarsByMode?.[mode] ?? {};
        const prevLevelStars = prevModeStars[activeLevel] ?? 0;
        const nextModeStars = {
          ...prevModeStars,
          [activeLevel]: Math.max(prevLevelStars, stars),
        };

        const prevMastered = prev.masteredModes ?? [];
        const nextMastered =
          activeLevel >= MILESTONE_LEVEL_INTERVAL && !prevMastered.includes(mode)
            ? [...prevMastered, mode]
            : prevMastered;

        const prevClearedQ = prev.questionsClearedByMode?.[mode] ?? 0;
        const nextQuestionsCleared = {
          ...(prev.questionsClearedByMode ?? {}),
          [mode]: prevClearedQ + runStats.correctCount,
        };

        const scorePatch: Partial<PlayerProgress> =
          mode === 'range'
            ? { rangeBestScore: Math.max(prev.rangeBestScore ?? 0, runStats.score) }
            : mode === 'vault'
              ? { vaultBestScore: Math.max(prev.vaultBestScore ?? 0, runStats.score) }
              : mode === 'defuse'
                ? { defuseBestScore: Math.max(prev.defuseBestScore ?? 0, runStats.score) }
                : mode === 'forge'
                  ? { forgeBestScore: Math.max(prev.forgeBestScore ?? 0, runStats.score) }
                  : mode === 'snakes'
                    ? { snakesBestScore: Math.max(prev.snakesBestScore ?? 0, runStats.score) }
                    : mode === 'brew'
                      ? { brewBestScore: Math.max(prev.brewBestScore ?? 0, runStats.score) }
                      : mode === 'slice'
                        ? { sliceBestScore: Math.max(prev.sliceBestScore ?? 0, runStats.score) }
                        : mode === 'dash'
                          ? { dashBestScore: Math.max(prev.dashBestScore ?? 0, runStats.score) }
                          : mode === 'siege'
                            ? { siegeBestScore: Math.max(prev.siegeBestScore ?? 0, runStats.score) }
                            : {
                            bestScore: Math.max(prev.bestScore, runStats.score),
                            totalVictories: prev.totalVictories + 1,
                            clearedBossIds:
                              clearedBossId && !prev.clearedBossIds.includes(clearedBossId)
                                ? [...prev.clearedBossIds, clearedBossId]
                                : prev.clearedBossIds,
                          };

        return {
          ...prev,
          ...scorePatch,
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
          unlockedLevelByMode: {
            ...(prev.unlockedLevelByMode ?? {}),
            [mode]: Math.max(prev.unlockedLevelByMode?.[mode] ?? 1, nextUnlocked),
          },
          levelStarsByMode: {
            ...(prev.levelStarsByMode ?? {}),
            [mode]: nextModeStars,
          },
          masteredModes: nextMastered,
          questionsClearedByMode: nextQuestionsCleared,
          dailyStreak: nextDailyStreak,
          lastPlayedDate: today,
          dailyCompletedDate: isDailyTrialRun ? today : prev.dailyCompletedDate,
        };
      });
    },
    [
      runStats.wrongCount,
      runStats.score,
      runStats.bestStreak,
      runStats.correctCount,
      heroHp,
      activeHero.maxHp,
      progress.unlockedLevelByMode,
      activeLevel,
      updateProgress,
      isDailyTrialRun,
    ]
  );

  const handleNextTurn = useCallback(() => {
    if (phase !== 'resolved') return;
    const goal = activeLevelConfig.goalCount;

    if (gameMode === 'range') {
      if (rangeCleared >= goal) {
        soundEngine.playVictory();
        recordModeVictory('range');
        setGameState('VICTORY');
        return;
      }
      if (rangeLives <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          rangeBestScore: Math.max(prev.rangeBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'vault') {
      if (vaultCracked >= goal) {
        soundEngine.playVictory();
        recordModeVictory('vault');
        setGameState('VICTORY');
        return;
      }
      if (vaultStrikes <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          vaultBestScore: Math.max(prev.vaultBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'defuse') {
      if (defuseCleared >= goal) {
        soundEngine.playVictory();
        recordModeVictory('defuse');
        setGameState('VICTORY');
        return;
      }
      if (defuseIntegrity <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          defuseBestScore: Math.max(prev.defuseBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'forge') {
      if (forgeCleared >= goal) {
        soundEngine.playVictory();
        recordModeVictory('forge');
        setGameState('VICTORY');
        return;
      }
      if (forgeIntegrity <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          forgeBestScore: Math.max(prev.forgeBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'snakes') {
      if (snakesPlayerTile >= snakesBoard.totalTiles) {
        soundEngine.playVictory();
        recordModeVictory('snakes');
        setGameState('VICTORY');
        return;
      }
      if (snakesRivalTile >= snakesBoard.totalTiles) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          snakesBestScore: Math.max(prev.snakesBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'brew') {
      if (brewDistilled >= goal) {
        soundEngine.playVictory();
        recordModeVictory('brew');
        setGameState('VICTORY');
        return;
      }
      if (brewStability <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          brewBestScore: Math.max(prev.brewBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'slice') {
      if (sliceCleared >= goal) {
        soundEngine.playVictory();
        recordModeVictory('slice');
        setGameState('VICTORY');
        return;
      }
      if (sliceBlades <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          sliceBestScore: Math.max(prev.sliceBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'dash') {
      if (dashCleared >= goal) {
        soundEngine.playVictory();
        recordModeVictory('dash');
        setGameState('VICTORY');
        return;
      }
      if (dashHull <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          dashBestScore: Math.max(prev.dashBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else if (gameMode === 'siege') {
      if (siegeCleared >= goal) {
        soundEngine.playVictory();
        recordModeVictory('siege');
        setGameState('VICTORY');
        return;
      }
      if (siegeGate <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          siegeBestScore: Math.max(prev.siegeBestScore ?? 0, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    } else {
      if (bossHp <= 0) {
        soundEngine.playVictory();
        recordModeVictory('boss', activeBoss.id);
        setGameState('VICTORY');
        return;
      }

      if (heroHp <= 0) {
        soundEngine.playDefeat();
        updateProgress((prev) => ({
          ...prev,
          bestScore: Math.max(prev.bestScore, runStats.score),
          bestStreak: Math.max(prev.bestStreak, runStats.bestStreak),
        }));
        setGameState('DEFEAT');
        return;
      }
    }

    setDeckCursor((c) => {
      const next = c + 1;
      if (deckOrder.length > 0 && next >= deckOrder.length) {
        setDeckOrder(buildLevelOrderedDeck(filteredQuestions, activeLevel));
        return 0;
      }
      return next;
    });
    setTurnNumber((n) => n + 1);
    setPhase('answering');
    setSelectedKey(null);
    setTurnSecondsLeft(speedTimerEnabled ? SPEED_BONUS_SECONDS : null);
    if (gameMode === 'boss' && streak >= 3 && selectedMove === 'strike') {
      setSelectedMove('special');
    }
    soundEngine.playSelect();
  }, [
    phase,
    activeLevelConfig.goalCount,
    gameMode,
    rangeCleared,
    rangeLives,
    vaultCracked,
    vaultStrikes,
    defuseCleared,
    defuseIntegrity,
    forgeCleared,
    forgeIntegrity,
    brewDistilled,
    brewStability,
    sliceCleared,
    sliceBlades,
    dashCleared,
    dashHull,
    siegeCleared,
    siegeGate,
    snakesPlayerTile,
    snakesRivalTile,
    snakesBoard.totalTiles,
    bossHp,
    heroHp,
    activeBoss.id,
    recordModeVictory,
    runStats.score,
    runStats.bestStreak,
    updateProgress,
    deckOrder,
    filteredQuestions,
    activeLevel,
    speedTimerEnabled,
    streak,
    selectedMove,
  ]);

  const fetchDeepExplanation = useCallback(
    async (forceRetry = false) => {
      if (!currentQuestion) return;
      const cacheKey = `${currentQuestion.id}:${selectedKey ?? ''}`;
      if (!forceRetry && explanationCache[cacheKey]) {
        setExplainError(null);
        setExplainOpen(true);
        return;
      }

      setExplainOpen(true);
      setExplainLoading(true);
      setExplainError(null);

      try {
        // Convert bundled relative image path to data URL only if user uploaded a data URL;
        // otherwise send text context so server-side reasoning stays fast and reliable.
        const imageDataUrl =
          currentQuestion.imageUrl && currentQuestion.imageUrl.startsWith('data:image/')
            ? currentQuestion.imageUrl
            : undefined;

        const response = await fetch('/api/explain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt:
              currentQuestion.prompt ||
              'Full-image question card (question statement and options A–D shown inside the attached image)',
            passage: currentQuestion.passage,
            options: currentQuestion.options,
            selectedKey,
            correctKey: currentQuestion.correctKey,
            existingExplanation: currentQuestion.explanation,
            imageDataUrl,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'Could not retrieve explanation.');
        }

        setExplanationCache((prev) => ({ ...prev, [cacheKey]: data as DeepExplanation }));
      } catch (err) {
        setExplainError((err as Error).message || 'Unable to generate deep explanation.');
      } finally {
        setExplainLoading(false);
      }
    },
    [currentQuestion, selectedKey, explanationCache]
  );

  // Save/delete/move custom packs & infinite nested folders (IndexedDB primary)
  const handleAddCustomPack = useCallback((pack: QuizPack, folderId?: string | null) => {
    const now = Date.now();
    const enriched: QuizPack = {
      ...pack,
      folderId: folderId !== undefined ? folderId : pack.folderId ?? null,
      createdAt: pack.createdAt ?? now,
      updatedAt: now,
    };
    setCustomPacks((prev) => {
      const exists = prev.some((p) => p.id === enriched.id);
      const next = exists ? prev.map((p) => (p.id === enriched.id ? enriched : p)) : [enriched, ...prev];
      saveCustomPacks(next);
      return next;
    });
    void saveQuizToDb(enriched);
  }, []);

  const handleSaveStudioPack = useCallback(async (pack: QuizPack, folderId: string | null) => {
    const now = Date.now();
    const enriched: QuizPack = {
      ...pack,
      folderId: folderId ?? null,
      createdAt: pack.createdAt ?? now,
      updatedAt: now,
    };
    setCustomPacks((prev) => {
      const exists = prev.some((p) => p.id === enriched.id);
      const next = exists ? prev.map((p) => (p.id === enriched.id ? enriched : p)) : [enriched, ...prev];
      saveCustomPacks(next);
      return next;
    });
    await saveQuizToDb(enriched);
  }, []);

  const handleMovePack = useCallback(async (packId: string, folderId: string | null) => {
    const now = Date.now();
    let updated: QuizPack | null = null;
    setCustomPacks((prev) => {
      const next = prev.map((p) => {
        if (p.id !== packId) return p;
        updated = { ...p, folderId: folderId ?? null, updatedAt: now };
        return updated;
      });
      saveCustomPacks(next);
      return next;
    });
    if (updated) await saveQuizToDb(updated);
  }, []);

  const handleDeletePack = useCallback(
    (packId: string) => {
      setCustomPacks((prev) => {
        const next = prev.filter((p) => p.id !== packId);
        saveCustomPacks(next);
        return next;
      });
      void deleteQuizzesFromDb([packId]);
      if (selectedPackId === packId) {
        setSelectedPackId(preloadedPacks[0]?.id ?? '');
        setSelectedTopic('ALL');
      }
    },
    [selectedPackId, preloadedPacks]
  );

  const handleCreateFolder = useCallback(
    async (name: string, parentId: string | null) => {
      const res = createFolderRecord(name, parentId, folders);
      if (res.error || !res.folder) return { error: res.error };
      setFolders((prev) => [...prev, res.folder!]);
      await saveFolderToDb(res.folder);
      return { folder: res.folder };
    },
    [folders]
  );

  const handleRenameFolder = useCallback(
    async (folderId: string, newName: string) => {
      const res = renameFolderRecord(folders, folderId, newName);
      if (res.error) return { error: res.error };
      setFolders(res.folders);
      const changed = res.folders.find((f) => f.id === folderId);
      if (changed) await saveFolderToDb(changed);
      return {};
    },
    [folders]
  );

  const handleMoveFolder = useCallback(
    async (folderId: string, targetParentId: string | null) => {
      const res = moveFolderRecord(folders, folderId, targetParentId);
      if (res.error) return { error: res.error };
      setFolders(res.folders);
      const changed = res.folders.find((f) => f.id === folderId);
      if (changed) await saveFolderToDb(changed);
      return {};
    },
    [folders]
  );

  const handleDeleteFolder = useCallback(
    async (folderId: string, mode: 'move-to-parent' | 'delete-all') => {
      const res = deleteFolderCascade(folders, customPacks, folderId, mode);
      setFolders(res.folders);
      setCustomPacks(res.packs);
      saveCustomPacks(res.packs);
      if (mode === 'move-to-parent') {
        await deleteFoldersFromDb(res.removedFolderIds);
        await saveFoldersToDb(res.folders);
        await saveQuizzesToDb(res.packs);
      } else {
        await deleteFoldersFromDb(res.removedFolderIds);
        await deleteQuizzesFromDb(res.removedPackIds);
        if (res.removedPackIds.includes(selectedPackId)) {
          setSelectedPackId(preloadedPacks[0]?.id ?? '');
          setSelectedTopic('ALL');
        }
      }
    },
    [folders, customPacks, selectedPackId, preloadedPacks]
  );

  const handleRestoreBackup = useCallback(
    async (payload: FullBackupPayload, mode: 'merge' | 'replace') => {
      if (mode === 'replace') {
        setProgress(payload.progress);
        saveProgress(payload.progress);
        soundEngine.setMuted(payload.progress.muted);
        setFolders(payload.folders);
        setCustomPacks(payload.customPacks);
        saveCustomPacks(payload.customPacks);
        await replaceStudioInDb(payload.folders, payload.customPacks);
      } else {
        const merged = mergeBackupData(
          { progress, folders, customPacks },
          payload
        );
        setProgress(merged.progress);
        saveProgress(merged.progress);
        setFolders(merged.folders);
        setCustomPacks(merged.customPacks);
        saveCustomPacks(merged.customPacks);
        await replaceStudioInDb(merged.folders, merged.customPacks);
      }
    },
    [progress, folders, customPacks]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;

      const lower = e.key.toLowerCase();

      if (lower === 'm') {
        handleToggleMute();
        return;
      }

      if (importOpen || menuOpen || backupOpen || studioCatalogOpen) {
        if (e.key === 'Escape') {
          setImportOpen(false);
          setMenuOpen(false);
          setBackupOpen(false);
          setStudioCatalogOpen(false);
        }
        return;
      }

      if (gameState === 'TITLE_MENU') {
        return;
      }

      if (explainOpen) {
        if (e.key === 'Escape') setExplainOpen(false);
        return;
      }

      if (zoomOpen) {
        return; // Lightbox handles its own keys
      }

      if (e.key === 'Escape' || lower === 'p') {
        e.preventDefault();
        if (gameState === 'PLAYING') setGameState('PAUSED');
        else if (gameState === 'PAUSED') setGameState('PLAYING');
        return;
      }

      if (gameState !== 'PLAYING') return;

      if (lower === 'z' && currentQuestion && (currentQuestion.imageUrl || currentQuestion.svgDiagramId)) {
        e.preventDefault();
        setLightboxConfig({ mode: 'question' });
        return;
      }

      if (phase === 'answering') {
        const effectiveBossUnlock = Math.max(activeLevel, unlockedBossLevel);
        if (e.key === '1') handleAnswer('A');
        else if (e.key === '2') handleAnswer('B');
        else if (e.key === '3') handleAnswer('C');
        else if (e.key === '4') handleAnswer('D');
        else if (lower === 'q') setSelectedMove('strike');
        else if (lower === 'w') setSelectedMove('shield');
        else if (lower === 'e') setSelectedMove('heal');
        else if (lower === 'r' && streak >= 3) setSelectedMove('special');
        else if (lower === 't' && effectiveBossUnlock >= 2) setSelectedMove('parry');
        else if (lower === 'y' && effectiveBossUnlock >= 4) setSelectedMove('cleave');
        else if (lower === 'u' && effectiveBossUnlock >= 6) setSelectedMove('aegis');
        else if (lower === 'i' && effectiveBossUnlock >= 8 && streak >= 3) setSelectedMove('finisher');
      } else if (phase === 'resolved') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleNextTurn();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    phase,
    zoomOpen,
    importOpen,
    menuOpen,
    backupOpen,
    studioCatalogOpen,
    explainOpen,
    currentQuestion,
    streak,
    activeLevel,
    unlockedBossLevel,
    handleAnswer,
    handleNextTurn,
    handleToggleMute,
    startBattle,
  ]);

  // Expose machine-readable game state & mode on <body> for browser checks
  useEffect(() => {
    const isTitle = gameState === 'TITLE_MENU' || !currentQuestion || !activePack;
    document.body.dataset.state = isTitle
      ? 'title'
      : gameState === 'PLAYING'
        ? 'playing'
        : gameState === 'PAUSED'
          ? 'paused'
          : 'gameover';
    document.body.dataset.mode = gameMode;
  }, [gameState, gameMode, currentQuestion, activePack]);

  // ?autostart=1 (& optional ?mode=...) skips title screen straight into active play
  useEffect(() => {
    if (autostartDoneRef.current) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') !== '1') {
      autostartDoneRef.current = true;
      return;
    }
    if (samplesLoading) return;
    const pack = activePack ?? allPacks[0];
    if (!pack || pack.questions.length === 0) return;

    const validModes: GameMode[] = [
      'boss',
      'range',
      'vault',
      'defuse',
      'forge',
      'snakes',
      'brew',
      'slice',
      'dash',
      'siege',
    ];
    const requestedMode = params.get('mode') as GameMode | null;
    const targetMode: GameMode =
      requestedMode && validModes.includes(requestedMode) ? requestedMode : gameMode;

    autostartDoneRef.current = true;
    if (targetMode !== gameMode) {
      setGameMode(targetMode);
    }
    const lv = Math.max(1, selectedLevelByMode[targetMode] ?? progress.unlockedLevelByMode?.[targetMode] ?? 1);
    const levelCfg = getLevelConfig(targetMode, lv);
    const boss = activeBoss;
    const scaledBossHp = Math.round(boss.maxHp * (levelCfg.bossHpMultiplier ?? 1));
    setDeckOrder(buildLevelOrderedDeck(pack.questions, lv));
    setDeckCursor(0);
    setHeroHp(activeHero.maxHp);
    setHeroShield(0);
    setBossHp(scaledBossHp);
    setBossShield(0);
    setBossNextIntent('attack');
    setRangeLives(levelCfg.livesCount);
    setRangeCleared(0);
    setVaultStrikes(levelCfg.livesCount);
    setVaultCracked(0);
    setDefuseIntegrity(levelCfg.livesCount);
    setDefuseCleared(0);
    setForgeIntegrity(levelCfg.livesCount);
    setForgeCleared(0);
    setSnakesBoard(generateSnakesBoard(levelCfg.snakesBoardSize ?? 6, lv));
    setSnakesPlayerTile(1);
    setSnakesRivalTile(1);
    setSnakesPendingSurprise(null);
    setSnakesRivalFrozen(false);
    setSnakesResolution(null);
    setBrewStability(levelCfg.livesCount);
    setBrewDistilled(0);
    setSliceBlades(levelCfg.livesCount);
    setSliceCleared(0);
    setDashHull(levelCfg.livesCount);
    setDashCleared(0);
    setSiegeGate(levelCfg.livesCount);
    setSiegeCleared(0);
    setStreak(0);
    setSelectedMove('strike');
    setPhase('answering');
    setSelectedKey(null);
    setLastOutcome(null);
    setTurnNumber(1);
    setTurnSecondsLeft(speedTimerEnabled ? SPEED_BONUS_SECONDS : null);
    setRunStats(EMPTY_STATS);
    setGameState('PLAYING');
  }, [
    samplesLoading,
    activePack,
    allPacks,
    gameMode,
    selectedLevelByMode,
    progress.unlockedLevelByMode,
    activeBoss,
    activeHero.maxHp,
    speedTimerEnabled,
  ]);

  const activeExplanation = currentQuestion
    ? explanationCache[`${currentQuestion.id}:${selectedKey ?? ''}`] ?? null
    : null;

  return (
    <>
      {showPreloader && (
        <AssetPreloader
          imageUrls={PRELOAD_IMAGE_URLS}
          dataUrls={PRELOAD_DATA_URLS}
          onComplete={() => setShowPreloader(false)}
        />
      )}
      {gameState === 'TITLE_MENU' || !currentQuestion || !activePack ? (
        activeView === 'studio' ? (
          <QuizStudioPage
            key={`studio-${studioTab}`}
            initialTab={studioTab}
            folders={folders}
            customPacks={customPacks}
            usingIndexedDb={usingIndexedDb}
            onOpenMenu={() => setMenuOpen(true)}
            onBackToGames={() => setActiveView('games')}
            onOpenBackup={() => setBackupOpen(true)}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onMoveFolder={handleMoveFolder}
            onDeleteFolder={handleDeleteFolder}
            onSavePack={handleSaveStudioPack}
            onMovePack={handleMovePack}
            onDeletePack={async (id) => {
              handleDeletePack(id);
            }}
            onPlayPack={(pack) => {
              setActiveView('games');
              startBattle(selectedBossId, pack);
            }}
          />
        ) : (
          <TitleScreen
            gameMode={gameMode}
            onSelectGameMode={setGameMode}
            selectedLevel={activeLevel}
            onSelectLevel={handleSelectLevel}
            packs={allPacks}
            folders={folders}
            remoteCatalogEntries={remoteCatalogEntries}
            catalogLoading={catalogFetching}
            catalogLoadingId={catalogLoadingId}
            catalogLoadError={catalogLoadError}
            onRetryCatalog={handleRetryCatalog}
            selectedPackId={selectedPackId}
            onSelectPack={handleSelectPack}
            selectedTopic={selectedTopic}
            onSelectTopic={setSelectedTopic}
            onSelectPackAndTopic={handleSelectPackAndTopic}
            onLoadRemoteEntry={handleLoadRemoteEntry}
            returnUrl={returnUrl}
            bosses={BOSSES}
            selectedBossId={selectedBossId}
            onSelectBoss={setSelectedBossId}
            selectedHeroId={selectedHeroId}
            onSelectHero={handleSelectHero}
            speedTimerEnabled={speedTimerEnabled}
            onToggleSpeedTimer={() => setSpeedTimerEnabled((v) => !v)}
            progress={progress}
            onToggleMute={handleToggleMute}
            onStart={() => startBattle()}
            onOpenImport={() => setImportOpen(true)}
            onOpenStudio={() => {
              setStudioTab('create');
              setActiveView('studio');
            }}
            onOpenMenu={() => setMenuOpen(true)}
            resourcesLoading={samplesLoading}
            resourcesError={samplesError}
            onRetryResources={() => setSamplesRetryNonce((n) => n + 1)}
          />
        )
      ) : (
        <SplitPane
          minFirstWidth={440}
          minSecondWidth={360}
          minFirstHeight={195}
          minSecondHeight={210}
          first={
            gameMode === 'range' ? (
              <RelicRange
                level={activeLevel}
                turnNumber={turnNumber}
                targetGoal={activeLevelConfig.goalCount}
                clearedCount={rangeCleared}
                lives={rangeLives}
                maxLives={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                shotTrigger={rangeShotTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onHitTarget={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'vault' ? (
              <RelicVault
                level={activeLevel}
                turnNumber={turnNumber}
                lockGoal={activeLevelConfig.goalCount}
                crackedCount={vaultCracked}
                strikesLeft={vaultStrikes}
                maxStrikes={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                pullTrigger={vaultPullTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onPullKey={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'defuse' ? (
              <RelicDefuse
                level={activeLevel}
                turnNumber={turnNumber}
                wireGoal={activeLevelConfig.goalCount}
                defusedCount={defuseCleared}
                integrityLeft={defuseIntegrity}
                maxIntegrity={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                cutTrigger={defuseCutTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onCutWire={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'forge' ? (
              <RelicForge
                level={activeLevel}
                turnNumber={turnNumber}
                runeGoal={activeLevelConfig.goalCount}
                forgedCount={forgeCleared}
                integrityLeft={forgeIntegrity}
                maxIntegrity={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                strikeTrigger={forgeStrikeTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onStrikeRune={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'snakes' ? (
              <SerpentBoard
                level={activeLevel}
                board={snakesBoard}
                playerTile={snakesPlayerTile}
                rivalTile={snakesRivalTile}
                pendingSurpriseTile={snakesPendingSurprise}
                resolution={snakesResolution}
                phase={phase}
                score={runStats.score}
                streak={streak}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'brew' ? (
              <RelicBrew
                level={activeLevel}
                turnNumber={turnNumber}
                brewGoal={activeLevelConfig.goalCount}
                brewedCount={brewDistilled}
                stabilityLeft={brewStability}
                maxStability={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                pourTrigger={brewPourTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onPourVial={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'slice' ? (
              <RelicSlice
                level={activeLevel}
                turnNumber={turnNumber}
                sliceGoal={activeLevelConfig.goalCount}
                slicedCount={sliceCleared}
                bladesLeft={sliceBlades}
                maxBlades={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                sliceTrigger={sliceTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onSliceFruit={(key) => handleAnswer(key, true)}
                onHitHazard={handleSliceBombHazard}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'dash' ? (
              <RelicDash
                level={activeLevel}
                turnNumber={turnNumber}
                dashGoal={activeLevelConfig.goalCount}
                clearedCount={dashCleared}
                hullLeft={dashHull}
                maxHull={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                dashTrigger={dashTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onDashGate={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : gameMode === 'siege' ? (
              <CitadelSiege
                level={activeLevel}
                turnNumber={turnNumber}
                waveGoal={activeLevelConfig.goalCount}
                clearedCount={siegeCleared}
                gateLeft={siegeGate}
                maxGate={activeLevelConfig.livesCount}
                score={runStats.score}
                streak={streak}
                phase={phase}
                correctKey={currentQuestion.correctKey}
                selectedKey={selectedKey}
                fireTrigger={siegeFireTrigger}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                onFireTurret={(key) => handleAnswer(key, true)}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            ) : (
              <BattleArena
                level={activeLevel}
                hero={activeHero}
                boss={effectiveBoss}
                heroHp={heroHp}
                heroMaxHp={activeHero.maxHp}
                heroShield={heroShield}
                bossHp={bossHp}
                bossShield={bossShield}
                bossNextIntent={bossNextIntent}
                streak={streak}
                selectedMove={selectedMove}
                lastOutcome={lastOutcome}
                muted={progress.muted}
                onToggleMute={handleToggleMute}
                onPause={() => setGameState('PAUSED')}
                turnNumber={turnNumber}
                score={runStats.score}
                speedTimerEnabled={speedTimerEnabled}
                turnSecondsLeft={turnSecondsLeft}
              />
            )
          }
          second={
            <QuestionDesk
              gameMode={gameMode}
              level={activeLevel}
              unlockedBossLevel={unlockedBossLevel}
              question={currentQuestion}
              questionIndex={deckCursor % filteredQuestions.length}
              totalQuestions={filteredQuestions.length}
              packTitle={activePack.title}
              selectedMove={selectedMove}
              onSelectMove={setSelectedMove}
              streak={streak}
              heroHp={heroHp}
              heroMaxHp={activeHero.maxHp}
              phase={phase}
              selectedKey={selectedKey}
              lastOutcome={lastOutcome}
              onAnswer={(key) => handleAnswer(key, false)}
              onNext={handleNextTurn}
              onOpenZoom={() => setLightboxConfig({ mode: 'question' })}
              onOpenImageZoom={(payload) =>
                setLightboxConfig({ mode: 'custom', ...payload })
              }
              onOpenExplain={() => void fetchDeepExplanation(false)}
              snakesPendingSurpriseTile={snakesPendingSurprise}
              snakesResolution={snakesResolution}
              snakesPlayerTile={snakesPlayerTile}
              snakesRivalTile={snakesRivalTile}
              snakesTotalTiles={snakesBoard.totalTiles}
              canEndBoss={
                gameMode === 'range'
                  ? rangeCleared >= activeLevelConfig.goalCount || rangeLives <= 0
                  : gameMode === 'vault'
                    ? vaultCracked >= activeLevelConfig.goalCount || vaultStrikes <= 0
                    : gameMode === 'defuse'
                      ? defuseCleared >= activeLevelConfig.goalCount || defuseIntegrity <= 0
                      : gameMode === 'forge'
                        ? forgeCleared >= activeLevelConfig.goalCount || forgeIntegrity <= 0
                        : gameMode === 'snakes'
                          ? snakesPlayerTile >= snakesBoard.totalTiles ||
                            snakesRivalTile >= snakesBoard.totalTiles
                          : gameMode === 'brew'
                            ? brewDistilled >= activeLevelConfig.goalCount || brewStability <= 0
                            : gameMode === 'slice'
                              ? sliceCleared >= activeLevelConfig.goalCount || sliceBlades <= 0
                              : gameMode === 'dash'
                                ? dashCleared >= activeLevelConfig.goalCount || dashHull <= 0
                                : gameMode === 'siege'
                                  ? siegeCleared >= activeLevelConfig.goalCount || siegeGate <= 0
                                  : bossHp <= 0 || heroHp <= 0
              }
            />
          }
        />
      )}

      {/* Zoomable Diagram & Solution Image Lightbox */}
      {lightboxConfig && (
        <DiagramLightbox
          question={lightboxConfig.mode === 'question' ? currentQuestion : undefined}
          imageUrl={lightboxConfig.mode === 'custom' ? lightboxConfig.imageUrl : undefined}
          title={lightboxConfig.mode === 'custom' ? lightboxConfig.title : undefined}
          imageAlt={lightboxConfig.mode === 'custom' ? lightboxConfig.imageAlt : undefined}
          onClose={() => setLightboxConfig(null)}
        />
      )}

      {/* Deep Explanation Modal */}
      {explainOpen && (
        <ExplainModal
          question={currentQuestion}
          loading={explainLoading}
          error={explainError}
          explanation={activeExplanation}
          onRetry={() => void fetchDeepExplanation(true)}
          onClose={() => setExplainOpen(false)}
        />
      )}

      {/* JSON Import / Export Library */}
      {importOpen && (
        <ImportExportModal
          packs={allPacks}
          onImportPack={handleAddCustomPack}
          onDeletePack={handleDeletePack}
          onSelectPack={handleSelectPack}
          onClose={() => setImportOpen(false)}
        />
      )}

      {/* Slide-out Hamburger Navigation Drawer */}
      <MenuDrawer
        open={menuOpen}
        activeView={activeView}
        savedQuizCount={customPacks.length}
        folderCount={folders.length}
        muted={progress.muted}
        returnUrl={returnUrl}
        onClose={() => setMenuOpen(false)}
        onNavigateGames={() => {
          setGameState('TITLE_MENU');
          setActiveView('games');
        }}
        onNavigateStudio={(tab = 'create') => {
          setGameState('TITLE_MENU');
          setStudioTab(tab);
          setActiveView('studio');
        }}
        onOpenCatalog={() => setStudioCatalogOpen(true)}
        onOpenImport={() => setImportOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
        onToggleMute={handleToggleMute}
      />

      {/* Full Backup & Restore (IndexedDB Folders + Quizzes + Progress) */}
      {backupOpen && (
        <BackupRestoreModal
          progress={progress}
          folders={folders}
          customPacks={customPacks}
          usingIndexedDb={usingIndexedDb}
          onRestore={handleRestoreBackup}
          onClose={() => setBackupOpen(false)}
        />
      )}

      {/* Catalog Picker launched from Hamburger Menu */}
      {studioCatalogOpen && (
        <CatalogPickerModal
          packs={allPacks}
          folders={folders}
          remoteEntries={remoteCatalogEntries}
          catalogLoading={catalogFetching}
          selectedPackId={activePack?.id ?? ''}
          selectedTopic={selectedTopic}
          loadingEntryId={catalogLoadingId}
          loadError={catalogLoadError}
          onRetryCatalog={handleRetryCatalog}
          onSelectPackAndTopic={(packId, topic) => {
            handleSelectPackAndTopic(packId, topic);
            setActiveView('games');
          }}
          onLoadRemoteEntry={handleLoadRemoteEntry}
          onOpenImport={() => setImportOpen(true)}
          onClose={() => setStudioCatalogOpen(false)}
        />
      )}

      {/* Pause / Victory / Defeat Overlay */}
      {(gameState === 'PAUSED' || gameState === 'VICTORY' || gameState === 'DEFEAT') && (
        <OutcomeModal
          gameMode={gameMode}
          level={activeLevel}
          starsEarned={lastStarsEarned}
          unlocks={lastUnlocks}
          isGrandMastery={gameState === 'VICTORY' && activeLevel % MILESTONE_LEVEL_INTERVAL === 0}
          isDailyBonus={isDailyTrialRun}
          mode={gameState}
          boss={effectiveBoss}
          nextBoss={nextBoss}
          stats={runStats}
          onResume={() => setGameState('PLAYING')}
          onRestart={() => startBattle()}
          onNextLevel={() => {
            const nextLv = activeLevel + 1;
            handleSelectLevel(nextLv);
            const nextTierBossId =
              gameMode === 'boss'
                ? BOSSES[getBossForLevel(nextLv)]?.id ?? selectedBossId
                : undefined;
            startBattle(nextTierBossId, undefined, nextLv);
          }}
          onNextBoss={() => {
            if (nextBoss) startBattle(nextBoss.id);
          }}
          onReturnTitle={() => setGameState('TITLE_MENU')}
          returnUrl={returnUrl}
        />
      )}
    </>
  );
}
