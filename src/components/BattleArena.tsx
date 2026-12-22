import { useEffect, useRef, useState } from 'react';
import { Pause, Shield, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import {
  BattleMove,
  BattleOutcomeEvent,
  BossConfig,
  BossIntent,
  FloatingNumber,
  HeroConfig,
} from '../types/game';
import { GAME_ART } from '../data/gameData';
import { HEROES } from '../data/levelsData';
import { mountTekkenArena, TekkenStageController } from '../lib/tekkenScene';
import { soundEngine } from '../lib/audio';

interface BattleArenaProps {
  level?: number;
  hero?: HeroConfig;
  boss: BossConfig;
  heroHp: number;
  heroMaxHp: number;
  heroShield: number;
  bossHp: number;
  bossShield?: number;
  bossNextIntent?: BossIntent;
  streak: number;
  selectedMove: BattleMove;
  lastOutcome: BattleOutcomeEvent | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  turnNumber: number;
  score: number;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

export function BattleArena({
  level = 1,
  hero = HEROES[0],
  boss,
  heroHp,
  heroMaxHp,
  heroShield,
  bossHp,
  bossShield = 0,
  bossNextIntent = 'attack',
  streak,
  selectedMove,
  lastOutcome,
  muted,
  onToggleMute,
  onPause,
  turnNumber,
  score,
  speedTimerEnabled,
  turnSecondsLeft,
}: BattleArenaProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<TekkenStageController | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  const [floats, setFloats] = useState<FloatingNumber[]>([]);
  const [activeActor, setActiveActor] = useState<'none' | 'hero' | 'boss'>('none');
  const [turnBanner, setTurnBanner] = useState<{
    key: number;
    actor: 'hero' | 'boss';
    heading: string;
    detail: string;
    tone: 'gold' | 'crimson' | 'sapphire' | 'emerald';
  } | null>(null);

  const [shownHeroHp, setShownHeroHp] = useState(heroHp);
  const [shownHeroShield, setShownHeroShield] = useState(heroShield);
  const [shownBossHp, setShownBossHp] = useState(bossHp);
  const [shownBossShield, setShownBossShield] = useState(bossShield);
  const lastOutcomeIdRef = useRef<number>(0);

  // Mount Three.js 3D Tekken arena once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    try {
      const controller = mountTekkenArena(container, hero, boss, () => {
        setWebglFallback(true);
      });
      stageRef.current = controller;
      return () => {
        controller.dispose();
        stageRef.current = null;
      };
    } catch {
      setWebglFallback(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap 3D fighter / boss meshes cleanly if player changes fighter or advances boss tier
  useEffect(() => {
    stageRef.current?.setFighters(hero, boss);
  }, [hero, boss]);

  // Keep visual bars & animations synced on reset / new turn
  useEffect(() => {
    if (!lastOutcome) {
      lastOutcomeIdRef.current = 0;
      setShownHeroHp(heroHp);
      setShownHeroShield(heroShield);
      setShownBossHp(bossHp);
      setShownBossShield(bossShield);
      setTurnBanner(null);
      setActiveActor('none');
      stageRef.current?.setHeroAnim('idle');
      stageRef.current?.setBossAnim('idle');
    }
  }, [lastOutcome, heroHp, heroShield, bossHp, bossShield]);

  // Tekken-style 3D turn choreography:
  // Beat 1: Hero dashes / slashes / shields / parries -> Beat 2: Boss Turn Intro -> Beat 3: Boss lunges / guards
  useEffect(() => {
    if (!lastOutcome || lastOutcome.id === lastOutcomeIdRef.current) return;
    lastOutcomeIdRef.current = lastOutcome.id;

    const allFloatIds = new Set<number>();
    const timers: number[] = [];

    const pushFloats = (items: FloatingNumber[]) => {
      if (items.length === 0) return;
      items.forEach((f) => allFloatIds.add(f.id));
      setFloats((prev) => [...prev.slice(-4), ...items]);
    };

    const postHeroBossHp = bossHp;
    const postHeroBossShield =
      lastOutcome.bossAction === 'defend'
        ? Math.max(0, bossShield - (lastOutcome.bossShieldGained ?? 0))
        : bossShield;
    const postHeroHp =
      lastOutcome.bossAction === 'attack'
        ? Math.min(heroMaxHp, heroHp + lastOutcome.bossDamageDealt)
        : heroHp;
    const postHeroShield =
      lastOutcome.bossAction === 'attack'
        ? heroShield + lastOutcome.blockedAmount
        : heroShield;

    // --- BEAT 1: HERO ACTION ---
    setActiveActor('hero');
    const act = lastOutcome.action;
    if (lastOutcome.isCorrect) {
      if (act === 'strike' || act === 'special' || act === 'cleave' || act === 'finisher') {
        const isBig = act === 'special' || act === 'finisher';
        const moveName =
          act === 'finisher'
            ? 'Astral Finisher'
            : act === 'special'
              ? 'Overdrive Strike'
              : act === 'cleave'
                ? 'Vampiric Cleave'
                : 'Blade Strike';
        setTurnBanner({
          key: lastOutcome.id * 10 + 1,
          actor: 'hero',
          heading: `${hero.name}'s Turn`,
          detail: `${moveName} · ${lastOutcome.playerDamageDealt} dmg${
            lastOutcome.healedAmount > 0 ? ` · +${lastOutcome.healedAmount} HP` : ''
          }`,
          tone: act === 'cleave' ? 'emerald' : 'gold',
        });

        const heroAttackAnim =
          act === 'finisher'
            ? 'finisher'
            : act === 'special'
              ? 'special'
              : act === 'cleave'
                ? 'cleave'
                : 'lunge';
        stageRef.current?.setHeroAnim(heroAttackAnim);

        timers.push(
          window.setTimeout(() => {
            stageRef.current?.setBossAnim(postHeroBossHp <= 0 ? 'ko' : 'hurt');
            stageRef.current?.spawnSparks(
              'boss',
              act === 'finisher' ? '#c084fc' : isBig ? '#ffe38e' : '#f0b949',
              isBig ? 34 : 20
            );
            stageRef.current?.triggerShake(isBig ? 0.34 : 0.18);
            setShownBossHp(postHeroBossHp);
            setShownBossShield(postHeroBossShield);
            if (lastOutcome.healedAmount > 0) {
              setShownHeroHp(postHeroHp);
            }
          }, 160)
        );

        const heroHitFloats: FloatingNumber[] = [];
        if ((lastOutcome.playerDamageBlockedByBoss ?? 0) > 0) {
          heroHitFloats.push({
            id: lastOutcome.id * 10 + 7,
            target: 'boss',
            text: `Blocked ${lastOutcome.playerDamageBlockedByBoss}`,
            tone: 'block',
            offsetX: -22,
          });
        }
        heroHitFloats.push({
          id: lastOutcome.id * 10 + 1,
          target: 'boss',
          text: `−${lastOutcome.playerDamageDealt}`,
          tone: isBig ? 'critical' : 'damage',
          offsetX: (lastOutcome.playerDamageBlockedByBoss ?? 0) > 0 ? 22 : 0,
        });
        if (lastOutcome.healedAmount > 0) {
          heroHitFloats.push({
            id: lastOutcome.id * 10 + 9,
            target: 'hero',
            text: `+${lastOutcome.healedAmount} HP`,
            tone: 'heal',
            offsetX: 0,
          });
        }
        pushFloats(heroHitFloats);
      } else if (act === 'shield' || act === 'parry' || act === 'aegis') {
        const shieldTitle =
          act === 'parry'
            ? 'Counter Parry Ready'
            : act === 'aegis'
              ? 'Aegis Surge'
              : 'Raised Guard';
        setTurnBanner({
          key: lastOutcome.id * 10 + 2,
          actor: 'hero',
          heading: `${hero.name}'s Turn`,
          detail: `${shieldTitle} · +${lastOutcome.shieldGained} shield`,
          tone: 'sapphire',
        });
        const heroGuardAnim =
          act === 'parry' ? 'parry' : act === 'aegis' ? 'aegis' : 'shield';
        stageRef.current?.setHeroAnim(heroGuardAnim);
        stageRef.current?.spawnSparks('hero', '#6cb4ff', 18);
        setShownHeroShield(postHeroShield);
        pushFloats([
          {
            id: lastOutcome.id * 10 + 2,
            target: 'hero',
            text: `+${lastOutcome.shieldGained} Shield`,
            tone: 'shield',
            offsetX: 0,
          },
        ]);
      } else if (act === 'heal') {
        setTurnBanner({
          key: lastOutcome.id * 10 + 3,
          actor: 'hero',
          heading: `${hero.name}'s Turn`,
          detail:
            lastOutcome.healedAmount > 0
              ? `Mended Wounds · +${lastOutcome.healedAmount} HP`
              : `Full HP · +${lastOutcome.shieldGained} shield`,
          tone: 'emerald',
        });
        stageRef.current?.setHeroAnim('heal');
        stageRef.current?.spawnSparks('hero', '#5ee0a4', 20);
        setShownHeroHp(postHeroHp);
        setShownHeroShield(postHeroShield);
        pushFloats([
          {
            id: lastOutcome.id * 10 + 3,
            target: 'hero',
            text:
              lastOutcome.healedAmount > 0
                ? `+${lastOutcome.healedAmount} HP`
                : `+${lastOutcome.shieldGained} Shield`,
            tone: lastOutcome.healedAmount > 0 ? 'heal' : 'shield',
            offsetX: 0,
          },
        ]);
      }
    } else {
      setTurnBanner({
        key: lastOutcome.id * 10 + 6,
        actor: 'hero',
        heading: 'Guard Broken',
        detail: `Wrong answer — ${boss.name} seizes the opening`,
        tone: 'crimson',
      });
      pushFloats([
        {
          id: lastOutcome.id * 10 + 6,
          target: 'hero',
          text: 'Turn Lost',
          tone: 'block',
          offsetX: 0,
        },
      ]);
    }

    timers.push(
      window.setTimeout(() => {
        if (postHeroBossHp > 0) {
          const holdGuard =
            lastOutcome.isCorrect && (act === 'parry' || act === 'aegis' || act === 'shield')
              ? act
              : 'idle';
          stageRef.current?.setHeroAnim(holdGuard);
          stageRef.current?.setBossAnim('idle');
        }
      }, 450)
    );

    // --- BEAT 2 & 3: BOSS COUNTER ---
    const bossHasCounter = Boolean(lastOutcome.bossAction);
    if (bossHasCounter) {
      const bossIntroDelay = lastOutcome.isCorrect ? 860 : 660;
      const bossActionDelay = bossIntroDelay + 600;

      timers.push(
        window.setTimeout(() => {
          setActiveActor('boss');
          if (lastOutcome.bossAction === 'defend') {
            stageRef.current?.setBossAnim('shield');
            const guardDetail =
              boss.element === 'fire'
                ? 'Covering with Dragon Wings...'
                : boss.element === 'earth'
                  ? 'Raising Stone Monoliths...'
                  : boss.element === 'astral'
                    ? 'Aligning Astrolabe Shield...'
                    : boss.element === 'storm'
                      ? 'Summoning Cyclone Guard...'
                      : 'Folding Obsidian Mantle...';
            setTurnBanner({
              key: lastOutcome.id * 10 + 20,
              actor: 'boss',
              heading: `${boss.name}'s Turn`,
              detail: guardDetail,
              tone: 'sapphire',
            });
          } else {
            const chargeDetail =
              boss.element === 'fire'
                ? 'Inhaling Inferno Breath...'
                : `Charging ${boss.attackName}...`;
            setTurnBanner({
              key: lastOutcome.id * 10 + 21,
              actor: 'boss',
              heading: `${boss.name}'s Turn`,
              detail: chargeDetail,
              tone: 'crimson',
            });
          }
        }, bossIntroDelay)
      );

      timers.push(
        window.setTimeout(() => {
          if (lastOutcome.bossAction === 'defend' && (lastOutcome.bossShieldGained ?? 0) > 0) {
            setShownBossShield(bossShield);
            stageRef.current?.spawnSparks('boss', '#6cb4ff', 20);
            soundEngine.playShield();
            setTurnBanner({
              key: lastOutcome.id * 10 + 22,
              actor: 'boss',
              heading: `${boss.name} used Guard`,
              detail: `Raised +${lastOutcome.bossShieldGained} shield`,
              tone: 'sapphire',
            });
            pushFloats([
              {
                id: lastOutcome.id * 10 + 8,
                target: 'boss',
                text: `+${lastOutcome.bossShieldGained} Guard`,
                tone: 'shield',
                offsetX: 0,
              },
            ]);
            timers.push(
              window.setTimeout(() => {
                stageRef.current?.setBossAnim('idle');
                stageRef.current?.setHeroAnim('idle');
              }, 500)
            );
          } else {
            stageRef.current?.setBossAnim('lunge');
            soundEngine.playBossAttackCue(boss.element);
            const impactDelay = boss.element === 'fire' ? 250 : 180;
            timers.push(
              window.setTimeout(() => {
                const blockedAll = lastOutcome.bossDamageDealt === 0 && lastOutcome.blockedAmount > 0;
                stageRef.current?.setHeroAnim(
                  heroHp <= 0 ? 'ko' : blockedAll ? 'shield' : 'hurt'
                );
                stageRef.current?.spawnSparks(
                  'hero',
                  blockedAll ? '#6cb4ff' : boss.accentHex,
                  blockedAll ? 20 : 26
                );
                stageRef.current?.triggerShake(blockedAll ? 0.1 : 0.25);
                setShownHeroHp(heroHp);
                setShownHeroShield(heroShield);
                setShownBossHp(bossHp);
                soundEngine.playBossHit(blockedAll);

                const parryNote =
                  (lastOutcome.parryReflected ?? 0) > 0
                    ? ` · Parry countered ${lastOutcome.parryReflected}!`
                    : '';

                setTurnBanner({
                  key: lastOutcome.id * 10 + 23,
                  actor: 'boss',
                  heading: `${boss.name} used ${boss.attackName}`,
                  detail: blockedAll
                    ? `Guard absorbed all ${lastOutcome.blockedAmount} dmg${parryNote}`
                    : lastOutcome.blockedAmount > 0
                      ? `Dealt ${lastOutcome.bossDamageDealt} dmg (${lastOutcome.blockedAmount} blocked)${parryNote}`
                      : `Dealt ${lastOutcome.bossDamageDealt} dmg`,
                  tone: blockedAll ? 'sapphire' : 'crimson',
                });

                const bossFloats: FloatingNumber[] = [];
                if (lastOutcome.blockedAmount > 0) {
                  bossFloats.push({
                    id: lastOutcome.id * 10 + 4,
                    target: 'hero',
                    text: `Blocked ${lastOutcome.blockedAmount}`,
                    tone: 'block',
                    offsetX: -18,
                  });
                }
                if (lastOutcome.bossDamageDealt > 0) {
                  bossFloats.push({
                    id: lastOutcome.id * 10 + 5,
                    target: 'hero',
                    text: `−${lastOutcome.bossDamageDealt}`,
                    tone: 'damage',
                    offsetX: lastOutcome.blockedAmount > 0 ? 22 : 0,
                  });
                }
                if ((lastOutcome.parryReflected ?? 0) > 0) {
                  bossFloats.push({
                    id: lastOutcome.id * 10 + 11,
                    target: 'boss',
                    text: `Parry −${lastOutcome.parryReflected}`,
                    tone: 'critical',
                    offsetX: 0,
                  });
                }
                pushFloats(bossFloats);
              }, impactDelay)
            );
            timers.push(
              window.setTimeout(() => {
                if (heroHp > 0) stageRef.current?.setHeroAnim('idle');
                if (bossHp > 0) stageRef.current?.setBossAnim('idle');
              }, boss.element === 'fire' ? 680 : 560)
            );
          }
        }, bossActionDelay)
      );

      timers.push(
        window.setTimeout(() => {
          setActiveActor('none');
        }, bossActionDelay + 1200)
      );
    } else {
      timers.push(
        window.setTimeout(() => {
          stageRef.current?.setHeroAnim('victory');
          stageRef.current?.setBossAnim('ko');
          setTurnBanner({
            key: lastOutcome.id * 10 + 30,
            actor: 'hero',
            heading: `${boss.name} Knocked Out`,
            detail: `${hero.name} claims the 3D arena!`,
            tone: 'gold',
          });
          setActiveActor('hero');
        }, 560)
      );
    }

    timers.push(
      window.setTimeout(() => {
        setFloats((prev) => prev.filter((item) => !allFloatIds.has(item.id)));
      }, 2600)
    );

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [lastOutcome, boss.accentHex, boss.element, boss.name, boss.attackName, hero.name, bossHp, bossShield, heroHp, heroMaxHp, heroShield]);

  const heroHpPct = Math.max(0, Math.min(100, (shownHeroHp / heroMaxHp) * 100));
  const bossHpPct = Math.max(0, Math.min(100, (shownBossHp / boss.maxHp) * 100));
  const chargeCount = Math.min(3, streak);

  const activeIntentLabel =
    selectedMove === 'finisher'
      ? 'Astral Ready'
      : selectedMove === 'special'
        ? 'Overdrive'
        : selectedMove === 'parry'
          ? 'Parry Stance'
          : selectedMove === 'cleave'
            ? 'Drain Slash'
            : selectedMove === 'aegis'
              ? 'Aegis Surge'
              : selectedMove === 'shield'
                ? 'Bracing'
                : selectedMove === 'heal'
                  ? 'Mending'
                  : 'Ready';

  return (
    <section
      aria-label="3D Tekken Battle Arena"
      className="relative flex flex-col w-full h-full min-h-0 overflow-hidden bg-[#0d121a]"
    >
      {/* Dedicated WebGL Mount Container (isolated from React HUD children) */}
      {!webglFallback ? (
        <div ref={mountRef} className="absolute inset-0 w-full h-full z-0" />
      ) : (
        <div className="absolute inset-0 w-full h-full z-0">
          <img
            src={GAME_ART.arena}
            alt="Sunlit stone viaduct arena"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b0f16]/75 via-transparent to-[#0a0d12]/88" />
        </div>
      )}

      {/* Top HUD Bar (solid rgba surfaces, no backdrop-blur over WebGL) */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 py-2 sm:px-6 sm:py-3.5 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 text-[11px] sm:text-sm text-[#f3efe6] bg-[#121722]/90 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5 min-w-0">
          <span className="font-display font-semibold tracking-wide text-[#f0b949] whitespace-nowrap">
            Lv <span className="font-mono-num">{level}</span>
          </span>
          <span aria-hidden="true" className="text-[#f3efe6]/35">
            ·
          </span>
          <span className="whitespace-nowrap">
            T<span className="hidden sm:inline">urn </span>
            <span className="font-mono-num font-semibold">{turnNumber}</span>
          </span>
          <span aria-hidden="true" className="text-[#f3efe6]/35">
            ·
          </span>
          <span className="whitespace-nowrap">
            <span className="hidden sm:inline">Score </span>
            <span className="font-mono-num font-semibold text-white">{score}</span>
          </span>
          {speedTimerEnabled && turnSecondsLeft !== null && (
            <>
              <span aria-hidden="true" className="text-[#f3efe6]/35">
                ·
              </span>
              <span
                className={`whitespace-nowrap font-mono-num font-semibold ${
                  turnSecondsLeft <= 5 ? 'text-[#f2716d]' : 'text-[#f0b949]'
                }`}
              >
                {turnSecondsLeft}s
              </span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#121722]/90 border border-white/14 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause battle"
            className="flex items-center justify-center gap-1.5 w-8 sm:w-auto sm:px-3 h-8 sm:h-9 rounded-lg bg-[#121722]/90 border border-white/14 text-xs font-medium text-[#f3efe6] hover:bg-[#1e2634] transition-colors whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </div>

      {/* Turn & Action Banner */}
      {turnBanner && (
        <div
          key={turnBanner.key}
          aria-live="polite"
          className="pointer-events-none absolute top-[44px] sm:top-[58px] left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-1.5rem)] animate-modal-rise"
        >
          <div
            className={`px-3 sm:px-5 py-1.5 sm:py-2 rounded-xl border text-center shadow-[0_14px_34px_rgba(0,0,0,0.65)] ${
              turnBanner.tone === 'crimson'
                ? 'bg-[#2a1214]/95 border-[#e05d58]/75 text-[#ffeceb]'
                : turnBanner.tone === 'sapphire'
                  ? 'bg-[#102033]/95 border-[#5aa2e8]/75 text-[#e8f3ff]'
                  : turnBanner.tone === 'emerald'
                    ? 'bg-[#10271e]/95 border-[#47c48d]/75 text-[#e8fff4]'
                    : 'bg-[#261d0f]/95 border-[#f0b949]/75 text-[#fff4d6]'
            }`}
          >
            <div className="font-display text-[11px] sm:text-sm font-bold tracking-wider leading-tight">
              {turnBanner.heading}
            </div>
            <div className="text-[10px] sm:text-xs opacity-90 mt-0.5 leading-snug">
              {turnBanner.detail}
            </div>
          </div>
        </div>
      )}

      {/* Center Floating Damage Numbers Over 3D Stage */}
      <div className="relative flex-1 pointer-events-none z-20">
        <div className="absolute inset-y-0 left-[22%] w-[20%]">
          {floats
            .filter((f) => f.target === 'hero')
            .map((f) => (
              <div
                key={f.id}
                style={{ left: `calc(50% + ${f.offsetX}px)` }}
                className={`absolute top-[28%] font-mono-num text-xl sm:text-2xl font-bold whitespace-nowrap drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)] animate-damage-float ${
                  f.tone === 'heal'
                    ? 'text-[#5ee0a4]'
                    : f.tone === 'shield' || f.tone === 'block'
                      ? 'text-[#7ac0ff]'
                      : 'text-[#ff7873]'
                }`}
              >
                {f.text}
              </div>
            ))}
        </div>
        <div className="absolute inset-y-0 right-[22%] w-[20%]">
          {floats
            .filter((f) => f.target === 'boss')
            .map((f) => (
              <div
                key={f.id}
                style={{ left: `calc(50% + ${f.offsetX}px)` }}
                className={`absolute top-[24%] font-mono-num text-xl sm:text-2xl font-bold whitespace-nowrap drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)] animate-damage-float ${
                  f.tone === 'critical'
                    ? 'text-[#ffd166]'
                    : f.tone === 'shield' || f.tone === 'block'
                      ? 'text-[#7ac0ff]'
                      : 'text-[#ffe8c2]'
                }`}
              >
                {f.tone === 'critical' ? `CRIT ${f.text}` : f.text}
              </div>
            ))}
        </div>
      </div>

      {/* Bottom Tekken-Style Fighter Health & Intent Strip (side-by-side even on phones) */}
      <div className="relative z-20 grid grid-cols-2 gap-2.5 sm:gap-6 px-3 pb-2 pt-1.5 sm:px-6 sm:pb-5 sm:pt-3 bg-[#0b0f16]/90 border-t border-white/10">
        {/* Hero Vitals */}
        <div className="space-y-1 sm:space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
            <div className="flex items-center gap-1.5 text-[#f3efe6] min-w-0">
              <span
                className={`font-display font-semibold tracking-wide truncate ${
                  activeActor === 'hero' ? 'text-[#f0b949]' : ''
                }`}
              >
                {hero.name}
                <span className="hidden sm:inline"> · {hero.title}</span>
              </span>
              {shownHeroShield > 0 && (
                <span className="flex items-center gap-0.5 font-mono-num text-[#7ac0ff] shrink-0">
                  <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  {shownHeroShield}
                </span>
              )}
            </div>
            <span className="font-mono-num text-[#f3efe6] shrink-0">
              <span className="hidden sm:inline">HP </span>
              {shownHeroHp}/{heroMaxHp}
            </span>
          </div>
          <div className="h-1.5 sm:h-2.5 w-full rounded-full bg-white/12 overflow-hidden">
            <div
              style={{ width: `${heroHpPct}%` }}
              className={`h-full rounded-full transition-all duration-300 ease-out ${
                heroHpPct > 50 ? 'bg-[#35a173]' : heroHpPct > 25 ? 'bg-[#e3a334]' : 'bg-[#d94d48]'
              }`}
            />
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-[#f3efe6]/75">
            <span className="flex items-center gap-1 min-w-0 truncate">
              {chargeCount >= 3 ? (
                <>
                  <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f0b949] shrink-0" />
                  <span className="text-[#f0b949] font-medium truncate">
                    <span className="hidden sm:inline">Overdrive Charged · </span>
                    {activeIntentLabel}
                  </span>
                </>
              ) : (
                <>
                  <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f0b949]/80 shrink-0" />
                  <span className="truncate">{activeIntentLabel}</span>
                </>
              )}
            </span>
            <span className="font-mono-num shrink-0">{chargeCount}/3</span>
          </div>
        </div>

        {/* Boss Vitals */}
        <div className="space-y-1 sm:space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
            <div className="flex items-center gap-1 text-[#f3efe6] min-w-0">
              <span
                className={`font-display font-semibold tracking-wide truncate ${
                  activeActor === 'boss' ? 'text-[#f2716d]' : ''
                }`}
              >
                {boss.name}
              </span>
              {shownBossShield > 0 && (
                <span className="flex items-center gap-0.5 font-mono-num text-[#7ac0ff] shrink-0">
                  <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  {shownBossShield}
                </span>
              )}
              <span aria-hidden="true" className="text-[#f3efe6]/35 hidden md:inline">
                ·
              </span>
              <span className="text-[#f3efe6]/70 truncate hidden md:inline">{boss.title}</span>
            </div>
            <span className="font-mono-num text-[#f3efe6] shrink-0">
              <span className="hidden sm:inline">HP </span>
              {shownBossHp}/{boss.maxHp}
            </span>
          </div>
          <div className="h-1.5 sm:h-2.5 w-full rounded-full bg-white/12 overflow-hidden">
            <div
              style={{ width: `${bossHpPct}%`, backgroundColor: boss.accentHex }}
              className="h-full rounded-full transition-all duration-300 ease-out"
            />
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-[#f3efe6]/75">
            <span className="truncate">
              <span className="hidden sm:inline">Next: </span>
              {bossNextIntent === 'defend' ? 'Guard' : boss.attackName}
            </span>
            <span className="font-mono-num shrink-0">
              {bossNextIntent === 'defend' ? 'Defends' : `${boss.attackMin}–${boss.attackMax}`}
              <span className="hidden sm:inline">
                {bossNextIntent === 'defend' ? '' : ' dmg'}
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
