import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Crown, Pause, Shield, Snowflake, Sparkles, Timer, User, Volume2, VolumeX, Zap } from 'lucide-react';
import {
  BoardLink,
  BoardSpecialTile,
  SnakesBoardConfig,
  SnakesTurnResolution,
} from '../types/game';
import { GAME_ART } from '../data/gameData';
import {
  getSnakeControlPoints,
  getTileCoords,
  sampleLadderPoint,
  sampleSnakeCurvePoint,
  sampleTileHopPoint,
  SNAKES_BOARD_SIZE,
} from '../lib/snakesBoard';
import { soundEngine } from '../lib/audio';

interface SerpentBoardProps {
  level?: number;
  board: SnakesBoardConfig;
  playerTile: number;
  rivalTile: number;
  pendingSurpriseTile: number | null;
  resolution: SnakesTurnResolution | null;
  phase: 'answering' | 'resolved';
  score: number;
  streak: number;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

function DiceFace({
  value,
  rolling,
  tone,
}: {
  value: number;
  rolling: boolean;
  tone: 'player' | 'rival' | 'idle';
}) {
  const safeVal = Math.max(1, Math.min(6, Math.round(value) || 1));
  const pips = PIP_POSITIONS[safeVal] ?? PIP_POSITIONS[1];

  const borderTone =
    tone === 'player'
      ? 'border-[#5ee0a4] bg-[#f7f1e3] shadow-[0_6px_18px_rgba(94,224,164,0.3)]'
      : tone === 'rival'
        ? 'border-[#e0584f] bg-[#f7e7e6] shadow-[0_6px_18px_rgba(224,88,79,0.3)]'
        : 'border-[#d99b26]/70 bg-[#f5efe2]';

  return (
    <div
      className={`relative w-8 h-8 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl border-2 shrink-0 transition-transform duration-150 ${borderTone} ${
        rolling ? 'scale-110 -rotate-12 -translate-y-0.5' : 'scale-100 rotate-0 translate-y-0'
      }`}
      aria-label={`Die showing ${safeVal}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="dieBevel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.08)" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="92" height="92" rx="18" fill="url(#dieBevel)" />
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="10.2"
            fill={tone === 'rival' ? '#7a1f1c' : '#1b1814'}
          />
        ))}
      </svg>
    </div>
  );
}

export function SerpentBoard({
  level = 1,
  board,
  playerTile,
  rivalTile,
  pendingSurpriseTile,
  resolution,
  phase,
  score,
  streak,
  muted,
  onToggleMute,
  onPause,
  speedTimerEnabled,
  turnSecondsLeft,
}: SerpentBoardProps) {
  const boardSize = board.size || SNAKES_BOARD_SIZE;
  const totalTiles = board.totalTiles || boardSize * boardSize;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [boardPx, setBoardPx] = useState(180);

  // Visual displayed positions (animate smoothly tile-by-tile and along links)
  const [shownPlayerTile, setShownPlayerTile] = useState(playerTile);
  const [shownRivalTile, setShownRivalTile] = useState(rivalTile);
  const [activeActor, setActiveActor] = useState<'player' | 'rival' | null>(null);
  const [diceValue, setDiceValue] = useState(6);
  const [diceRolling, setDiceRolling] = useState(false);
  const [diceTone, setDiceTone] = useState<'player' | 'rival' | 'idle'>('idle');
  const [turnBanner, setTurnBanner] = useState<{
    key: number;
    actor: 'player' | 'rival' | 'surprise';
    headline: string;
    detail: string;
  } | null>(null);
  const [floatingBanner, setFloatingBanner] = useState<{
    key: number;
    actor: 'player' | 'rival' | 'surprise';
    headline: string;
    detail: string;
  } | null>(null);
  const [activeLinkId, setActiveLinkId] = useState<string | null>(null);
  const [morphBurst, setMorphBurst] = useState<{
    key: number;
    tile: number;
    outcome: 'ladder' | 'snake';
  } | null>(null);

  const playerTokenRef = useRef<HTMLDivElement | null>(null);
  const rivalTokenRef = useRef<HTMLDivElement | null>(null);

  type TokenSeg =
    | { kind: 'idle'; tile: number }
    | { kind: 'hop'; fromTile: number; toTile: number; startMs: number; durationMs: number }
    | {
        kind: 'link';
        linkKind: 'ladder' | 'snake';
        fromTile: number;
        toTile: number;
        startMs: number;
        durationMs: number;
      };

  const tokenMotionRef = useRef<{
    player: TokenSeg;
    rival: TokenSeg;
  }>({
    player: { kind: 'idle', tile: playerTile },
    rival: { kind: 'idle', tile: rivalTile },
  });

  const lastResIdRef = useRef(0);

  // Keep square board crisp inside any split-pane dimension
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const side = Math.floor(Math.max(120, Math.min(rect.width - 12, rect.height - 6)));
      setBoardPx(side);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset visual state immediately when a brand-new game starts
  useEffect(() => {
    if (!resolution) {
      setShownPlayerTile(playerTile);
      setShownRivalTile(rivalTile);
      tokenMotionRef.current.player = { kind: 'idle', tile: playerTile };
      tokenMotionRef.current.rival = { kind: 'idle', tile: rivalTile };
      setActiveActor(null);
      setDiceRolling(false);
      setDiceTone('idle');
      setTurnBanner(null);
      setFloatingBanner(null);
      setActiveLinkId(null);
      setMorphBurst(null);
      lastResIdRef.current = 0;
    }
  }, [resolution, playerTile, rivalTile]);

  // Lightweight rAF loop driving direct DOM token positions along curved Bezier snakes & parabolic hops
  useEffect(() => {
    let rafId = 0;
    const evalSeg = (seg: TokenSeg, nowMs: number): { nx: number; ny: number; lift: number; done: boolean; endTile: number } => {
      if (seg.kind === 'idle') {
        const c = getTileCoords(seg.tile, boardSize);
        return { nx: c.nx, ny: c.ny, lift: 0, done: false, endTile: seg.tile };
      }
      const rawT = Math.max(0, Math.min(1, (nowMs - seg.startMs) / Math.max(1, seg.durationMs)));
      if (seg.kind === 'hop') {
        const pt = sampleTileHopPoint(seg.fromTile, seg.toTile, rawT, boardSize);
        return { nx: pt.nx, ny: pt.ny, lift: pt.hopLift, done: rawT >= 1, endTile: seg.toTile };
      }
      const fromC = getTileCoords(seg.fromTile, boardSize);
      const toC = getTileCoords(seg.toTile, boardSize);
      if (seg.linkKind === 'snake') {
        const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const pt = sampleSnakeCurvePoint(fromC.nx, fromC.ny, toC.nx, toC.ny, ease);
        return { nx: pt.nx, ny: pt.ny, lift: Math.sin(rawT * Math.PI) * 0.25, done: rawT >= 1, endTile: seg.toTile };
      }
      const ease = 1 - Math.pow(1 - rawT, 2.2);
      const pt = sampleLadderPoint(fromC.nx, fromC.ny, toC.nx, toC.ny, ease);
      return { nx: pt.nx, ny: pt.ny, lift: Math.sin(rawT * Math.PI * 3) * 0.2, done: rawT >= 1, endTile: seg.toTile };
    };

    const tick = (nowMs: number) => {
      const pEval = evalSeg(tokenMotionRef.current.player, nowMs);
      const rEval = evalSeg(tokenMotionRef.current.rival, nowMs);
      if (pEval.done) {
        tokenMotionRef.current.player = { kind: 'idle', tile: pEval.endTile };
      }
      if (rEval.done) {
        tokenMotionRef.current.rival = { kind: 'idle', tile: rEval.endTile };
      }

      const overlap =
        tokenMotionRef.current.player.kind === 'idle' &&
        tokenMotionRef.current.rival.kind === 'idle' &&
        tokenMotionRef.current.player.tile === tokenMotionRef.current.rival.tile;
      const offsetPct = overlap ? 2.6 : 0;
      const hopHeightPct = boardSize >= 8 ? 2.2 : 3.2;

      if (playerTokenRef.current) {
        playerTokenRef.current.style.left = `${pEval.nx * 100 - offsetPct}%`;
        playerTokenRef.current.style.top = `${pEval.ny * 100 - pEval.lift * hopHeightPct}%`;
        const s = 1 + pEval.lift * 0.16;
        playerTokenRef.current.style.transform = `translate(-50%, -50%) scale(${s.toFixed(3)})`;
      }
      if (rivalTokenRef.current) {
        rivalTokenRef.current.style.left = `${rEval.nx * 100 + offsetPct}%`;
        rivalTokenRef.current.style.top = `${rEval.ny * 100 - rEval.lift * hopHeightPct}%`;
        const s = 1 + rEval.lift * 0.16;
        rivalTokenRef.current.style.transform = `translate(-50%, -50%) scale(${s.toFixed(3)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [boardSize]);

  // Choreographed multi-beat animation timeline on each resolved turn
  useEffect(() => {
    if (!resolution || resolution.id === lastResIdRef.current) return;
    lastResIdRef.current = resolution.id;

    const timers: number[] = [];
    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
    };

    let t = 0;
    const setBothBanners = (
      stepIndex: number,
      actor: 'player' | 'rival' | 'surprise',
      headline: string,
      detail: string
    ) => {
      const payload = {
        key: resolution.id * 100 + stepIndex,
        actor,
        headline,
        detail,
      };
      setTurnBanner(payload);
      setFloatingBanner(payload);
    };

    // --- BEAT 1: PLAYER TURN ---
    if (resolution.wasSurpriseCheck) {
      setActiveActor('player');
      setDiceTone('player');
      setDiceRolling(false);
      setShownPlayerTile(resolution.playerFrom);
      tokenMotionRef.current.player = { kind: 'idle', tile: resolution.playerFrom };
      setMorphBurst({
        key: resolution.id,
        tile: resolution.playerFrom,
        outcome: resolution.surpriseOutcome === 'ladder' ? 'ladder' : 'snake',
      });

      if (resolution.surpriseOutcome === 'ladder') {
        soundEngine.playLadderClimb();
        setBothBanners(
          1,
          'surprise',
          'SURPRISE GATE -> GOLDEN LADDER!',
          `Climbing Tile ${resolution.playerFrom} to ${resolution.playerFinal}`
        );
      } else {
        soundEngine.playSnakeSlide();
        setBothBanners(
          2,
          'surprise',
          'SURPRISE GATE -> SHADOW SNAKE!',
          `Sliding Tile ${resolution.playerFrom} down to ${resolution.playerFinal}`
        );
      }
      if (resolution.playerLink) setActiveLinkId(resolution.playerLink.id);

      schedule(340, () => {
        setShownPlayerTile(resolution.playerFinal);
        tokenMotionRef.current.player = {
          kind: 'link',
          linkKind: resolution.surpriseOutcome === 'ladder' ? 'ladder' : 'snake',
          fromTile: resolution.playerFrom,
          toTile: resolution.playerFinal,
          startMs: performance.now(),
          durationMs: 620,
        };
      });
      t = 1040;
    } else if (!resolution.isCorrect) {
      setActiveActor('player');
      setDiceTone('idle');
      setDiceRolling(false);
      setBothBanners(
        3,
        'player',
        'TURN LOST',
        'Wrong answer — missed your dice roll'
      );
      t = 760;
    } else {
      setActiveActor('player');
      setDiceTone('player');
      setDiceRolling(true);
      soundEngine.playDiceRoll();
      setBothBanners(4, 'player', 'YOUR TURN', 'Rolling the relic die...');

      // Dice tumble frames
      for (let f = 0; f < 4; f++) {
        schedule(f * 85, () => {
          setDiceValue(((resolution.playerRoll + f + 1) % 6) + 1);
        });
      }

      schedule(360, () => {
        setDiceRolling(false);
        setDiceValue(resolution.playerRoll);
        setBothBanners(
          5,
          'player',
          `YOU ROLLED ${resolution.playerRoll}`,
          `Advancing toward Tile ${resolution.playerSteppedTo}`
        );
      });

      const stepCount = Math.max(0, resolution.playerSteppedTo - resolution.playerFrom);
      for (let step = 1; step <= stepCount; step++) {
        const prevTile = resolution.playerFrom + step - 1;
        const nextTile = resolution.playerFrom + step;
        schedule(380 + step * 135, () => {
          setShownPlayerTile(nextTile);
          tokenMotionRef.current.player = {
            kind: 'hop',
            fromTile: prevTile,
            toTile: nextTile,
            startMs: performance.now(),
            durationMs: 125,
          };
          soundEngine.playTokenHop();
        });
      }

      const afterWalkMs = 420 + stepCount * 135;

      if (resolution.playerLink) {
        const link = resolution.playerLink;
        schedule(afterWalkMs + 120, () => {
          setActiveLinkId(link.id);
          if (link.kind === 'ladder') {
            soundEngine.playLadderClimb();
            setBothBanners(
              6,
              'player',
              'LADDER BOOST!',
              `Climbing Tile ${link.from} up to ${link.to}`
            );
          } else {
            soundEngine.playSnakeSlide();
            setBothBanners(
              7,
              'player',
              'SERPENT BITE!',
              `Sliding Tile ${link.from} down to ${link.to}`
            );
          }
        });
        schedule(afterWalkMs + 280, () => {
          setShownPlayerTile(resolution.playerFinal);
          tokenMotionRef.current.player = {
            kind: 'link',
            linkKind: link.kind,
            fromTile: link.from,
            toTile: link.to,
            startMs: performance.now(),
            durationMs: 620,
          };
        });
        t = afterWalkMs + 960;
      } else if (resolution.landedOnSurpriseTile) {
        schedule(afterWalkMs + 110, () => {
          soundEngine.playSurpriseGate();
          setBothBanners(
            8,
            'surprise',
            `SURPRISE TILE ${resolution.landedOnSurpriseTile}!`,
            'Next question decides Ladder vs Snake'
          );
        });
        t = afterWalkMs + 850;
      } else if (resolution.triggeredSpecial === 'boost') {
        schedule(afterWalkMs + 100, () => {
          soundEngine.playLadderClimb();
          setBothBanners(
            9,
            'surprise',
            'SPEED BOOST +3 TILES!',
            `Surged forward to Tile ${resolution.playerFinal}`
          );
          setShownPlayerTile(resolution.playerFinal);
          tokenMotionRef.current.player = {
            kind: 'hop',
            fromTile: resolution.playerSteppedTo,
            toTile: resolution.playerFinal,
            startMs: performance.now(),
            durationMs: 360,
          };
        });
        t = afterWalkMs + 850;
      } else if (resolution.triggeredSpecial === 'freeze') {
        schedule(afterWalkMs + 100, () => {
          soundEngine.playSurpriseGate();
          setBothBanners(
            10,
            'surprise',
            'FROST TRAP TRIGGERED!',
            'Computer rival is frozen next turn!'
          );
        });
        t = afterWalkMs + 850;
      } else {
        t = afterWalkMs + 420;
      }
    }

    // --- BEAT 2: COMPUTER TURN ANNOUNCEMENT -> BEAT 3: COMPUTER ROLLS DIE & MOVES ---
    if (resolution.rivalSkippedByFreeze) {
      const freezeIntroMs = t + 140;
      schedule(freezeIntroMs, () => {
        setActiveLinkId(null);
        setActiveActor('rival');
        setDiceTone('rival');
        setDiceRolling(false);
        setBothBanners(
          19,
          'rival',
          'COMPUTER FROZEN!',
          'Frost tile skips the Computer’s roll this turn'
        );
      });
      t = freezeIntroMs + 950;
    } else if (resolution.rivalTookTurn) {
      const rivalIntroMs = t + 140;
      const rivalRollStartMs = rivalIntroMs + 620;
      const rollDoneMs = rivalRollStartMs + 420;

      // Beat 2: Announce Computer's Turn clearly BEFORE rolling the die
      schedule(rivalIntroMs, () => {
        setActiveLinkId(null);
        setActiveActor('rival');
        setDiceTone('rival');
        setDiceRolling(false);
        setBothBanners(
          20,
          'rival',
          "COMPUTER'S TURN",
          'Preparing to roll the die...'
        );
      });

      // Beat 3: Now roll the die for the Computer
      schedule(rivalRollStartMs, () => {
        setDiceRolling(true);
        soundEngine.playDiceRoll();
        setBothBanners(
          21,
          'rival',
          "COMPUTER'S TURN",
          'Rolling the die...'
        );
      });

      for (let f = 0; f < 4; f++) {
        schedule(rivalRollStartMs + 20 + f * 90, () => {
          setDiceValue(((resolution.rivalRoll + f + 2) % 6) + 1);
        });
      }

      schedule(rollDoneMs, () => {
        setDiceRolling(false);
        setDiceValue(resolution.rivalRoll);
        setBothBanners(
          22,
          'rival',
          `COMPUTER ROLLED ${resolution.rivalRoll}`,
          `Moving toward Tile ${resolution.rivalSteppedTo}`
        );
      });

      const rivalSteps = Math.max(0, resolution.rivalSteppedTo - resolution.rivalFrom);
      for (let step = 1; step <= rivalSteps; step++) {
        const prevTile = resolution.rivalFrom + step - 1;
        const nextTile = resolution.rivalFrom + step;
        schedule(rollDoneMs + step * 135, () => {
          setShownRivalTile(nextTile);
          tokenMotionRef.current.rival = {
            kind: 'hop',
            fromTile: prevTile,
            toTile: nextTile,
            startMs: performance.now(),
            durationMs: 125,
          };
          soundEngine.playTokenHop();
        });
      }

      const rivalWalkEnd = rollDoneMs + rivalSteps * 135;

      if (resolution.rivalLink) {
        const rLink = resolution.rivalLink;
        schedule(rivalWalkEnd + 120, () => {
          setActiveLinkId(rLink.id);
          if (rLink.kind === 'ladder') {
            soundEngine.playLadderClimb();
            setBothBanners(
              23,
              'rival',
              'COMPUTER CLIMBED!',
              `Rival climbed ${rLink.from} -> ${rLink.to}`
            );
          } else {
            soundEngine.playSnakeSlide();
            setBothBanners(
              24,
              'rival',
              'COMPUTER BITTEN!',
              `Rival slid ${rLink.from} -> ${rLink.to}`
            );
          }
        });
        schedule(rivalWalkEnd + 280, () => {
          setShownRivalTile(resolution.rivalFinal);
          tokenMotionRef.current.rival = {
            kind: 'link',
            linkKind: rLink.kind,
            fromTile: rLink.from,
            toTile: rLink.to,
            startMs: performance.now(),
            durationMs: 620,
          };
        });
        t = rivalWalkEnd + 960;
      } else {
        t = rivalWalkEnd + 460;
      }
    }

    schedule(t + 160, () => {
      setActiveActor(null);
      setActiveLinkId(null);
      setFloatingBanner(null);
      setMorphBurst(null);
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [resolution]);

  // Build visual cells ordered top-left for CSS Grid rendering (6x6, 8x8, or 10x10)
  const orderedCells = useMemo(() => {
    const list: Array<{ tile: number; isDark: boolean }> = [];
    for (let rowFromTop = 0; rowFromTop < boardSize; rowFromTop++) {
      const rowFromBottom = boardSize - 1 - rowFromTop;
      for (let col = 0; col < boardSize; col++) {
        const offsetInRow = rowFromBottom % 2 === 0 ? col : boardSize - 1 - col;
        const tile = rowFromBottom * boardSize + offsetInRow + 1;
        list.push({
          tile,
          isDark: (rowFromTop + col) % 2 === 0,
        });
      }
    }
    return list;
  }, [boardSize]);

  const surpriseMap = useMemo(() => {
    const map = new Map<number, SnakesBoardConfig['surprises'][number]>();
    for (const s of board.surprises) map.set(s.tile, s);
    return map;
  }, [board.surprises]);

  const specialMap = useMemo(() => {
    const map = new Map<number, BoardSpecialTile>();
    for (const sp of board.specialTiles ?? []) map.set(sp.tile, sp);
    return map;
  }, [board.specialTiles]);

  const playerCoords = getTileCoords(shownPlayerTile, boardSize);
  const rivalCoords = getTileCoords(shownRivalTile, boardSize);
  const sameTile = shownPlayerTile === shownRivalTile;

  const renderSvgLink = (link: BoardLink) => {
    const from = getTileCoords(link.from, boardSize);
    const to = getTileCoords(link.to, boardSize);
    const x1 = from.nx * 100;
    const y1 = from.ny * 100;
    const x2 = to.nx * 100;
    const y2 = to.ny * 100;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const isHighlighted = activeLinkId === link.id;

    if (link.kind === 'ladder') {
      const railHalf = 1.9;
      const rungCount = Math.max(3, Math.floor(len / 5.5));
      const railColor = link.variant === 'surprise' ? '#ffe680' : '#e0a944';
      const rungColor = link.variant === 'surprise' ? '#fff7d1' : '#f3cb73';

      return (
        <g key={link.id} opacity={isHighlighted ? 1 : 0.88}>
          {/* Shadow */}
          <line
            x1={x1 + px * railHalf}
            y1={y1 + py * railHalf + 0.6}
            x2={x2 + px * railHalf}
            y2={y2 + py * railHalf + 0.6}
            stroke="rgba(0,0,0,0.5)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1={x1 - px * railHalf}
            y1={y1 - py * railHalf + 0.6}
            x2={x2 - px * railHalf}
            y2={y2 - py * railHalf + 0.6}
            stroke="rgba(0,0,0,0.5)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Rungs */}
          {Array.from({ length: rungCount }).map((_, idx) => {
            const frac = (idx + 1) / (rungCount + 1);
            const rx = x1 + dx * frac;
            const ry = y1 + dy * frac;
            return (
              <line
                key={idx}
                x1={rx - px * railHalf}
                y1={ry - py * railHalf}
                x2={rx + px * railHalf}
                y2={ry + py * railHalf}
                stroke={rungColor}
                strokeWidth={isHighlighted ? '1.35' : '1.05'}
                strokeLinecap="round"
              />
            );
          })}
          {/* Side Rails */}
          <line
            x1={x1 + px * railHalf}
            y1={y1 + py * railHalf}
            x2={x2 + px * railHalf}
            y2={y2 + py * railHalf}
            stroke={railColor}
            strokeWidth={isHighlighted ? '1.5' : '1.2'}
            strokeLinecap="round"
          />
          <line
            x1={x1 - px * railHalf}
            y1={y1 - py * railHalf}
            x2={x2 - px * railHalf}
            y2={y2 - py * railHalf}
            stroke={railColor}
            strokeWidth={isHighlighted ? '1.5' : '1.2'}
            strokeLinecap="round"
          />
        </g>
      );
    }

    // Sinuous Sculpted Snake Curve from Head (from) down to Tail (to)
    const ctrl = getSnakeControlPoints(from.nx, from.ny, to.nx, to.ny);
    const c1x = ctrl.c1x * 100;
    const c1y = ctrl.c1y * 100;
    const c2x = ctrl.c2x * 100;
    const c2y = ctrl.c2y * 100;
    const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${x2.toFixed(2)} ${y2.toFixed(2)}`;
    const tailPts = [0.56, 0.67, 0.78, 0.89, 1.0].map((t) =>
      sampleSnakeCurvePoint(from.nx, from.ny, to.nx, to.ny, t)
    );
    const tailD = tailPts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${(pt.nx * 100).toFixed(2)} ${(pt.ny * 100).toFixed(2)}`)
      .join(' ');
    const neckPt = sampleSnakeCurvePoint(from.nx, from.ny, to.nx, to.ny, 0.14);
    const headAngleDeg = (Math.atan2(y1 - neckPt.ny * 100, x1 - neckPt.nx * 100) * 180) / Math.PI;

    const bodyStroke = link.variant === 'surprise' ? '#b8425e' : '#329668';
    const bellyStroke = link.variant === 'surprise' ? '#f7a1b3' : '#96f0be';

    return (
      <g key={link.id} opacity={isHighlighted ? 1 : 0.92}>
        <path
          d={d}
          fill="none"
          stroke="rgba(0,0,0,0.58)"
          strokeWidth={isHighlighted ? '3.7' : '3.0'}
          strokeLinecap="round"
        />
        <path
          d={d}
          fill="none"
          stroke={bodyStroke}
          strokeWidth={isHighlighted ? '2.9' : '2.35'}
          strokeLinecap="round"
        />
        {/* Tapered slim tail tip strictly aligned to centerline */}
        <path
          d={tailD}
          fill="none"
          stroke={bodyStroke}
          strokeWidth="1.25"
          strokeLinecap="round"
          opacity="0.7"
        />
        <path
          d={d}
          fill="none"
          stroke={bellyStroke}
          strokeWidth="0.78"
          strokeDasharray="1.5 2.4"
          strokeLinecap="round"
        />
        {/* Sculpted Oriented Viper Head & Forked Tongue at `from` */}
        <g transform={`translate(${x1.toFixed(2)}, ${y1.toFixed(2)}) rotate(${headAngleDeg.toFixed(1)})`}>
          <path
            d="M 2.3 0 L 4.0 -0.7 M 2.3 0 L 4.0 0.7"
            stroke="#ff6b6b"
            strokeWidth="0.48"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse
            cx="0"
            cy="0"
            rx={isHighlighted ? '2.9' : '2.45'}
            ry={isHighlighted ? '2.15' : '1.85'}
            fill={bodyStroke}
            stroke="#10151d"
            strokeWidth="0.55"
          />
          <circle cx="0.6" cy="-0.75" r="0.5" fill="#fff3b0" />
          <circle cx="0.6" cy="0.75" r="0.5" fill="#fff3b0" />
        </g>
      </g>
    );
  };

  return (
    <section
      aria-label="Serpent Ascent Board"
      className="relative flex flex-col w-full h-full overflow-hidden bg-[#0e1116] text-[#f3efe6] select-none"
    >
      {/* Subtle Painted Courtyard Background */}
      <img
        src={GAME_ART.snakesTemple}
        alt="Sunlit ancient temple courtyard with serpent carvings"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-26 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b0f16]/90 via-[#0e1219]/75 to-[#0b0f16]/92 pointer-events-none" />

      {/* Top HUD */}
      <header className="relative z-20 px-2.5 sm:px-4 pt-1.5 sm:pt-2.5 pb-1 sm:pb-1.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 bg-[#121722]/85 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5">
          <span className="font-display text-[11px] font-bold text-[#f0b949] whitespace-nowrap">
            Lv {level}
          </span>
          <span className="h-3 w-px bg-white/14" aria-hidden="true" />
          <div
            className={`flex items-center gap-1 text-[11px] sm:text-xs font-mono-num ${
              activeActor === 'player' || (phase === 'answering' && !activeActor)
                ? 'text-[#5ee0a4] font-bold'
                : 'text-[#f3efe6]/85'
            }`}
          >
            <User className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>You {shownPlayerTile}/{totalTiles}</span>
          </div>
          <span className="h-3 w-px bg-white/14" aria-hidden="true" />
          <div
            className={`flex items-center gap-1 text-[11px] sm:text-xs font-mono-num ${
              activeActor === 'rival' ? 'text-[#f27e7a] font-bold' : 'text-[#f3efe6]/75'
            }`}
          >
            <Bot className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>CPU {shownRivalTile}/{totalTiles}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {speedTimerEnabled && turnSecondsLeft !== null && phase === 'answering' && (
            <div className="flex items-center gap-1 rounded-lg bg-[#121722]/85 border border-white/12 px-2 py-1 text-[11px] font-mono-num text-[#f0b949]">
              <Timer className="w-3 h-3" />
              <span>{turnSecondsLeft}s</span>
            </div>
          )}

          <div className="hidden sm:flex items-center gap-2 rounded-lg bg-[#121722]/85 border border-white/12 px-2.5 py-1 text-xs font-mono-num">
            <span className="text-[#5ee0a4]">×{streak}</span>
            <span className="text-white/20">|</span>
            <span className="text-[#f0b949] font-semibold">{score}</span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#121722]/85 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Serpent Ascent"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#121722]/85 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Prominent Floating Turn Banner (Matches Boss Duel Choreography) */}
      {floatingBanner && (
        <div
          key={floatingBanner.key}
          aria-live="polite"
          className="pointer-events-none absolute top-[50px] sm:top-[56px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-2rem)] animate-modal-rise"
        >
          <div
            className={`px-4 sm:px-5 py-2 rounded-xl border text-center shadow-[0_14px_34px_rgba(0,0,0,0.72)] ${
              floatingBanner.actor === 'rival'
                ? 'bg-[#2a1214]/94 border-[#e05d58]/75 text-[#ffeceb]'
                : floatingBanner.actor === 'surprise'
                  ? 'bg-[#261d0f]/94 border-[#f0b949]/80 text-[#fff4d6]'
                  : 'bg-[#10271e]/94 border-[#47c48d]/75 text-[#e8fff4]'
            }`}
          >
            <div className="font-display text-xs sm:text-sm font-bold tracking-wider leading-tight">
              {floatingBanner.headline}
            </div>
            <div className="text-[11px] sm:text-xs opacity-90 mt-0.5 leading-snug">
              {floatingBanner.detail}
            </div>
          </div>
        </div>
      )}

      {/* Responsive Square 6x6 Board Stage */}
      <div
        ref={stageRef}
        className="relative z-10 flex-1 min-h-0 overflow-hidden flex items-center justify-center px-1.5 sm:px-2 py-0.5 sm:py-1"
      >
        <div
          style={{ width: boardPx, height: boardPx }}
          className="relative rounded-xl border-2 border-[#d99b26]/50 bg-[#121722]/95 shadow-[0_14px_38px_rgba(0,0,0,0.6)] overflow-hidden shrink-0"
        >
          {/* Boustrophedon Tile Grid (6x6, 8x8, or 10x10) */}
          <div
            className={`grid w-full h-full ${
              boardSize === 10
                ? 'grid-cols-10 grid-rows-10'
                : boardSize === 8
                  ? 'grid-cols-8 grid-rows-8'
                  : 'grid-cols-6 grid-rows-6'
            }`}
          >
            {orderedCells.map(({ tile, isDark }) => {
              const surprise = surpriseMap.get(tile);
              const special = specialMap.get(tile);
              const isPendingHere = pendingSurpriseTile === tile;
              const isFinish = tile === totalTiles;
              const isStart = tile === 1;
              const isDense = boardSize >= 8;
              const isCompactBoard = boardPx < 205;

              return (
                <div
                  key={tile}
                  className={`relative border border-white/6 flex flex-col justify-between ${
                    isDense || isCompactBoard ? 'p-0.5' : 'p-1'
                  } ${
                    isFinish
                      ? 'bg-[#3b2c12]/90'
                      : isPendingHere
                        ? 'bg-[#463112]/95 ring-2 ring-inset ring-[#f0b949]'
                        : surprise?.status === 'unopened'
                          ? 'bg-[#251f16]/90'
                          : special && !special.triggered
                            ? special.kind === 'boost'
                              ? 'bg-[#192b24]/92'
                              : 'bg-[#152436]/92'
                            : isDark
                              ? 'bg-[#141b26]/92'
                              : 'bg-[#1c2534]/92'
                  }`}
                >
                  <span
                    className={`font-mono-num leading-none font-semibold ${
                      boardSize === 10
                        ? 'text-[7.5px] sm:text-[9px]'
                        : boardSize === 8
                          ? 'text-[8.5px] sm:text-[10px]'
                          : 'text-[9.5px] sm:text-[11px]'
                    } ${
                      isFinish
                        ? 'text-[#ffe59e]'
                        : isStart
                          ? 'text-[#5ee0a4]'
                          : 'text-[#e8e1d2]/60'
                    }`}
                  >
                    {tile}
                  </span>

                  {isFinish && (
                    <Crown
                      className={`${
                        isDense ? 'w-2.5 h-2.5 sm:w-3 sm:h-3' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'
                      } text-[#f0b949] self-end opacity-90`}
                    />
                  )}
                  {surprise?.status === 'unopened' && (
                    <span
                      title="Surprise Gate: Right answer raises a ladder, wrong spawns a snake"
                      className={`self-center font-display font-bold text-[#f0b949] ${
                        isDense ? 'text-[10px] sm:text-xs' : 'mb-0.5 text-xs sm:text-sm'
                      }`}
                    >
                      ?
                    </span>
                  )}
                  {!surprise && special && !special.triggered && (
                    <span
                      title={
                        special.kind === 'boost'
                          ? 'Speed Boost Tile (+3 tiles)'
                          : 'Frost Trap (freezes Computer next turn)'
                      }
                      className="self-end opacity-90"
                    >
                      {special.kind === 'boost' ? (
                        <Zap
                          className={`${
                            isDense ? 'w-2.5 h-2.5' : 'w-3 h-3'
                          } text-[#5ee0a4]`}
                        />
                      ) : (
                        <Snowflake
                          className={`${
                            isDense ? 'w-2.5 h-2.5' : 'w-3 h-3'
                          } text-[#7cc4ff]`}
                        />
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Vector Snakes & Ladders Overlay */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          >
            {board.links.map((link) => renderSvgLink(link))}
            {morphBurst && (() => {
              const mc = getTileCoords(morphBurst.tile, boardSize);
              const stroke = morphBurst.outcome === 'ladder' ? '#ffe680' : '#ff6b81';
              return (
                <g key={morphBurst.key}>
                  <circle
                    cx={mc.nx * 100}
                    cy={mc.ny * 100}
                    r="6.5"
                    fill="none"
                    stroke={stroke}
                    strokeWidth="1.2"
                    opacity="0.9"
                  />
                  <circle
                    cx={mc.nx * 100}
                    cy={mc.ny * 100}
                    r="10.5"
                    fill="none"
                    stroke={stroke}
                    strokeWidth="0.7"
                    strokeDasharray="2 1.8"
                    opacity="0.65"
                  />
                </g>
              );
            })()}
          </svg>

          {/* Smooth rAF-driven Player Token */}
          <div
            ref={playerTokenRef}
            style={{
              left: `${playerCoords.nx * 100 + (sameTile ? -2.6 : 0)}%`,
              top: `${playerCoords.ny * 100}%`,
              transform: 'translate(-50%, -50%) scale(1)',
            }}
            className="absolute z-20 pointer-events-none will-change-transform"
          >
            <div
              title={`You (Tile ${shownPlayerTile})`}
              className={`${
                boardSize >= 8
                  ? 'w-4 h-4 sm:w-5 sm:h-5'
                  : boardPx < 205
                    ? 'w-5 h-5 sm:w-7 sm:h-7'
                    : 'w-6 h-6 sm:w-7 sm:h-7'
              } rounded-full bg-[#2e8b63] border-2 border-[#ffe59e] text-white shadow-[0_4px_12px_rgba(0,0,0,0.7)] flex items-center justify-center ${
                activeActor === 'player' ? 'ring-2 ring-[#5ee0a4]/70' : ''
              }`}
            >
              <Shield className={boardSize >= 8 || boardPx < 205 ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current'} />
            </div>
          </div>

          {/* Smooth rAF-driven Computer Rival Token */}
          <div
            ref={rivalTokenRef}
            style={{
              left: `${rivalCoords.nx * 100 + (sameTile ? 2.6 : 0)}%`,
              top: `${rivalCoords.ny * 100}%`,
              transform: 'translate(-50%, -50%) scale(1)',
            }}
            className="absolute z-20 pointer-events-none will-change-transform"
          >
            <div
              title={`Computer (Tile ${shownRivalTile})`}
              className={`${
                boardSize >= 8
                  ? 'w-4 h-4 sm:w-5 sm:h-5'
                  : boardPx < 205
                    ? 'w-5 h-5 sm:w-7 sm:h-7'
                    : 'w-6 h-6 sm:w-7 sm:h-7'
              } rounded-full bg-[#c8413d] border-2 border-[#ffd4d2] text-white shadow-[0_4px_12px_rgba(0,0,0,0.7)] flex items-center justify-center ${
                activeActor === 'rival' ? 'ring-2 ring-[#ff8a86]/70' : ''
              }`}
            >
              <Bot className={boardSize >= 8 || boardPx < 205 ? 'w-2.5 h-2.5' : 'w-3 h-3 sm:w-3.5 sm:h-3.5'} />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Die & Choreographed Turn Status Strip */}
      <footer className="relative z-20 px-2 sm:px-4 pb-1 sm:pb-2.5 pt-0.5 sm:pt-1 shrink-0">
        <div
          className={`max-w-lg mx-auto rounded-xl border px-2 sm:px-3 py-1 sm:py-2 flex items-center gap-2 sm:gap-3 transition-colors ${
            pendingSurpriseTile && phase === 'answering'
              ? 'bg-[#2a1f10]/95 border-[#f0b949]/75'
              : turnBanner?.actor === 'rival'
                ? 'bg-[#261417]/95 border-[#e0584f]/55'
                : turnBanner?.actor === 'surprise'
                  ? 'bg-[#2a1f10]/95 border-[#f0b949]/70'
                  : 'bg-[#121722]/90 border-white/12'
          }`}
        >
          <DiceFace value={diceValue} rolling={diceRolling} tone={diceTone} />

          <div className="flex-1 min-w-0">
            {pendingSurpriseTile && phase === 'answering' ? (
              <>
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-display font-bold text-[#f0b949]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">SURPRISE GATE ON TILE {pendingSurpriseTile}</span>
                </div>
                <p className="text-[10.5px] sm:text-xs text-[#f3efe6]/82 truncate">
                  Answer right to conjure a Ladder up, or miss and slide down a Snake!
                </p>
              </>
            ) : turnBanner ? (
              <>
                <div
                  className={`text-[11px] sm:text-xs font-display font-bold truncate ${
                    turnBanner.actor === 'rival'
                      ? 'text-[#f28480]'
                      : turnBanner.actor === 'surprise'
                        ? 'text-[#f0b949]'
                        : 'text-[#5ee0a4]'
                  }`}
                >
                  {turnBanner.headline}
                </div>
                <p className="text-[10.5px] sm:text-xs text-[#f3efe6]/80 truncate">
                  {turnBanner.detail}
                </p>
              </>
            ) : (
              <>
                <div className="text-[11px] sm:text-xs font-display font-semibold text-[#f0b949] truncate">
                  YOUR TURN · READY TO ROLL
                </div>
                <p className="text-[10.5px] sm:text-xs text-[#f3efe6]/75 truncate">
                  Answer A–D cleanly to roll 1–6 and race Computer to Tile {totalTiles}
                </p>
              </>
            )}
          </div>
        </div>
      </footer>
    </section>
  );
}
