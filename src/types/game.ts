export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'DEFEAT';

export type GameMode = 'boss' | 'range' | 'vault' | 'defuse' | 'forge' | 'snakes' | 'brew' | 'slice' | 'dash' | 'siege';

export type AnswerKey = 'A' | 'B' | 'C' | 'D';

export type BattleMove =
  | 'strike'
  | 'shield'
  | 'heal'
  | 'special'
  | 'parry'
  | 'cleave'
  | 'aegis'
  | 'finisher';

export type QuestionFormat = 'short' | 'passage' | 'diagram';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface QuizOption {
  key: AnswerKey;
  text: string;
}

export interface DiagramPin {
  key: AnswerKey;
  xPercent: number;
  yPercent: number;
}

export interface VideoSolution {
  url?: string;
  embedUrl?: string;
  title?: string;
  duration?: string;
}

export interface QuizQuestion {
  id: string;
  format: QuestionFormat;
  passage?: string;
  prompt: string;
  topic?: string;
  imageUrl?: string;
  imageAlt?: string;
  svgDiagramId?: 'circuit' | 'cell' | 'atmosphere' | 'tectonics';
  diagramPins?: DiagramPin[];
  options: QuizOption[];
  correctKey: AnswerKey;
  explanation?: string;
  explanationImageUrl?: string;
  video?: VideoSolution;
  difficulty: Difficulty;
}

export interface QuizFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface QuizPack {
  id: string;
  title: string;
  description: string;
  source: 'builtin' | 'imported' | 'generated';
  subject?: string;
  book?: string;
  chapter?: string;
  exercise?: string;
  folderId?: string | null;
  createdAt?: number;
  updatedAt?: number;
  topics?: string[];
  skippedCount?: number;
  questions: QuizQuestion[];
}

export interface FullBackupPayload {
  format: 'game-cafe-backup';
  version: 1;
  exportedAt: string;
  progress: PlayerProgress;
  folders: QuizFolder[];
  customPacks: QuizPack[];
}

export interface CatalogEntry {
  id: string;
  title: string;
  description?: string;
  subject: string;
  book: string;
  chapter: string;
  exercise: string;
  url?: string;
  questionCount?: number;
  topics?: string[];
  packId?: string;
  source: 'loaded' | 'remote';
}

export interface HeroConfig {
  id: string;
  name: string;
  title: string;
  unlockLevel: number;
  maxHp: number;
  damageMultiplier: number;
  shieldBonus: number;
  weaponType: 'broadsword' | 'dualsaber' | 'staff' | 'greatsword';
  primaryHex: string;
  accentHex: string;
  perkLabel: string;
  bio: string;
}

export interface SkillMeta {
  id: BattleMove;
  label: string;
  hotkey: string;
  hint: string;
  unlockLevel: number;
  requiresFullCharge?: boolean;
  description: string;
}

export interface BossConfig {
  id: string;
  name: string;
  title: string;
  imageUrl: string;
  maxHp: number;
  attackMin: number;
  attackMax: number;
  accentHex: string;
  attackName: string;
  introLine: string;
  element: 'fire' | 'earth' | 'astral' | 'storm' | 'obsidian';
  unlockLevel: number;
}

export type BossIntent = 'attack' | 'defend';

/**
 * Decoupled contract between Question Viewer (HTML/CSS) and Battle Engine (3D/FX Stage).
 */
export interface BattleOutcomeEvent {
  id: number;
  action: BattleMove;
  selectedKey: AnswerKey;
  isCorrect: boolean;
  streak: number;
  difficulty: Difficulty;
  playerDamageDealt: number;
  playerDamageBlockedByBoss?: number;
  bossAction?: BossIntent;
  bossDamageDealt: number;
  bossShieldGained?: number;
  blockedAmount: number;
  healedAmount: number;
  shieldGained: number;
  parryReflected?: number;
  speedBonus: boolean;
}

export interface FloatingNumber {
  id: number;
  target: 'hero' | 'boss';
  text: string;
  tone: 'damage' | 'critical' | 'heal' | 'shield' | 'block';
  offsetX: number;
}

export interface DeepExplanation {
  summary: string;
  stepByStep: string[];
  distractorNote: string;
  memoryAnchor: string;
}

export interface PlayerProgress {
  clearedBossIds: string[];
  bestScore: number;
  bestStreak: number;
  totalVictories: number;
  rangeBestScore?: number;
  vaultBestScore?: number;
  defuseBestScore?: number;
  forgeBestScore?: number;
  snakesBestScore?: number;
  brewBestScore?: number;
  sliceBestScore?: number;
  dashBestScore?: number;
  siegeBestScore?: number;
  unlockedLevelByMode?: Partial<Record<GameMode, number>>;
  levelStarsByMode?: Partial<Record<GameMode, Record<number, number>>>;
  masteredModes?: GameMode[];
  questionsClearedByMode?: Partial<Record<GameMode, number>>;
  selectedHeroId?: string;
  dailyStreak?: number;
  lastPlayedDate?: string;
  dailyCompletedDate?: string;
  muted: boolean;
}

export interface RunStats {
  score: number;
  turns: number;
  correctCount: number;
  wrongCount: number;
  damageDealt: number;
  damageTaken: number;
  bestStreak: number;
  bossDefeated: boolean;
}

export interface BoardLink {
  id: string;
  kind: 'ladder' | 'snake';
  from: number;
  to: number;
  variant: 'normal' | 'surprise';
}

export interface SurpriseTileState {
  tile: number;
  status: 'unopened' | 'ladder' | 'snake';
  targetTile?: number;
}

export interface BoardSpecialTile {
  tile: number;
  kind: 'boost' | 'freeze';
  triggered: boolean;
}

export interface SnakesBoardConfig {
  size: 6 | 8 | 10;
  totalTiles: number;
  links: BoardLink[];
  surprises: SurpriseTileState[];
  specialTiles?: BoardSpecialTile[];
}

export interface SnakesTurnResolution {
  id: number;
  wasSurpriseCheck: boolean;
  surpriseTile?: number;
  surpriseOutcome?: 'ladder' | 'snake';
  isCorrect: boolean;
  playerRoll: number;
  playerFrom: number;
  playerSteppedTo: number;
  playerLink?: BoardLink;
  playerFinal: number;
  landedOnSurpriseTile: number | null;
  triggeredSpecial?: 'boost' | 'freeze';
  rivalTookTurn: boolean;
  rivalSkippedByFreeze?: boolean;
  rivalRoll: number;
  rivalFrom: number;
  rivalSteppedTo: number;
  rivalLink?: BoardLink;
  rivalFinal: number;
}
