import { useEffect, useRef } from 'react';
import { Castle, Flame, Pause, ShieldAlert, Sparkles, Timer, Volume2, VolumeX } from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';
import { Point2D, sampleCatmullRomPoint } from '../lib/gameCurves';

interface CitadelSiegeProps {
  level?: number;
  turnNumber: number;
  waveGoal: number;
  clearedCount: number;
  gateLeft: number;
  maxGate: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  fireTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onFireTurret: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface BoltFX {
  x: number;
  y: number;
  tx: number;
  ty: number;
  progress: number;
  color: string;
}

interface SiegeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ShockRing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

const TURRET_SPECS: Array<{
  key: AnswerKey;
  nx: number;
  ny: number;
  color: string;
  label: string;
}> = [
  { key: 'A', nx: 0.22, ny: 0.65, color: '#ff9234', label: 'Ember' },
  { key: 'B', nx: 0.42, ny: 0.30, color: '#5ec8ff', label: 'Frost' },
  { key: 'C', nx: 0.62, ny: 0.72, color: '#ffe066', label: 'Storm' },
  { key: 'D', nx: 0.77, ny: 0.31, color: '#c48aff', label: 'Astral' },
];

const ROAD_POINTS: Point2D[] = [
  { x: 0.08, y: 0.52 },
  { x: 0.24, y: 0.34 },
  { x: 0.44, y: 0.62 },
  { x: 0.64, y: 0.38 },
  { x: 0.82, y: 0.56 },
  { x: 0.91, y: 0.54 },
];

function sampleRoadPoint(width: number, height: number, progress: number): { x: number; y: number; angle: number } {
  const pt = sampleCatmullRomPoint(ROAD_POINTS, progress);
  return { x: pt.x * width, y: pt.y * height, angle: pt.angle };
}

function getTurretPosition(
  spec: { nx: number; ny: number },
  width: number,
  height: number
): { tx: number; ty: number } {
  const isShort = height < 280;
  const safeTop = isShort ? 48 : 82;
  const safeBottom = isShort ? 42 : 72;
  return {
    tx: spec.nx * width,
    ty: Math.max(safeTop, Math.min(height - safeBottom, spec.ny * height)),
  };
}

export function CitadelSiege({
  level = 1,
  turnNumber,
  waveGoal,
  clearedCount,
  gateLeft,
  maxGate,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  fireTrigger,
  muted,
  onToggleMute,
  onPause,
  onFireTurret,
  speedTimerEnabled,
  turnSecondsLeft,
}: CitadelSiegeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 640, height: 380 });

  const hoveredKeyRef = useRef<AnswerKey | null>(null);
  const waveProgressRef = useRef<number>(0.24);
  const waveShatteredRef = useRef<boolean>(false);
  const breachChargeRef = useRef<boolean>(false);
  const turretRecoilRef = useRef<Record<AnswerKey, number>>({ A: 0, B: 0, C: 0, D: 0 });
  const boltsRef = useRef<BoltFX[]>([]);
  const particlesRef = useRef<SiegeParticle[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const shakeRef = useRef<number>(0);
  const lastTriggerIdRef = useRef<number>(0);
  const feedbackRef = useRef<{
    text: string;
    subtext: string;
    tone: 'good' | 'bad';
    life: number;
    maxLife: number;
  } | null>(null);

  const propsRef = useRef({
    level,
    turnNumber,
    streak,
    phase,
    correctKey,
    selectedKey,
    gateLeft,
    maxGate,
    onFireTurret,
  });
  propsRef.current = {
    level,
    turnNumber,
    streak,
    phase,
    correctKey,
    selectedKey,
    gateLeft,
    maxGate,
    onFireTurret,
  };

  // Reset marching enemy wave each new turn
  useEffect(() => {
    waveProgressRef.current = 0.22;
    waveShatteredRef.current = false;
    breachChargeRef.current = false;
    boltsRef.current = [];
  }, [turnNumber]);

  // Handle turret fire & wave blast or gate breach
  useEffect(() => {
    if (!fireTrigger || fireTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = fireTrigger.id;

    const { width, height } = sizeRef.current;
    const spec = TURRET_SPECS.find((t) => t.key === fireTrigger.key) ?? TURRET_SPECS[0];
    const isCorrect = fireTrigger.key === propsRef.current.correctKey;

    soundEngine.playTurretBlast(isCorrect);

    const turretX = spec.nx * width;
    const turretY = Math.max(82, Math.min(height - 72, spec.ny * height));
    const wavePos = sampleRoadPoint(width, height, waveProgressRef.current);
    turretRecoilRef.current[fireTrigger.key] = 1;

    if (isCorrect) {
      waveShatteredRef.current = true;
      boltsRef.current.push({
        x: turretX,
        y: turretY,
        tx: wavePos.x,
        ty: wavePos.y,
        progress: 0,
        color: spec.color,
      });
      ringsRef.current.push({
        x: wavePos.x,
        y: wavePos.y,
        life: 0,
        maxLife: 0.48,
        color: spec.color,
      });

      for (let i = 0; i < 30; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 195;
        particlesRef.current.push({
          x: wavePos.x,
          y: wavePos.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.5 + Math.random() * 4.5,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.35,
          color: i % 3 === 0 ? '#fff2bd' : spec.color,
        });
      }
    } else {
      breachChargeRef.current = true;
      const gatePos = sampleRoadPoint(width, height, 0.96);
      shakeRef.current = 11;
      ringsRef.current.push({
        x: gatePos.x,
        y: gatePos.y,
        life: 0,
        maxLife: 0.52,
        color: '#e0584f',
      });
      for (let i = 0; i < 24; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 55 + Math.random() * 165;
        particlesRef.current.push({
          x: gatePos.x,
          y: gatePos.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.5 + Math.random() * 4,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.35,
          color: i % 2 === 0 ? '#ff6b66' : '#f0b949',
        });
      }
    }

    feedbackRef.current = {
      text: isCorrect ? 'WAVE OBLITERATED!' : 'BASTION GATE HIT!',
      subtext: isCorrect
        ? `Turret ${fireTrigger.key} (${spec.label}) crushed the squad`
        : `Turret ${fireTrigger.key} misfired — enemies hit gate (−1 wall)`,
      tone: isCorrect ? 'good' : 'bad',
      life: 0,
      maxLife: 1.45,
    };
  }, [fireTrigger]);

  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        sizeRef.current = { width: w, height: h };
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(1, Math.floor(w * dpr));
        const targetH = Math.max(1, Math.floor(h * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const nowSec = now * 0.001;

      const { width, height } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const state = propsRef.current;
      shakeRef.current = Math.max(0, shakeRef.current - dt * 26);

      for (const k of KEYS) {
        if (turretRecoilRef.current[k] > 0) {
          turretRecoilRef.current[k] = Math.max(0, turretRecoilRef.current[k] - dt * 4.5);
        }
      }

      // Gentle scenic marching while answering, OR smooth breach charge to gate on wrong answer
      if (breachChargeRef.current) {
        waveProgressRef.current = Math.min(0.94, waveProgressRef.current + dt * 1.15);
      } else if (state.phase === 'answering' && !waveShatteredRef.current) {
        const marchSpeed = 0.032 + Math.min(0.05, (state.level - 1) * 0.004);
        waveProgressRef.current = Math.min(0.72, waveProgressRef.current + dt * marchSpeed);
      }

      ctx.save();
      if (shakeRef.current > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current,
          (Math.random() - 0.5) * shakeRef.current
        );
      }

      // 2. Smooth Catmull-Rom Winding Cobblestone Defense Road
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const samples = 44;
      for (let i = 0; i <= samples; i++) {
        const pt = sampleRoadPoint(width, height, i / samples);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = 'rgba(16, 20, 29, 0.88)';
      ctx.lineWidth = Math.max(30, width * 0.056);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(217, 155, 38, 0.36)';
      ctx.lineWidth = Math.max(22, width * 0.042);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(30, 38, 52, 0.92)';
      ctx.lineWidth = Math.max(18, width * 0.036);
      ctx.stroke();

      // Subtle dashed lane markers pulsing toward gate
      ctx.strokeStyle = 'rgba(240, 185, 73, 0.2)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 12]);
      ctx.lineDashOffset = -nowSec * 28;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 3. Shadow Enemy Portal (Left) & Crystal Bastion Gate (Right)
      const portalPos = sampleRoadPoint(width, height, 0);
      ctx.save();
      ctx.translate(portalPos.x, portalPos.y);
      ctx.fillStyle = '#1b1026';
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0b8ff';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPAWN', 0, -24);
      ctx.restore();

      const gatePos = sampleRoadPoint(width, height, 1);
      ctx.save();
      ctx.translate(gatePos.x, gatePos.y);
      const gateHealthy = state.gateLeft > 1;
      ctx.fillStyle = '#10243d';
      ctx.strokeStyle = gateHealthy ? '#5ec8ff' : '#ff6b66';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(18, -8);
      ctx.lineTo(14, 20);
      ctx.lineTo(-14, 20);
      ctx.lineTo(-18, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = gateHealthy ? '#8de0ff' : '#ff9994';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8f4ff';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GATE', 0, -30);
      ctx.restore();

      // 4. Marching Enemy Wave Squad
      const waveCenter = sampleRoadPoint(width, height, waveProgressRef.current);
      if (!waveShatteredRef.current) {
        const enemyCount = state.level >= 7 ? 4 : 3;
        for (let e = 0; e < enemyCount; e++) {
          const offsetP = Math.max(0.03, waveProgressRef.current - e * 0.048);
          const pos = sampleRoadPoint(width, height, offsetP);
          const bob = Math.sin(nowSec * 6 + e * 1.4) * 3;
          const isBossUnit = state.level >= 9;
          const isWyvern = state.level >= 6 && state.level < 9;
          const isGolem = state.level >= 3 && state.level < 6;
          const unitR = isBossUnit ? 14 : isGolem ? 12 : 10.5;

          ctx.save();
          ctx.translate(pos.x, pos.y + bob);

          // Wings for Wyvern tier
          if (isWyvern) {
            ctx.fillStyle = 'rgba(180, 62, 82, 0.8)';
            ctx.beginPath();
            ctx.moveTo(-unitR, -2);
            ctx.lineTo(-unitR - 9, -10 + Math.sin(nowSec * 12) * 4);
            ctx.lineTo(-unitR + 2, 4);
            ctx.moveTo(unitR, -2);
            ctx.lineTo(unitR + 9, -10 + Math.sin(nowSec * 12) * 4);
            ctx.lineTo(unitR - 2, 4);
            ctx.fill();
          }

          ctx.fillStyle = isBossUnit
            ? '#381e47'
            : isWyvern
              ? '#5c1f28'
              : isGolem
                ? '#3e4f3c'
                : '#425938';
          ctx.strokeStyle = isBossUnit ? '#c084fc' : isWyvern ? '#ff7b72' : '#f0b949';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, unitR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Glowing eyes facing right toward gate
          ctx.fillStyle = '#ffe58f';
          ctx.beginPath();
          ctx.arc(3, -2, 2, 0, Math.PI * 2);
          ctx.arc(3, 3, 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 5. Four Arcane Defense Turret Bastions (A, B, C, D)
      const turretTier = state.streak >= 4 ? 3 : state.streak >= 2 ? 2 : 1;
      for (const spec of TURRET_SPECS) {
        const { tx, ty } = getTurretPosition(spec, width, height);
        const isResolved = state.phase === 'resolved';
        const isCorrectTurret = state.correctKey === spec.key;
        const isSelectedTurret = state.selectedKey === spec.key;
        const isHovered = !isResolved && hoveredKeyRef.current === spec.key;
        const radius = Math.max(18, Math.min(28, width / 21, height / 9));
        const aimAngle = Math.atan2(waveCenter.y - ty, waveCenter.x - tx);

        ctx.save();
        ctx.translate(tx, ty);
        if (isResolved && !isCorrectTurret && !isSelectedTurret) {
          ctx.globalAlpha = 0.4;
        }

        // Hover / Tier Aura Ring
        if (isHovered || turretTier > 1 || (isResolved && isCorrectTurret)) {
          ctx.strokeStyle = isResolved && isCorrectTurret ? '#5ee0a4' : spec.color;
          ctx.lineWidth = isHovered ? 2.6 : 1.6;
          ctx.globalAlpha *= isHovered ? 0.9 : 0.48;
          ctx.beginPath();
          ctx.arc(0, 0, radius + 7 + (turretTier - 1) * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = isResolved && !isCorrectTurret && !isSelectedTurret ? 0.4 : 1;
        }

        // Octagonal Stone Bastion Base
        ctx.fillStyle = '#18202e';
        ctx.strokeStyle =
          isResolved && isCorrectTurret
            ? '#5ee0a4'
            : isResolved && isSelectedTurret
              ? '#e0584f'
              : isHovered
                ? '#fff2be'
                : spec.color;
        ctx.lineWidth = isHovered ? 3 : 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Distinct Elemental Rotating Turret Barrel with Fire Recoil Kickback
        const recoilShift = turretRecoilRef.current[spec.key] * 7.5;
        ctx.save();
        ctx.rotate(aimAngle);
        ctx.translate(-recoilShift, 0);
        ctx.fillStyle = spec.color;
        if (spec.key === 'A') {
          // Ember twin mortar cannons
          ctx.fillRect(6, -6.5, radius * 0.72, 4.5);
          ctx.fillRect(6, 2, radius * 0.72, 4.5);
        } else if (spec.key === 'B') {
          // Frost crystal spire barrel
          ctx.beginPath();
          ctx.moveTo(6, -5);
          ctx.lineTo(radius * 0.92, 0);
          ctx.lineTo(6, 5);
          ctx.closePath();
          ctx.fill();
        } else if (spec.key === 'C') {
          // Storm arc coil prongs
          ctx.fillRect(5, -5.5, radius * 0.68, 2.6);
          ctx.fillRect(5, 2.9, radius * 0.68, 2.6);
          ctx.fillRect(8, -2, radius * 0.48, 4);
        } else {
          // Astral prism emitter
          ctx.beginPath();
          ctx.moveTo(5, -4);
          ctx.lineTo(radius * 0.85, -2.5);
          ctx.lineTo(radius * 0.96, 0);
          ctx.lineTo(radius * 0.85, 2.5);
          ctx.lineTo(5, 4);
          ctx.closePath();
          ctx.fill();
        }
        if (turretTier >= 2) {
          ctx.fillStyle = '#fff5cc';
          ctx.fillRect(radius * 0.56, -1.5, 4, 3);
        }
        ctx.restore();

        // Central A/B/C/D Command Emblem
        ctx.fillStyle = '#10151f';
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#fff9ec';
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(spec.key, 0, 1);

        ctx.restore();
      }

      // 6. Active Projectile Bolts
      boltsRef.current = boltsRef.current.filter((bolt) => {
        bolt.progress += dt * 4.5;
        const t = Math.min(1, bolt.progress);
        const bx = bolt.x + (bolt.tx - bolt.x) * t;
        const by = bolt.y + (bolt.ty - bolt.y) * t;

        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bolt.x, bolt.y);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = 9;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.restore();
        return bolt.progress < 1.15;
      });

      // 7. Shockwave Rings & Blast Particles
      ringsRef.current = ringsRef.current.filter((rg) => {
        rg.life += dt;
        const p = rg.life / rg.maxLife;
        if (p >= 1) return false;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 3.5 * (1 - p);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, 14 + p * 54, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return true;
      });

      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life += dt;
        if (pt.life >= pt.maxLife) return false;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        ctx.save();
        ctx.globalAlpha = 1 - pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // 8. Outcome Banner
      const fb = feedbackRef.current;
      if (fb) {
        fb.life += dt;
        if (fb.life >= fb.maxLife) {
          feedbackRef.current = null;
        } else {
          const alpha = fb.life < 0.14 ? fb.life / 0.14 : Math.max(0, 1 - (fb.life - 0.85) / 0.55);
          ctx.save();
          ctx.globalAlpha = alpha;
          const bw = Math.min(300, width - 32);
          const bx = (width - bw) / 2;
          const by = 58;
          ctx.fillStyle =
            fb.tone === 'good' ? 'rgba(18, 48, 35, 0.94)' : 'rgba(54, 18, 22, 0.94)';
          ctx.strokeStyle = fb.tone === 'good' ? '#5ee0a4' : '#e0584f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, 48, 12);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = fb.tone === 'good' ? '#e7fff3' : '#ffe9e8';
          ctx.font = '700 13px "Cinzel", Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText(fb.text, width / 2, by + 19);
          ctx.fillStyle = 'rgba(243, 239, 230, 0.82)';
          ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(fb.subtext, width / 2, by + 36);
          ctx.restore();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const findTurretAt = (px: number, py: number): AnswerKey | null => {
    const { width, height } = sizeRef.current;
    const hitR = Math.max(30, Math.min(40, width / 15));
    for (const spec of TURRET_SPECS) {
      const { tx, ty } = getTurretPosition(spec, width, height);
      if (Math.hypot(px - tx, py - ty) <= hitR) {
        return spec.key;
      }
    }
    return null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    hoveredKeyRef.current = propsRef.current.phase === 'answering' ? findTurretAt(x, y) : null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (propsRef.current.phase !== 'answering') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = findTurretAt(x, y);
    if (hit) {
      propsRef.current.onFireTurret(hit);
    }
  };

  return (
    <section
      aria-label="Citadel Siege Defense"
      className="relative flex flex-col w-full h-full overflow-hidden bg-[#0e1116] text-[#f3efe6] select-none"
    >
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full">
        <img
          src={GAME_ART.siegeCitadelWall}
          alt="Fortress citadel wall"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-44 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#0b0e15]/70 via-[#0d111a]/46 to-[#0a0d13]/84"
        />
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            hoveredKeyRef.current = null;
          }}
          className="relative z-10 block w-full h-full touch-none cursor-crosshair"
        />

        {/* Top HUD */}
        <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-2.5 sm:px-4 pt-2 sm:pt-2.5 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-[#121722]/88 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5">
            <span className="font-display text-[11px] font-bold text-[#f0b949] whitespace-nowrap">
              Lv {level}
            </span>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-xs font-mono-num text-[#f0b949] font-semibold">
              <Castle className="w-3.5 h-3.5" />
              <span>
                {clearedCount}/{waveGoal}
              </span>
            </div>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1" title={`Citadel Gate ${gateLeft}/${maxGate}`}>
              {Array.from({ length: maxGate }).map((_, i) => (
                <ShieldAlert
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < gateLeft ? 'text-[#5ec8ff]' : 'text-white/18'
                  }`}
                />
              ))}
            </div>
            {streak >= 2 && (
              <>
                <span className="h-3.5 w-px bg-white/14 hidden sm:inline" aria-hidden="true" />
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono-num text-[#ffe59e]">
                  <Flame className="w-3 h-3 text-[#f0b949]" />
                  Tier {streak >= 4 ? 'III' : 'II'}
                </span>
              </>
            )}
            <span className="hidden md:inline text-[11px] font-mono-num text-[#f3efe6]/65">
              Wave {turnNumber}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            {speedTimerEnabled && turnSecondsLeft !== null && phase === 'answering' && (
              <div className="flex items-center gap-1 rounded-lg bg-[#121722]/88 border border-white/12 px-2 py-1 text-[11px] font-mono-num text-[#f0b949]">
                <Timer className="w-3 h-3" />
                <span>{turnSecondsLeft}s</span>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 rounded-lg bg-[#121722]/88 border border-white/12 px-2.5 py-1 text-xs font-mono-num">
              <span className="text-[#5ee0a4]">×{streak}</span>
              <span className="text-white/20">|</span>
              <span className="text-[#f0b949] font-semibold">{score}</span>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#121722]/88 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause Citadel Siege"
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#121722]/88 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Bottom Hint Bar */}
        <footer className="pointer-events-none absolute bottom-1.5 sm:bottom-2.5 left-3 right-3 z-20 flex justify-center">
          <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-[#111620]/90 border border-white/12 px-3 sm:px-3.5 py-1 sm:py-1.5 text-[10.5px] sm:text-xs text-[#e8e1d2]/85 max-w-full">
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f0b949] shrink-0" />
            <span className="truncate">
              {phase === 'answering'
                ? 'Tap turret bastion A–D to blast wave'
                : selectedKey === correctKey
                  ? `Turret ${selectedKey} obliterated the wave`
                  : `Turret ${selectedKey} missed — check note`}
            </span>
          </div>
        </footer>
      </div>
    </section>
  );
}
