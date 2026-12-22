import { ArrowLeft, ArrowRight, Award, Home, Pause, RotateCcw, ShieldAlert, Sparkles, Star, Trophy } from 'lucide-react';
import { BossConfig, GameMode, GameState, RunStats } from '../types/game';
import { MILESTONE_LEVEL_INTERVAL, QUESTIONS_PER_LEVEL, getDifficultyTierLabel } from '../data/levelsData';

interface OutcomeModalProps {
  gameMode?: GameMode;
  level?: number;
  starsEarned?: number;
  unlocks?: string[];
  isGrandMastery?: boolean;
  isDailyBonus?: boolean;
  mode: Extract<GameState, 'PAUSED' | 'VICTORY' | 'DEFEAT'>;
  boss: BossConfig;
  nextBoss: BossConfig | null;
  stats: RunStats;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel?: () => void;
  onNextBoss: () => void;
  onReturnTitle: () => void;
  returnUrl?: string | null;
}

export function OutcomeModal({
  gameMode = 'boss',
  level = 1,
  starsEarned = 3,
  unlocks = [],
  isGrandMastery = false,
  isDailyBonus = false,
  mode,
  boss,
  nextBoss,
  stats,
  onResume,
  onRestart,
  onNextLevel,
  onNextBoss,
  onReturnTitle,
  returnUrl = null,
}: OutcomeModalProps) {
  const accuracy =
    stats.turns > 0 ? Math.round((stats.correctCount / stats.turns) * 100) : 0;

  const isRange = gameMode === 'range';
  const isVault = gameMode === 'vault';
  const isDefuse = gameMode === 'defuse';
  const isForge = gameMode === 'forge';
  const isSnakes = gameMode === 'snakes';
  const isBrew = gameMode === 'brew';
  const isSlice = gameMode === 'slice';
  const isDash = gameMode === 'dash';
  const isSiege = gameMode === 'siege';
  const isBoss =
    !isRange &&
    !isVault &&
    !isDefuse &&
    !isForge &&
    !isSnakes &&
    !isBrew &&
    !isSlice &&
    !isDash &&
    !isSiege;
  const hasNextLevel = mode === 'VICTORY' && Boolean(onNextLevel);
  const milestoneReached =
    mode === 'VICTORY' && (isGrandMastery || level % MILESTONE_LEVEL_INTERVAL === 0);
  const totalMilestoneQuestions = level * QUESTIONS_PER_LEVEL;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'PAUSED' ? 'Game paused' : mode === 'VICTORY' ? 'Victory' : 'Defeat'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto dark-scroll rounded-2xl bg-[#161b24] border border-white/14 text-[#f3efe6] shadow-2xl animate-modal-rise">
        <div
          className={`px-6 pt-6 pb-4 text-center space-y-2 border-b border-white/10 ${
            milestoneReached ? 'bg-gradient-to-b from-[#33260e]/90 to-[#161b24]' : ''
          }`}
        >
          <div className="flex justify-center">
            {milestoneReached ? (
              <div className="relative">
                <Award className="w-12 h-12 text-[#ffe588]" />
                <Sparkles className="w-5 h-5 text-[#5ee0a4] absolute -top-1 -right-2" />
              </div>
            ) : mode === 'VICTORY' ? (
              <Trophy className="w-10 h-10 text-[#f0b949]" />
            ) : mode === 'DEFEAT' ? (
              <ShieldAlert className="w-10 h-10 text-[#e05d58]" />
            ) : (
              <Pause className="w-9 h-9 text-[#f0b949]" />
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/8 text-[11px] font-mono-num text-[#f0b949]">
            <span>Level {level} · {getDifficultyTierLabel(level)}</span>
            {isDailyBonus && mode === 'VICTORY' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#5ee0a4]">+35% Daily Bonus</span>
              </>
            )}
          </div>

          <h2 className="font-display text-2xl font-bold tracking-wide text-[#f7f1e3]">
            {milestoneReached
              ? `Wow! ${level} Levels (${totalMilestoneQuestions}Q)!`
              : mode === 'VICTORY'
                ? isRange
                  ? `Level ${level} Range Cleared`
                  : isVault
                    ? `Level ${level} Vault Cracked`
                    : isDefuse
                      ? `Level ${level} Core Defused`
                      : isForge
                        ? `Level ${level} Relic Forged`
                        : isSnakes
                          ? `Level ${level} Shrine Reached`
                          : isBrew
                            ? `Level ${level} Elixir Distilled`
                            : isSlice
                              ? `Level ${level} Harvest Sliced`
                              : isDash
                                ? `Level ${level} Rails Cleared`
                                : isSiege
                                  ? `Level ${level} Siege Held`
                                  : `Level ${level} Victory`
                : mode === 'DEFEAT'
                  ? isRange
                    ? 'Out of Lives'
                    : isVault
                      ? 'Vault Sealed'
                      : isDefuse
                        ? 'Core Overloaded'
                        : isForge
                          ? 'Blade Shattered'
                          : isSnakes
                            ? 'Computer Reached Finish'
                            : isBrew
                              ? 'Cauldron Shattered'
                              : isSlice
                                ? 'Out of Blades'
                                : isDash
                                  ? 'Minecart Wrecked'
                                  : isSiege
                                    ? 'Citadel Gate Breached'
                                    : 'Defeated'
                  : isRange
                    ? 'Range Paused'
                    : isVault
                      ? 'Vault Paused'
                      : isDefuse
                        ? 'Defuse Paused'
                        : isForge
                          ? 'Forge Paused'
                          : isSnakes
                            ? 'Serpent Ascent Paused'
                            : isBrew
                              ? 'Apothecary Paused'
                              : isSlice
                                ? 'Dojo Paused'
                                : isDash
                                  ? 'Relic Dash Paused'
                                  : isSiege
                                    ? 'Citadel Siege Paused'
                                    : 'Battle Paused'}
          </h2>

          {/* Stars Row on Victory */}
          {mode === 'VICTORY' && (
            <div className="flex items-center justify-center gap-1.5 pt-0.5" aria-label={`${starsEarned} out of 3 stars`}>
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-6 h-6 ${
                    s <= starsEarned
                      ? 'text-[#f0b949] fill-[#f0b949] drop-shadow-[0_0_8px_rgba(240,185,73,0.45)]'
                      : 'text-white/18'
                  }`}
                />
              ))}
            </div>
          )}

          <p className="text-sm text-[#f3efe6]/75">
            {milestoneReached
              ? `Incredible! You cleared ${level} levels and conquered ${totalMilestoneQuestions} questions! Higher difficulty awaits in Level ${level + 1}.`
              : isRange
                ? mode === 'VICTORY'
                  ? 'Every relic pillar along the viaduct shattered cleanly.'
                  : mode === 'DEFEAT'
                    ? 'Take your time with the next deck and line up cleaner shots.'
                    : `Level ${level} Relic Range target challenge`
                : isVault
                  ? mode === 'VICTORY'
                    ? 'All ten brass tumblers slid back and the treasury swung wide open.'
                    : mode === 'DEFEAT'
                      ? 'Three alarm strikes locked the chamber shut. Study the key and try again.'
                      : `Level ${level} Relic Vault heist challenge`
                  : isDefuse
                    ? mode === 'VICTORY'
                      ? 'All ten arcane wires were snipped cleanly and the core went calm.'
                      : mode === 'DEFEAT'
                        ? 'Three short circuits overloaded the rig. Review the clue and try again.'
                        : `Level ${level} Relic Defuse wire-cutting challenge`
                    : isForge
                      ? mode === 'VICTORY'
                        ? 'Ten molten runes rang true and tempered a radiant Sunblade.'
                        : mode === 'DEFEAT'
                          ? 'Three slag cracks fractured the blade. Study the rune and forge anew.'
                          : `Level ${level} Relic Forge anvil-striking challenge`
                      : isSnakes
                        ? mode === 'VICTORY'
                          ? 'You climbed to the Shrine ahead of the Computer across a fresh temple board.'
                          : mode === 'DEFEAT'
                            ? 'The Computer reached the Shrine first. Play again for a fresh board.'
                            : `Level ${level} Serpent Ascent race`
                        : isBrew
                          ? mode === 'VICTORY'
                            ? 'Ten radiant elixirs shimmer inside the apothecary flask.'
                            : mode === 'DEFEAT'
                              ? 'Three toxic boilovers cracked the cauldron. Check the notes and brew again.'
                              : `Level ${level} Relic Brew apothecary challenge`
                          : isSlice
                            ? mode === 'VICTORY'
                              ? 'Ten rotating fruits split in crisp mid-air arcs across the dojo.'
                              : mode === 'DEFEAT'
                                ? 'Three dull cuts dulled your last blade. Review the clue and slice again.'
                                : `Level ${level} Fruit Cutter rotating-target challenge`
                            : isDash
                              ? mode === 'VICTORY'
                                ? 'Ten relic gates smashed wide open at full speed along the viaduct rails.'
                                : mode === 'DEFEAT'
                                  ? 'Three barricade crashes wrecked the minecart hull. Check the track clue and ride again.'
                                  : `Level ${level} 4-Lane Relic Dash rail challenge`
                              : isSiege
                                ? mode === 'VICTORY'
                                  ? 'All ten raiding waves shattered beneath your elemental citadel turrets.'
                                  : mode === 'DEFEAT'
                                    ? 'Three breaches shattered the crystal gate. Aim the right turret next siege!'
                                    : `Level ${level} Citadel Siege tower-defense challenge`
                                : mode === 'VICTORY'
                                  ? `${boss.name}, ${boss.title}, has fallen on the 3D viaduct stage.`
                                  : mode === 'DEFEAT'
                                    ? `${boss.name} held the viaduct. Adjust your strategy and strike again.`
                                    : `Facing ${boss.name}, ${boss.title}`}
          </p>

          {/* Newly Unlocked Rewards Callout */}
          {mode === 'VICTORY' && unlocks.length > 0 && (
            <div className="mt-2 rounded-xl bg-[#272010] border border-[#f0b949]/45 px-3.5 py-2.5 text-left space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#ffe59e] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-[#f0b949]" />
                <span>Unlocked</span>
              </div>
              <ul className="space-y-0.5 text-xs text-[#f7f1e3]">
                {unlocks.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 px-6 py-5 bg-[#12161e]">
          <div className="space-y-0.5">
            <div className="text-[11px] text-[#f3efe6]/55">Score</div>
            <div className="font-mono-num text-xl font-semibold text-[#f0b949]">{stats.score}</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[11px] text-[#f3efe6]/55">Accuracy</div>
            <div className="font-mono-num text-xl font-semibold text-[#f3efe6]">
              {accuracy}% <span className="text-xs text-[#f3efe6]/55">({stats.correctCount}/{stats.turns})</span>
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[11px] text-[#f3efe6]/55">
              {isRange ? 'Targets Hit' : isVault ? 'Locks Cracked' : isDefuse ? 'Wires Defused' : isForge ? 'Runes Forged' : isSnakes ? 'Rolls Earned' : isBrew ? 'Elixirs Brewed' : isSlice ? 'Fruits Sliced' : isDash ? 'Gates Cleared' : isSiege ? 'Waves Repelled' : 'Damage Dealt'}
            </div>
            <div className="font-mono-num text-lg font-semibold text-[#f3efe6]">
              {isRange || isVault || isDefuse || isForge || isSnakes || isBrew || isSlice || isDash || isSiege ? stats.correctCount : stats.damageDealt}
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[11px] text-[#f3efe6]/55">Best Streak</div>
            <div className="font-mono-num text-lg font-semibold text-[#5ee0a4]">{stats.bestStreak}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2 px-6 py-5 border-t border-white/10">
          {mode === 'PAUSED' && (
            <button
              type="button"
              data-start="true"
              onClick={onResume}
              className="w-full py-2.5 rounded-lg bg-[#d99b26] text-[#1a1308] text-sm font-bold hover:bg-[#f0b949] transition-colors"
            >
              {isRange ? 'Resume Range' : isVault ? 'Resume Vault' : isDefuse ? 'Resume Defuse' : isForge ? 'Resume Forge' : isSnakes ? 'Resume Ascent' : isBrew ? 'Resume Brewing' : isSlice ? 'Resume Slicing' : isDash ? 'Resume Dash' : isSiege ? 'Resume Siege' : 'Resume Battle'}
            </button>
          )}

          {hasNextLevel && (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-[#d99b26] text-[#1a1308] text-sm font-bold hover:bg-[#f0b949] transition-colors"
            >
              <span>Continue to Level {level + 1}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {!hasNextLevel && isBoss && mode === 'VICTORY' && nextBoss && (
            <button
              type="button"
              data-start="true"
              onClick={onNextBoss}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-[#d99b26] text-[#1a1308] text-sm font-bold hover:bg-[#f0b949] transition-colors"
            >
              <span>Challenge {nextBoss.name}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            data-start={mode === 'DEFEAT' ? 'true' : undefined}
            onClick={onRestart}
            className={`flex items-center justify-center gap-2 w-full py-2.5 rounded-lg text-sm font-semibold transition-colors ${
              mode === 'DEFEAT' || (!hasNextLevel && mode === 'VICTORY' && (!isBoss || !nextBoss))
                ? 'bg-[#d99b26] text-[#1a1308] hover:bg-[#f0b949]'
                : 'border border-white/16 text-[#f3efe6] hover:bg-white/10'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{mode === 'VICTORY' ? 'Replay Level' : 'Try Level Again'}</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg text-xs font-medium text-[#f3efe6]/75 hover:text-white hover:bg-white/6 transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return to Title</span>
          </button>

          {returnUrl && (
            <a
              href={returnUrl}
              className="flex items-center justify-center gap-2 w-full py-2 rounded-lg text-xs font-medium text-[#f0b949] hover:text-[#ffe08a] hover:bg-white/6 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Quizzy</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
