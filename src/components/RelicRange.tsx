import { useEffect, useRef } from 'react';
import { Heart, Pause, Volume2, VolumeX } from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicRangeProps {
  level?: number;
  turnNumber: number;
  targetGoal: number;
  clearedCount: number;
  lives: number;
  maxLives: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  shotTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onHitTarget: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface DynamicTargetDef {
  key: AnswerKey;
  rx: number;
  ry: number;
  sizeScale: number;
  pillarWidthScale: number;
  tiltRad: number;
  floating: boolean;
  color: string;
  trim: string;
  phaseOffset: number;
}

interface Projectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  trail: Array<{ x: number; y: number }>;
  targetKey?: AnswerKey;
  source: 'drag' | 'auto';
}

interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  kind: 'shard' | 'spark' | 'ring' | 'dust';
  rot: number;
  vrot: number;
}

interface CanvasFloat {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const KEY_PALETTE: Record<AnswerKey, { color: string; trim: string }> = {
  A: { color: '#d99b26', trim: '#ffe299' },
  B: { color: '#3b82d6', trim: '#a9d3ff' },
  C: { color: '#2e9e6d', trim: '#9ef0c8' },
  D: { color: '#c94c46', trim: '#ffb5b0' },
};

/**
 * Generates fresh randomized target sizes, elevations, horizontal lane order,
 * pillar widths, and tilt orientations for every turn so the range stays playful.
 */
function generateTurnTargets(): DynamicTargetDef[] {
  const keys: AnswerKey[] = ['A', 'B', 'C', 'D'];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }

  // Spread across 4 safe horizontal lanes (keeps every target clear of HUD edges & mobile thumbs)
  const baseLanes = [0.44, 0.59, 0.74, 0.88];
  // Alternating vertical bands guarantee readable separation on compact mobile viewports too
  const elevationBands =
    Math.random() > 0.5 ? [0.62, 0.34, 0.56, 0.31] : [0.34, 0.63, 0.32, 0.58];

  return keys.map((key, idx) => {
    const palette = KEY_PALETTE[key];
    const rx = baseLanes[idx] + (Math.random() - 0.5) * 0.035;
    const ry = Math.min(0.66, Math.max(0.28, elevationBands[idx] + (Math.random() - 0.5) * 0.09));
    return {
      key,
      rx,
      ry,
      sizeScale: 0.86 + Math.random() * 0.3, // Noticeable varied target scale
      pillarWidthScale: 0.72 + Math.random() * 0.58, // Skinny obelisks to stout pedestals
      tiltRad: (Math.random() - 0.5) * 0.24, // Up to ±7° lean / orientation shift
      floating: idx % 2 === 1 ? Math.random() > 0.45 : Math.random() > 0.78,
      color: palette.color,
      trim: palette.trim,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  });
}

export function RelicRange({
  level = 1,
  turnNumber,
  targetGoal,
  clearedCount,
  lives,
  maxLives,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  shotTrigger,
  muted,
  onToggleMute,
  onPause,
  onHitTarget,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicRangeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onHitTargetRef = useRef(onHitTarget);
  const phaseRef = useRef(phase);
  const correctKeyRef = useRef(correctKey);
  const selectedKeyRef = useRef(selectedKey);
  const streakRef = useRef(streak);
  const clearedCountRef = useRef(clearedCount);
  const levelRef = useRef(level);
  const turnNumberRef = useRef(turnNumber);

  useEffect(() => {
    onHitTargetRef.current = onHitTarget;
  }, [onHitTarget]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    correctKeyRef.current = correctKey;
  }, [correctKey]);
  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);
  useEffect(() => {
    streakRef.current = streak;
  }, [streak]);
  useEffect(() => {
    clearedCountRef.current = clearedCount;
  }, [clearedCount]);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);
  useEffect(() => {
    turnNumberRef.current = turnNumber;
  }, [turnNumber]);

  // Mutable simulation state (zero React re-renders per frame)
  const simRef = useRef({
    width: 720,
    height: 520,
    time: 0,
    hitstop: 0,
    shake: 0,
    dragging: false,
    pullX: 0,
    pullY: 0,
    hoveredKey: null as AnswerKey | null,
    lockOnKey: null as AnswerKey | null,
    targetDefs: generateTurnTargets(),
    projectile: {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      trail: [],
      source: 'drag',
    } as Projectile,
    particles: [] as DebrisParticle[],
    floats: [] as CanvasFloat[],
    wobble: { A: 0, B: 0, C: 0, D: 0 } as Record<AnswerKey, number>,
    shattered: { A: false, B: false, C: false, D: false } as Record<AnswerKey, boolean>,
    bgFlash: 0,
    bgFlashColor: '#f0b949',
    lastShotId: 0,
    lastLayoutTurn: -1,
    bandRecoilX: 0,
    bandRecoilY: 0,
    bandRecoilVx: 0,
    bandRecoilVy: 0,
    windStreaks: Array.from({ length: 14 }, () => ({
      x: Math.random() * 720,
      y: 65 + Math.random() * 260,
      len: 28 + Math.random() * 44,
      alpha: 0.14 + Math.random() * 0.22,
    })),
  });

  // Randomize pillar positions, sizes, and orientations every single new question turn
  useEffect(() => {
    const sim = simRef.current;
    if (phase === 'answering') {
      if (sim.lastLayoutTurn !== turnNumber) {
        sim.targetDefs = generateTurnTargets();
        sim.lastLayoutTurn = turnNumber;
      }
      sim.shattered = { A: false, B: false, C: false, D: false };
      sim.wobble = { A: 0, B: 0, C: 0, D: 0 };
      sim.projectile.active = false;
      sim.projectile.trail = [];
      sim.lockOnKey = null;
    }
  }, [turnNumber, phase]);

  const getGeometry = (w: number, h: number, time: number, cleared: number) => {
    const isCompact = w < 520 || h < 380;
    const isShortMobile = h < 300;
    const anchorX = Math.max(isCompact ? 54 : 84, w * (isCompact ? 0.15 : 0.165));
    const groundY = Math.min(h - (isShortMobile ? 28 : isCompact ? 34 : 42), h * (isCompact ? 0.85 : 0.84));
    const anchorY = Math.min(groundY - (isShortMobile ? 36 : isCompact ? 46 : 62), Math.max(isShortMobile ? 94 : 122, h * 0.63));
    const maxPull = isCompact
      ? Math.min(88, Math.max(52, anchorX - 8))
      : Math.min(120, Math.max(82, w * 0.155));
    const gravity = 760 * (h / 520);
    // Calibrated so pulling ~75% of maxPull comfortably reaches lane D even on narrow phones
    const launchScale = (1.22 * Math.sqrt(gravity * w * 0.84)) / maxPull;
    const orbR = Math.max(9, Math.min(16, Math.min(w, h) * 0.032));
    const baseTargetR = isShortMobile
      ? Math.max(17, Math.min(23, Math.min(w, h) * 0.088))
      : isCompact
        ? Math.max(20, Math.min(26, Math.min(w, h) * 0.068))
        : Math.max(24, Math.min(34, Math.min(w, h) * 0.056));
    const lv = levelRef.current;
    const bobAmp =
      lv >= 3
        ? isShortMobile
          ? 8 + Math.min(16, lv * 0.9)
          : isCompact
            ? 12 + Math.min(24, lv * 1.3)
            : 16 + Math.min(34, lv * 1.7)
        : cleared >= 4
          ? isShortMobile
            ? 6
            : isCompact
              ? 9
              : 13
          : cleared >= 2
            ? 5
            : 2.5;
    const bobSpeed = 1.15 + cleared * 0.08 + Math.min(2.2, Math.max(0, lv - 1) * 0.14);
    const windAx =
      lv >= 6
        ? (turnNumberRef.current % 2 === 0 ? 1 : -1) * Math.min(240, 48 + lv * 11)
        : 0;

    const topSafeY = Math.max(isShortMobile ? 42 : isCompact ? 64 : 74, baseTargetR + (isShortMobile ? 22 : 48));
    const botSafeY = Math.max(topSafeY + 28, groundY - baseTargetR - (isShortMobile ? 10 : 14));

    const targets = simRef.current.targetDefs.map((def) => {
      const r = baseTargetR * def.sizeScale;
      const x = Math.min(w - r - 12, Math.max(anchorX + r + (isCompact ? 56 : 95), w * def.rx));
      const rawY =
        h * def.ry +
        Math.sin(time * bobSpeed + def.phaseOffset) *
          bobAmp;
      const y = Math.min(botSafeY, Math.max(topSafeY, rawY));
      return { ...def, x, y, r };
    });

    // Gentle separation pass so dynamic pillars never overlap each other on mobile screens
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < targets.length; i++) {
        for (let j = i + 1; j < targets.length; j++) {
          const a = targets[i];
          const b = targets[j];
          const minDist = a.r + b.r + (isCompact ? 10 : 18);
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.1 && dist < minDist) {
            const push = (minDist - dist) * 0.5;
            const ny = dy / dist;
            a.y = Math.min(botSafeY, Math.max(topSafeY, a.y - ny * push));
            b.y = Math.min(botSafeY, Math.max(topSafeY, b.y + ny * push));
          }
        }
      }
    }

    return { anchorX, anchorY, groundY, maxPull, gravity, windAx, launchScale, orbR, baseTargetR, isCompact, targets };
  };

  const getShieldBlockers = (
    tx: number,
    ty: number,
    r: number,
    phaseOffset: number,
    time: number,
    lv: number
  ): Array<{ x: number; y: number; r: number }> => {
    if (lv < 9) return [];
    const ang = time * Math.min(4.6, 2.2 + (lv - 9) * 0.18) + phaseOffset;
    const dist = r + 13;
    const sr = 6.5;
    const list = [{ x: tx + Math.cos(ang) * dist, y: ty + Math.sin(ang) * dist, r: sr }];
    if (lv >= 12) {
      list.push({
        x: tx + Math.cos(ang + Math.PI) * dist,
        y: ty + Math.sin(ang + Math.PI) * dist,
        r: sr,
      });
    }
    return list;
  };

  /** Checks if a given slingshot drag vector will hit a target along its predicted arc */
  const predictArcHit = (
    geom: ReturnType<typeof getGeometry>,
    startX: number,
    startY: number,
    vx: number,
    vy: number
  ): AnswerKey | null => {
    const pad = geom.orbR + (geom.isCompact ? 12 : 8);
    for (let i = 1; i <= 34; i++) {
      const t = i * 0.032;
      const px = startX + vx * t + 0.5 * geom.windAx * t * t;
      const py = startY + vy * t + 0.5 * geom.gravity * t * t;
      if (py > geom.groundY || px > geom.targets[geom.targets.length - 1].x + 90) break;
      for (const target of geom.targets) {
        const dx = px - target.x;
        const dy = py - target.y;
        const hr = target.r + pad;
        if (dx * dx + dy * dy <= hr * hr) {
          return target.key;
        }
      }
    }
    return null;
  };

  const spawnBurst = (
    cx: number,
    cy: number,
    count: number,
    color: string,
    kind: DebrisParticle['kind'],
    speed: number
  ) => {
    const list = simRef.current.particles;
    if (kind === 'ring') {
      list.push({
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        size: 16,
        life: 0,
        maxLife: 0.45,
        color,
        gravity: 0,
        kind: 'ring',
        rot: 0,
        vrot: 0,
      });
      return;
    }
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.35 + Math.random() * 0.8);
      list.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - (kind === 'dust' ? 40 : 120),
        size: kind === 'shard' ? 5 + Math.random() * 6 : 2.5 + Math.random() * 4,
        life: 0,
        maxLife: kind === 'dust' ? 0.55 + Math.random() * 0.35 : 0.45 + Math.random() * 0.45,
        color,
        gravity: kind === 'dust' ? 60 : 540,
        kind,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
      });
    }
  };

  const fireAutoShotAt = (key: AnswerKey, fromCanvas: boolean) => {
    const sim = simRef.current;
    const geom = getGeometry(sim.width, sim.height, sim.time, clearedCountRef.current);
    const target = geom.targets.find((t) => t.key === key);
    if (!target) return;

    const dx = target.x - geom.anchorX;
    const dy = target.y - geom.anchorY;
    const flightTime = Math.max(0.44, Math.min(0.7, 0.34 + (dx / Math.max(260, sim.width)) * 0.42));
    const vx = (dx - 0.5 * geom.windAx * flightTime * flightTime) / flightTime;
    const vy = (dy - 0.5 * geom.gravity * flightTime * flightTime) / flightTime;

    sim.dragging = false;
    sim.lockOnKey = null;
    sim.projectile = {
      active: true,
      x: geom.anchorX,
      y: geom.anchorY,
      vx,
      vy,
      trail: [],
      targetKey: key,
      source: fromCanvas ? 'drag' : 'auto',
    };
    soundEngine.playLaunch();
  };

  const triggerImpactVisual = (key: AnswerKey, isCorrect: boolean, tx: number, ty: number) => {
    const sim = simRef.current;
    const palette = KEY_PALETTE[key];
    sim.hitstop = isCorrect ? 0.05 : 0.04;
    sim.shake = isCorrect ? 10 : 12;
    sim.bgFlash = 0.25;
    sim.bgFlashColor = isCorrect ? '#f0b949' : '#e0534d';
    sim.wobble[key] = 1;

    if (isCorrect) {
      sim.shattered[key] = true;
      spawnBurst(tx, ty, 1, '#f0b949', 'ring', 0);
      spawnBurst(tx, ty, 20, palette.color, 'shard', 290);
      spawnBurst(tx, ty, 26, '#fff0ba', 'spark', 320);
      sim.floats.push({
        x: tx,
        y: ty - 28,
        vy: -56,
        text: streakRef.current >= 2 ? `HIT! ×${streakRef.current + 1}` : 'BULLSEYE!',
        color: '#ffe08a',
        life: 0,
        maxLife: 1.05,
      });
      soundEngine.playTargetShatter(true);
    } else {
      spawnBurst(tx, ty, 1, '#e0534d', 'ring', 0);
      spawnBurst(tx, ty, 14, '#e0534d', 'shard', 210);
      spawnBurst(tx, ty, 14, '#ffd0cc', 'spark', 190);
      sim.floats.push({
        x: tx,
        y: ty - 28,
        vy: -44,
        text: 'WRONG −1 LIFE',
        color: '#ff9691',
        life: 0,
        maxLife: 1.05,
      });
      soundEngine.playTargetShatter(false);
    }
  };

  // Trigger auto-launch whenever user answers from Question Desk / keyboard 1–4
  useEffect(() => {
    if (!shotTrigger || shotTrigger.id === simRef.current.lastShotId) return;
    simRef.current.lastShotId = shotTrigger.id;
    if (!shotTrigger.fromCanvas) {
      fireAutoShotAt(shotTrigger.key, false);
    }
  });

  // Main isolated 60fps canvas simulation & rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      simRef.current.width = w;
      simRef.current.height = h;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastNow = performance.now();

    const loop = (now: number) => {
      const rawDt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      const sim = simRef.current;
      const w = sim.width;
      const h = sim.height;

      if (sim.hitstop > 0) {
        sim.hitstop = Math.max(0, sim.hitstop - rawDt);
      } else {
        sim.time += rawDt;

        (['A', 'B', 'C', 'D'] as AnswerKey[]).forEach((k) => {
          sim.wobble[k] = Math.max(0, sim.wobble[k] - rawDt * 2.4);
        });
        sim.bgFlash = Math.max(0, sim.bgFlash - rawDt * 1.4);

        // Elastic sling band snapback spring
        if (!sim.dragging) {
          const springK = 240;
          const damp = 14;
          sim.bandRecoilVx += (-springK * sim.bandRecoilX - damp * sim.bandRecoilVx) * rawDt;
          sim.bandRecoilVy += (-springK * sim.bandRecoilY - damp * sim.bandRecoilVy) * rawDt;
          sim.bandRecoilX += sim.bandRecoilVx * rawDt;
          sim.bandRecoilY += sim.bandRecoilVy * rawDt;
          if (
            Math.abs(sim.bandRecoilX) < 0.1 &&
            Math.abs(sim.bandRecoilVx) < 0.5 &&
            Math.abs(sim.bandRecoilY) < 0.1 &&
            Math.abs(sim.bandRecoilVy) < 0.5
          ) {
            sim.bandRecoilX = 0;
            sim.bandRecoilY = 0;
            sim.bandRecoilVx = 0;
            sim.bandRecoilVy = 0;
          }
        }

        const geom = getGeometry(w, h, sim.time, clearedCountRef.current);
        if (Math.abs(geom.windAx) > 1) {
          for (const ws of sim.windStreaks) {
            ws.x += geom.windAx * 1.35 * rawDt;
            if (ws.x > w + 60) {
              ws.x = -ws.len - 10;
              ws.y = 65 + Math.random() * Math.max(120, geom.groundY - 120);
            } else if (ws.x < -ws.len - 60) {
              ws.x = w + 10;
              ws.y = 65 + Math.random() * Math.max(120, geom.groundY - 120);
            }
          }
        }

        // Update projectile physics
        const p = sim.projectile;
        if (p.active) {
          p.vx += geom.windAx * rawDt;
          p.vy += geom.gravity * rawDt;
          p.x += p.vx * rawDt;
          p.y += p.vy * rawDt;
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 22) p.trail.shift();

          let hit = false;
          const hitPad = geom.orbR + (geom.isCompact ? 12 : 7);

          // Orbiting stone shields physically deflect manual sling shots on Lv 9+
          if (p.source === 'drag' && levelRef.current >= 9 && phaseRef.current === 'answering') {
            for (const target of geom.targets) {
              if (sim.shattered[target.key]) continue;
              const blockers = getShieldBlockers(
                target.x,
                target.y,
                target.r,
                target.phaseOffset,
                sim.time,
                levelRef.current
              );
              let deflected = false;
              for (const b of blockers) {
                const bdx = p.x - b.x;
                const bdy = p.y - b.y;
                const br = geom.orbR + b.r;
                if (bdx * bdx + bdy * bdy <= br * br) {
                  deflected = true;
                  hit = true;
                  p.active = false;
                  p.trail = [];
                  spawnBurst(b.x, b.y, 12, '#ffe59e', 'spark', 190);
                  soundEngine.playBounce();
                  sim.floats.push({
                    x: Math.min(w - 80, Math.max(80, b.x)),
                    y: Math.max(64, b.y - 18),
                    vy: -38,
                    text: 'Shield Blocked!',
                    color: '#ffe59e',
                    life: 0,
                    maxLife: 0.9,
                  });
                  break;
                }
              }
              if (deflected) break;
            }
          }

          if (!hit) {
            for (const target of geom.targets) {
              if (p.source === 'auto' && p.targetKey && target.key !== p.targetKey) {
                continue;
              }
              const dx = p.x - target.x;
              const dy = p.y - target.y;
              const hitRadius = target.r + hitPad;
              if (dx * dx + dy * dy <= hitRadius * hitRadius) {
                hit = true;
                p.active = false;
                p.trail = [];
                const isCorrect = target.key === correctKeyRef.current;
                triggerImpactVisual(target.key, isCorrect, target.x, target.y);
                if (p.source === 'drag' && phaseRef.current === 'answering') {
                  onHitTargetRef.current(target.key);
                }
                break;
              }
            }
          }

          if (!hit && p.y >= geom.groundY - geom.orbR) {
            p.active = false;
            p.trail = [];
            spawnBurst(p.x, geom.groundY - 4, 10, '#d9cbb0', 'dust', 95);
            soundEngine.playBounce();
            sim.floats.push({
              x: Math.min(w - 75, Math.max(75, p.x)),
              y: geom.groundY - 26,
              vy: -34,
              text: 'Shoot again',
              color: '#f3efe6',
              life: 0,
              maxLife: 0.85,
            });
          } else if (!hit && (p.x > w + 60 || p.x < -60 || p.y > h + 80)) {
            p.active = false;
            p.trail = [];
          }
        }

        // Update particles
        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const pt = sim.particles[i];
          pt.life += rawDt;
          if (pt.life >= pt.maxLife) {
            sim.particles.splice(i, 1);
            continue;
          }
          pt.vy += pt.gravity * rawDt;
          pt.x += pt.vx * rawDt;
          pt.y += pt.vy * rawDt;
          pt.rot += pt.vrot * rawDt;
        }

        // Update floating text
        for (let i = sim.floats.length - 1; i >= 0; i--) {
          const fl = sim.floats[i];
          fl.life += rawDt;
          if (fl.life >= fl.maxLife) {
            sim.floats.splice(i, 1);
            continue;
          }
          fl.y += fl.vy * rawDt;
          fl.vy *= 0.94;
        }
      }

      // Apply camera shake
      if (containerRef.current) {
        if (sim.shake > 0.25) {
          const sx = (Math.random() - 0.5) * sim.shake * 1.8;
          const sy = (Math.random() - 0.5) * sim.shake * 1.4;
          containerRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          sim.shake *= Math.pow(0.002, rawDt);
        } else {
          sim.shake = 0;
          containerRef.current.style.transform = 'translate3d(0, 0, 0)';
        }
      }

      // ---- DRAW SCENE ----
      const geom = getGeometry(w, h, sim.time, clearedCountRef.current);
      ctx.clearRect(0, 0, w, h);

      if (sim.bgFlash > 0) {
        ctx.save();
        ctx.globalAlpha = sim.bgFlash * 0.45;
        ctx.fillStyle = sim.bgFlashColor;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Ground stone terrace ledge
      const gradGround = ctx.createLinearGradient(0, geom.groundY, 0, h);
      gradGround.addColorStop(0, 'rgba(32, 30, 26, 0.88)');
      gradGround.addColorStop(1, 'rgba(12, 14, 18, 0.98)');
      ctx.fillStyle = gradGround;
      ctx.fillRect(0, geom.groundY, w, h - geom.groundY);
      ctx.strokeStyle = 'rgba(240, 185, 73, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, geom.groundY);
      ctx.lineTo(w, geom.groundY);
      ctx.stroke();

      // Update live trajectory lock-on preview during drag
      const orbX = sim.dragging ? geom.anchorX + sim.pullX : geom.anchorX;
      const orbY = sim.dragging ? geom.anchorY + sim.pullY : geom.anchorY;
      sim.lockOnKey = sim.dragging
        ? predictArcHit(
            geom,
            orbX,
            orbY,
            -sim.pullX * geom.launchScale,
            -sim.pullY * geom.launchScale
          )
        : null;

      // Draw Target Pillars & Rune Orbs (with dynamic sizes, widths, and tilts!)
      for (const target of geom.targets) {
        const isResolved = phaseRef.current === 'resolved';
        const isCorrect = target.key === correctKeyRef.current;
        const isPicked = target.key === selectedKeyRef.current;
        const isShattered = sim.shattered[target.key];
        const isLocked = sim.lockOnKey === target.key && !isResolved;
        const isHover = (sim.hoveredKey === target.key || isLocked) && !isResolved;
        const wobbleAmt = sim.wobble[target.key] * Math.sin(sim.time * 48) * 7;
        const tx = target.x + wobbleAmt;
        const ty = target.y;

        // Angled / tilted carved stone pillar (or floating ruin stone!)
        const pw = target.r * 0.9 * target.pillarWidthScale;
        if (target.floating) {
          // Hovering rune pedestal block under floating targets
          ctx.save();
          ctx.translate(tx, ty + target.r * 0.98);
          ctx.rotate(target.tiltRad * 0.8);
          ctx.fillStyle = 'rgba(42, 46, 56, 0.88)';
          ctx.strokeStyle = 'rgba(224, 200, 148, 0.48)';
          ctx.lineWidth = 1.6;
          ctx.fillRect(-pw * 0.72, 0, pw * 1.44, 11);
          ctx.strokeRect(-pw * 0.72, 0, pw * 1.44, 11);
          ctx.restore();
        } else {
          const pillarTop = ty + target.r * 0.65;
          const pillarHeight = geom.groundY - pillarTop + 12;
          if (pillarHeight > 6) {
            ctx.save();
            ctx.translate(tx, pillarTop);
            ctx.rotate(target.tiltRad);
            const pGrad = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
            pGrad.addColorStop(0, 'rgba(26, 30, 38, 0.88)');
            pGrad.addColorStop(0.5, 'rgba(72, 68, 58, 0.88)');
            pGrad.addColorStop(1, 'rgba(20, 22, 28, 0.92)');
            ctx.fillStyle = pGrad;
            ctx.fillRect(-pw / 2, 0, pw, pillarHeight);
            // Pillar cap trim
            ctx.fillStyle = 'rgba(228, 202, 148, 0.45)';
            ctx.fillRect(-pw * 0.64, -2, pw * 1.28, 6);
            // Subtle stone seam lines
            ctx.strokeStyle = 'rgba(15, 18, 24, 0.4)';
            ctx.lineWidth = 1.2;
            for (let sy = 26; sy < pillarHeight - 10; sy += 28) {
              ctx.beginPath();
              ctx.moveTo(-pw / 2, sy);
              ctx.lineTo(pw / 2, sy);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Glow beacon on resolved correct target
        if (isResolved && isCorrect) {
          const pulse = 0.55 + Math.sin(sim.time * 6) * 0.25;
          ctx.save();
          ctx.strokeStyle = `rgba(94, 224, 164, ${pulse.toFixed(3)})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(tx, ty, target.r + 10 + Math.sin(sim.time * 5) * 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (isShattered && isResolved) {
          // Cracked pedestal remnant + crisp check emblem
          ctx.save();
          ctx.fillStyle = 'rgba(28, 32, 42, 0.85)';
          ctx.strokeStyle = 'rgba(94, 224, 164, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tx - pw * 0.55, ty + 16);
          ctx.lineTo(tx - pw * 0.25, ty + 4);
          ctx.lineTo(tx + 4, ty + 11);
          ctx.lineTo(tx + pw * 0.5, ty + 3);
          ctx.lineTo(tx + pw * 0.55, ty + 20);
          ctx.lineTo(tx - pw * 0.55, ty + 20);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(94, 224, 164, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(tx, ty, target.r * 0.82, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#8ef0c2';
          ctx.font = `700 ${Math.round(target.r * 0.68)}px Cinzel, Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', tx, ty + 1);
          ctx.restore();
          continue;
        }

        // Lock-on or hover reticle ring
        if (isHover) {
          ctx.save();
          ctx.strokeStyle = isLocked ? '#ffd978' : 'rgba(255, 232, 168, 0.78)';
          ctx.lineWidth = isLocked ? 4 : 3;
          if (isLocked) ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(tx, ty, target.r + (isLocked ? 11 : 8), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Target shadow
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(tx, ty + target.r * 0.85, target.r * 0.76, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Painted medallion crest (subtle tilt matches pillar orientation)
        const fillMain =
          isResolved && isCorrect
            ? '#258a5f'
            : isResolved && isPicked && !isCorrect
              ? '#b23834'
              : target.color;
        const orbGrad = ctx.createRadialGradient(
          tx - target.r * 0.28,
          ty - target.r * 0.3,
          3,
          tx,
          ty,
          target.r
        );
        orbGrad.addColorStop(0, target.trim);
        orbGrad.addColorStop(0.45, fillMain);
        orbGrad.addColorStop(1, '#14171f');

        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(target.tiltRad * 0.35);
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(0, 0, target.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isLocked ? '#ffe89c' : isResolved && isCorrect ? '#8ef0c2' : '#f7f0df';
        ctx.lineWidth = isHover ? 3.5 : 2.5;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, target.r * 0.75, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fffdf8';
        ctx.font = `700 ${Math.round(target.r * 0.8)}px Cinzel, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(target.key, 0, 1.5);
        ctx.restore();

        // Level 9+ Orbiting Stone Shield Blockers (2nd shield added at Lv 12+)
        if (levelRef.current >= 9 && !isResolved) {
          const blockers = getShieldBlockers(tx, ty, target.r, target.phaseOffset, sim.time, levelRef.current);
          for (const b of blockers) {
            ctx.save();
            ctx.fillStyle = '#9aa8bd';
            ctx.strokeStyle = '#ffe59e';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Animated Crosswind Streaks + Indicator on Canvas (Lv 6+)
      if (Math.abs(geom.windAx) > 1) {
        const arrowDir = geom.windAx > 0 ? 1 : -1;
        ctx.save();
        for (const ws of sim.windStreaks) {
          ctx.strokeStyle = `rgba(156, 211, 255, ${ws.alpha.toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ws.x, ws.y);
          ctx.lineTo(ws.x + ws.len * arrowDir, ws.y + Math.sin(ws.x * 0.03) * 3);
          ctx.stroke();
        }
        const wx = w * 0.5;
        const wy = 48;
        ctx.fillStyle = 'rgba(18, 24, 34, 0.82)';
        ctx.strokeStyle = 'rgba(124, 196, 255, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(wx - 54, wy - 11, 108, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#9cd3ff';
        ctx.font = '600 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(arrowDir > 0 ? 'WIND >>>' : '<<< WIND', wx, wy + 0.5);
        ctx.restore();
      }

      // Draw Slingshot Pedestal & Wooden Fork with elastic snapback band
      const backForkX = geom.anchorX - (geom.isCompact ? 8 : 10);
      const frontForkX = geom.anchorX + (geom.isCompact ? 8 : 10);
      const forkTopY = geom.anchorY;
      const forkBaseY = geom.groundY;
      const pouchX = sim.dragging ? orbX : geom.anchorX + sim.bandRecoilX;
      const pouchY = sim.dragging ? orbY : geom.anchorY + sim.bandRecoilY;

      ctx.save();
      ctx.strokeStyle = '#6c4928';
      ctx.lineWidth = geom.isCompact ? 11 : 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(geom.anchorX, forkBaseY);
      ctx.lineTo(geom.anchorX, forkTopY + 30);
      ctx.stroke();

      ctx.strokeStyle = '#4e331b';
      ctx.lineWidth = geom.isCompact ? 8 : 10;
      ctx.beginPath();
      ctx.moveTo(geom.anchorX, forkTopY + 34);
      ctx.lineTo(backForkX, forkTopY);
      ctx.stroke();

      ctx.strokeStyle = '#d9b56c';
      ctx.lineWidth = geom.isCompact ? 3 : 4;
      ctx.beginPath();
      ctx.moveTo(backForkX, forkTopY + 2);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();

      // Predicted parabolic arc while dragging (accounts for crosswind too!)
      if (sim.dragging) {
        const vx = -sim.pullX * geom.launchScale;
        const vy = -sim.pullY * geom.launchScale;
        const isLocked = Boolean(sim.lockOnKey);
        for (let i = 1; i <= 24; i++) {
          const t = i * 0.038;
          const px = orbX + vx * t + 0.5 * geom.windAx * t * t;
          const py = orbY + vy * t + 0.5 * geom.gravity * t * t;
          if (py > geom.groundY || px > w) break;
          ctx.fillStyle = isLocked
            ? `rgba(255, 224, 110, ${Math.max(0.2, 0.98 - i * 0.032).toFixed(3)})`
            : `rgba(255, 240, 200, ${Math.max(0.14, 0.88 - i * 0.035).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2, (isLocked ? 4.8 : 4.2) - i * 0.12), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!sim.projectile.active) {
        // Stitched leather pouch cradling the orb
        if (sim.dragging) {
          const pullAngle = Math.atan2(orbY - forkTopY, orbX - geom.anchorX);
          ctx.save();
          ctx.translate(orbX, orbY);
          ctx.rotate(pullAngle);
          ctx.fillStyle = '#4e2f16';
          ctx.strokeStyle = '#c49450';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(-geom.orbR * 0.35, 0, geom.orbR * 0.58, geom.orbR * 1.12, 0, -Math.PI * 0.65, Math.PI * 0.65);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        const orbGrad = ctx.createRadialGradient(orbX - 4, orbY - 5, 2, orbX, orbY, geom.orbR);
        orbGrad.addColorStop(0, '#fff8dd');
        orbGrad.addColorStop(0.5, '#f0b949');
        orbGrad.addColorStop(1, '#8c5a0a');
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(orbX, orbY, geom.orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 2;
        ctx.stroke();

        if (!sim.dragging && phaseRef.current === 'answering') {
          const rPulse = geom.orbR + 6 + Math.sin(sim.time * 3.5) * 3;
          ctx.strokeStyle = 'rgba(240, 185, 73, 0.55)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(orbX, orbY, rPulse, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.strokeStyle = '#f0cb82';
      ctx.lineWidth = geom.isCompact ? 3 : 4;
      ctx.beginPath();
      ctx.moveTo(pouchX, pouchY);
      ctx.lineTo(frontForkX, forkTopY + 2);
      ctx.stroke();

      ctx.strokeStyle = '#8b5f35';
      ctx.lineWidth = geom.isCompact ? 8 : 10;
      ctx.beginPath();
      ctx.moveTo(geom.anchorX, forkTopY + 34);
      ctx.lineTo(frontForkX, forkTopY);
      ctx.stroke();

      ctx.strokeStyle = '#e0ae47';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(geom.anchorX - 7, forkTopY + 38);
      ctx.lineTo(geom.anchorX + 7, forkTopY + 38);
      ctx.stroke();
      ctx.restore();

      // Active projectile + comet trail
      const proj = sim.projectile;
      if (proj.active) {
        for (let i = 0; i < proj.trail.length; i++) {
          const tr = proj.trail[i];
          const frac = (i + 1) / proj.trail.length;
          ctx.fillStyle = `rgba(255, 214, 102, ${(frac * 0.55).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, geom.orbR * 0.65 * frac, 0, Math.PI * 2);
          ctx.fill();
        }
        const pg = ctx.createRadialGradient(proj.x - 4, proj.y - 4, 2, proj.x, proj.y, geom.orbR);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.55, '#f0b949');
        pg.addColorStop(1, '#9c640d');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, geom.orbR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Debris & spark particles
      for (const pt of sim.particles) {
        const t = pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        if (pt.kind === 'ring') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1, 5 * (1 - t));
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size + t * 80, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pt.kind === 'shard') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.72);
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Floating callouts
      for (const fl of sim.floats) {
        const t = fl.life / fl.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        ctx.font = '700 17px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(fl.text, fl.x + 1, fl.y + 2);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'answering' || simRef.current.projectile.active) return;
    const { x, y } = getLocalPoint(e);
    const sim = simRef.current;
    const geom = getGeometry(sim.width, sim.height, sim.time, clearedCountRef.current);

    // 1. Direct tap/click on any target pillar A–D (auto-fires graceful ballistic lob!)
    for (const target of geom.targets) {
      const dx = x - target.x;
      const dy = y - target.y;
      if (dx * dx + dy * dy <= (target.r + 18) * (target.r + 18)) {
        fireAutoShotAt(target.key, true);
        return;
      }
    }

    // 2. Generous slingshot drag capture: anywhere on the left ~38% of the range or near the fork
    const adx = x - geom.anchorX;
    const ady = y - geom.anchorY;
    if (x <= sim.width * 0.38 || adx * adx + ady * ady <= 105 * 105) {
      sim.dragging = true;
      const dist = Math.hypot(adx, ady);
      if (dist > geom.maxPull) {
        sim.pullX = (adx / dist) * geom.maxPull;
        sim.pullY = (ady / dist) * geom.maxPull;
      } else {
        sim.pullX = adx;
        sim.pullY = ady;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalPoint(e);
    const sim = simRef.current;
    const geom = getGeometry(sim.width, sim.height, sim.time, clearedCountRef.current);

    if (sim.dragging) {
      let dx = x - geom.anchorX;
      let dy = y - geom.anchorY;
      const dist = Math.hypot(dx, dy);
      if (dist > geom.maxPull) {
        dx = (dx / dist) * geom.maxPull;
        dy = (dy / dist) * geom.maxPull;
      }
      sim.pullX = dx;
      sim.pullY = dy;
      return;
    }

    let hovered: AnswerKey | null = null;
    for (const target of geom.targets) {
      const dx = x - target.x;
      const dy = y - target.y;
      if (dx * dx + dy * dy <= (target.r + 12) * (target.r + 12)) {
        hovered = target.key;
        break;
      }
    }
    sim.hoveredKey = hovered;
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    if (!sim.dragging) return;
    sim.dragging = false;
    const pullDist = Math.hypot(sim.pullX, sim.pullY);
    if (pullDist < 14) {
      sim.pullX = 0;
      sim.pullY = 0;
      return;
    }
    const geom = getGeometry(sim.width, sim.height, sim.time, clearedCountRef.current);
    sim.projectile = {
      active: true,
      x: geom.anchorX + sim.pullX,
      y: geom.anchorY + sim.pullY,
      vx: -sim.pullX * geom.launchScale,
      vy: -sim.pullY * geom.launchScale,
      trail: [],
      source: 'drag',
    };
    sim.bandRecoilX = sim.pullX;
    sim.bandRecoilY = sim.pullY;
    sim.bandRecoilVx = -sim.pullX * 4;
    sim.bandRecoilVy = -sim.pullY * 4;
    sim.pullX = 0;
    sim.pullY = 0;
    soundEngine.playLaunch();
  };

  return (
    <section
      aria-label="Relic Range Slingshot Arena"
      className="relative flex flex-col w-full h-full min-h-0 overflow-hidden bg-[#0e1116]"
    >
      <div ref={containerRef} className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
        <img
          src={GAME_ART.arena}
          alt="Sunlit stone viaduct target range"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0b0f16]/76 via-[#0d131c]/34 to-[#0a0d12]/72 pointer-events-none"
        />

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative z-10 flex-1 w-full h-full touch-none cursor-crosshair"
        />

        {/* Top Perimeter HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] sm:text-sm text-[#f3efe6]/90 min-w-0">
            <span className="font-display font-bold text-[#f0b949] whitespace-nowrap">
              Lv {level}
            </span>
            <span aria-hidden="true" className="text-[#f3efe6]/35">
              ·
            </span>
            <span className="font-display font-semibold tracking-wide text-[#f0b949] whitespace-nowrap">
              <span className="hidden sm:inline">Cleared </span>
              <span className="font-mono-num">{clearedCount}/{targetGoal}</span>
            </span>
            <span aria-hidden="true" className="text-[#f3efe6]/35">
              ·
            </span>
            <span className="whitespace-nowrap">
              <span className="hidden sm:inline">Score </span>
              <span className="font-mono-num font-semibold text-white">{score}</span>
            </span>
            {streak >= 2 && (
              <>
                <span aria-hidden="true" className="text-[#f3efe6]/35 hidden sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline font-mono-num font-semibold text-[#ffd166] whitespace-nowrap">
                  ×{streak} Combo
                </span>
              </>
            )}
            {speedTimerEnabled && turnSecondsLeft !== null && (
              <>
                <span aria-hidden="true" className="text-[#f3efe6]/35 hidden sm:inline">
                  ·
                </span>
                <span
                  className={`hidden sm:inline whitespace-nowrap font-mono-num font-semibold ${
                    turnSecondsLeft <= 5 ? 'text-[#f2716d]' : 'text-[#f0b949]'
                  }`}
                >
                  {turnSecondsLeft}s Bonus
                </span>
              </>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#141922]/85 border border-white/15 text-[#f3efe6] hover:bg-[#1f2735] transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="flex items-center justify-center gap-1.5 w-8 sm:w-auto sm:px-3 h-8 sm:h-9 rounded-lg bg-[#141922]/85 border border-white/15 text-xs font-medium text-[#f3efe6] hover:bg-[#1f2735] transition-colors whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>
        </div>

        {/* Quiet Bottom Perimeter Lives & Hint Bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 px-3 py-1.5 sm:px-6 sm:py-2 text-[11px] sm:text-xs text-[#f3efe6]/85">
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {Array.from({ length: maxLives }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  i < lives ? 'fill-[#e05d58] text-[#ff9691]' : 'text-white/25'
                }`}
              />
            ))}
            <span className="ml-0.5 sm:ml-1 font-mono-num text-[#f3efe6]/75">
              {lives}/{maxLives}
            </span>
          </div>

          <span className="text-[10.5px] sm:text-xs text-[#f3efe6]/78 text-right truncate">
            <span className="hidden sm:inline">Drag sling, tap pillar A–D, or press 1–4</span>
            <span className="sm:hidden">Drag sling or tap target A–D</span>
          </span>
        </div>
      </div>
    </section>
  );
}
