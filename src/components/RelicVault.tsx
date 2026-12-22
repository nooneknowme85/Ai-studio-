import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Lock,
  LockOpen,
  Pause,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicVaultProps {
  level?: number;
  turnNumber: number;
  lockGoal: number;
  crackedCount: number;
  strikesLeft: number;
  maxStrikes: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  pullTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onPullKey: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'spark' | 'steam';
}

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

export function RelicVault({
  level = 1,
  turnNumber,
  lockGoal,
  crackedCount,
  strikesLeft,
  maxStrikes,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  pullTrigger,
  muted,
  onToggleMute,
  onPause,
  onPullKey,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicVaultProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgError, setImgError] = useState(false);
  const levelRef = useRef(level);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  // Imperative animation state inside ref so canvas runs smoothly at 60 FPS
  const stateRef = useRef({
    gearAngle: 0,
    gearVelocity: 0.14,
    targetGlow: 0,
    glow: 0,
    shake: 0,
    flashColor: '' as '' | 'gold' | 'red',
    flashAlpha: 0,
    boltProgress: Array.from({ length: lockGoal }, () => 0),
    crackedCount,
    openProgress: 0,
    sparks: [] as Spark[],
    lastTriggerId: 0,
    turnSeed: turnNumber,
    hoveredDialKey: null as AnswerKey | null,
    phase,
    selectedKey,
    correctKey,
  });

  stateRef.current.phase = phase;
  stateRef.current.selectedKey = selectedKey;
  stateRef.current.correctKey = correctKey;

  useEffect(() => {
    stateRef.current.crackedCount = crackedCount;
    stateRef.current.targetGlow = Math.min(1, crackedCount / Math.max(1, lockGoal));
  }, [crackedCount, lockGoal]);

  // Trigger slight gear rattle when a new turn begins
  useEffect(() => {
    if (turnNumber !== stateRef.current.turnSeed) {
      stateRef.current.turnSeed = turnNumber;
      stateRef.current.gearVelocity += 0.55;
    }
  }, [turnNumber]);

  // Trigger mechanical crack or steam alarm FX when an answer is pulled
  useEffect(() => {
    if (!pullTrigger || pullTrigger.id === stateRef.current.lastTriggerId) return;
    stateRef.current.lastTriggerId = pullTrigger.id;

    const isCorrect = pullTrigger.key === correctKey;
    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth : 640;
    const h = canvas ? canvas.clientHeight : 420;
    const cx = w * 0.5;
    const cy = h * 0.45;
    const radius = Math.min(w * 0.34, h * 0.34, 155);

    if (isCorrect) {
      stateRef.current.gearVelocity = 4.2;
      stateRef.current.flashColor = 'gold';
      stateRef.current.flashAlpha = 0.45;
      stateRef.current.shake = 7;

      const unlockedAll = crackedCount >= lockGoal;
      if (unlockedAll) {
        soundEngine.playVaultOpen();
      } else {
        soundEngine.playLockCrack();
      }

      const burstCount = unlockedAll ? 72 : 34;
      for (let i = 0; i < burstCount; i++) {
        const angle = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.3;
        const speed = (unlockedAll ? 140 : 80) + Math.random() * (unlockedAll ? 220 : 140);
        const startR = unlockedAll ? radius * 0.15 : radius * 0.85;
        stateRef.current.sparks.push({
          x: cx + Math.cos(angle) * startR,
          y: cy + Math.sin(angle) * startR,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 2 + Math.random() * 3.2,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.55,
          color: i % 3 === 0 ? '#fff4cc' : i % 2 === 0 ? '#f0b949' : '#d99b26',
          kind: 'spark',
        });
      }
    } else {
      stateRef.current.gearVelocity = -3.4;
      stateRef.current.flashColor = 'red';
      stateRef.current.flashAlpha = 0.42;
      stateRef.current.shake = 12;
      soundEngine.playAlarmBuzz();

      for (let i = 0; i < 28; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const angle = side * (0.2 + Math.random() * 0.9) - Math.PI * 0.5;
        const speed = 55 + Math.random() * 110;
        stateRef.current.sparks.push({
          x: cx + side * radius * 0.72,
          y: cy + (Math.random() - 0.5) * radius * 0.4,
          vx: Math.cos(angle) * speed + side * 40,
          vy: Math.sin(angle) * speed,
          size: 10 + Math.random() * 16,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.45,
          color: i % 3 === 0 ? 'rgba(224, 93, 88, 0.5)' : 'rgba(235, 224, 210, 0.42)',
          kind: 'steam',
        });
      }
    }
  }, [pullTrigger, correctKey, crackedCount, lockGoal]);

  // High-DPI animated brass vault door renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const drawGear = (
      x: number,
      y: number,
      outerR: number,
      innerR: number,
      teeth: number,
      angle: number,
      fillStyle: string,
      strokeStyle: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      const step = (Math.PI * 2) / teeth;
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.22;
        const a2 = a0 + step * 0.46;
        const a3 = a0 + step * 0.68;
        if (i === 0) {
          ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        } else {
          ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        }
        ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
        ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
        ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      }
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke();

      // Inner gear ring cutout accent
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 4 brass spokes
      for (let s = 0; s < 4; s++) {
        const sa = (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * innerR * 0.2, Math.sin(sa) * innerR * 0.2);
        ctx.lineTo(Math.cos(sa) * innerR * 0.82, Math.sin(sa) * innerR * 0.82);
        ctx.strokeStyle = 'rgba(240, 185, 73, 0.35)';
        ctx.lineWidth = Math.max(2, outerR * 0.055);
        ctx.stroke();
      }
      ctx.restore();
    };

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const s = stateRef.current;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      // Update animation physics (level speeds up gear dial continuously)
      const idleGearSpeed = Math.min(2.4, 0.14 + Math.max(0, levelRef.current - 1) * 0.12);
      s.gearVelocity += (idleGearSpeed - s.gearVelocity) * Math.min(1, dt * 2.8);
      s.gearAngle += s.gearVelocity * dt;
      s.glow += (s.targetGlow - s.glow) * Math.min(1, dt * 4);
      s.flashAlpha = Math.max(0, s.flashAlpha - dt * 1.6);
      s.shake = Math.max(0, s.shake - dt * 28);

      const targetOpen = s.crackedCount >= lockGoal ? 1 : 0;
      s.openProgress += (targetOpen - s.openProgress) * Math.min(1, dt * 2.4);

      if (s.boltProgress.length !== lockGoal) {
        s.boltProgress = Array.from({ length: lockGoal }, (_, idx) =>
          idx < s.crackedCount ? 1 : 0
        );
      }
      for (let i = 0; i < lockGoal; i++) {
        const tgt = i < s.crackedCount ? 1 : 0;
        s.boltProgress[i] += (tgt - s.boltProgress[i]) * Math.min(1, dt * 6.5);
      }

      const shakeX = s.shake > 0 ? (Math.random() - 0.5) * s.shake : 0;
      const shakeY = s.shake > 0 ? (Math.random() - 0.5) * s.shake : 0;

      // Dedicated canvas region above keypad: full vertical budget is available
      const padY = Math.max(6, Math.min(14, h * 0.05));
      const availH = Math.max(80, h - padY * 2);
      const cx = w * 0.5 + shakeX;
      const cy = h * 0.5 + shakeY;
      const radius = Math.max(36, Math.min(w * 0.3, availH * 0.42, 150));

      // Warm golden light pouring out from behind the vault ring as locks crack
      const auraR = radius * (1.35 + s.glow * 0.55 + s.openProgress * 0.9);
      const auraGrad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, auraR);
      auraGrad.addColorStop(
        0,
        `rgba(255, 224, 130, ${(0.12 + s.glow * 0.32 + s.openProgress * 0.48).toFixed(3)})`
      );
      auraGrad.addColorStop(
        0.52,
        `rgba(217, 155, 38, ${(0.06 + s.glow * 0.16 + s.openProgress * 0.22).toFixed(3)})`
      );
      auraGrad.addColorStop(1, 'rgba(14, 17, 22, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Vault frame recess + open inner treasure chamber (revealed as vault doors part)
      ctx.fillStyle = 'rgba(8, 10, 14, 0.9)';
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.13, 0, Math.PI * 2);
      ctx.fill();

      if (s.openProgress > 0.04) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.04, 0, Math.PI * 2);
        ctx.clip();

        const innerVaultGrad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius * 1.04);
        innerVaultGrad.addColorStop(0, '#fff7d4');
        innerVaultGrad.addColorStop(0.42, '#e6a82e');
        innerVaultGrad.addColorStop(0.78, '#614213');
        innerVaultGrad.addColorStop(1, '#1c150c');
        ctx.fillStyle = innerVaultGrad;
        ctx.fillRect(cx - radius * 1.1, cy - radius * 1.1, radius * 2.2, radius * 2.2);

        // Stacked glowing gold bullion ingots inside the opened vault
        const barW = radius * 0.34;
        const barH = radius * 0.14;
        for (let row = 0; row < 3; row++) {
          const cols = 3 - row;
          const by = cy + radius * 0.38 - row * (barH * 0.92);
          for (let col = 0; col < cols; col++) {
            const bx = cx + (col - (cols - 1) * 0.5) * (barW * 1.08) - barW * 0.5;
            const bg = ctx.createLinearGradient(bx, by, bx, by + barH);
            bg.addColorStop(0, '#fff4bd');
            bg.addColorStop(0.5, '#f0b949');
            bg.addColorStop(1, '#9c6812');
            ctx.fillStyle = bg;
            ctx.strokeStyle = '#634007';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(bx, by, barW, barH, 3);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Draw the 6 radial locking bolts around the outer ring
      for (let i = 0; i < lockGoal; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / lockGoal;
        const bp = s.boltProgress[i];
        const boltDist = radius * (0.94 + bp * 0.19);
        const bx = cx + Math.cos(angle) * boltDist;
        const by = cy + Math.sin(angle) * boltDist;

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(angle);
        const bw = radius * 0.26;
        const bh = Math.max(10, radius * 0.13);
        ctx.fillStyle = bp > 0.5 ? '#d99b26' : '#3a4252';
        ctx.strokeStyle = bp > 0.5 ? '#ffe39b' : '#1b2029';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, 4);
        ctx.fill();
        ctx.stroke();

        // Indicator jewel embedded in each tumbler housing
        ctx.beginPath();
        ctx.arc(bw * 0.18, 0, Math.max(3, bh * 0.25), 0, Math.PI * 2);
        ctx.fillStyle = bp > 0.5 ? '#5ee0a4' : '#684c28';
        ctx.fill();
        ctx.restore();
      }

      // Parting circular vault door halves slide open outward on victory
      const splitOffset = s.openProgress * radius * 0.72;
      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.05, 0, Math.PI * 2);
        ctx.clip();
        ctx.beginPath();
        if (side === -1) {
          ctx.rect(cx - radius * 1.2 - splitOffset, cy - radius * 1.2, radius * 1.2, radius * 2.4);
        } else {
          ctx.rect(cx + splitOffset, cy - radius * 1.2, radius * 1.2, radius * 2.4);
        }
        ctx.clip();

        const doorShift = side * splitOffset;

        // Outer heavy iron & brass door rim
        const rimGrad = ctx.createLinearGradient(
          cx + doorShift - radius,
          cy - radius,
          cx + doorShift + radius,
          cy + radius
        );
        rimGrad.addColorStop(0, '#6a5632');
        rimGrad.addColorStop(0.35, '#2b323f');
        rimGrad.addColorStop(0.68, '#171c25');
        rimGrad.addColorStop(1, '#584422');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(cx + doorShift, cy, radius * 1.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(2.5, radius * 0.035);
        ctx.strokeStyle = s.glow > 0.8 ? '#f0b949' : '#9c7938';
        ctx.stroke();

        // Engraved dial tick marks
        ctx.save();
        ctx.translate(cx + doorShift, cy);
        for (let t = 0; t < 24; t++) {
          const ta = (t * Math.PI * 2) / 24;
          const inner = t % 4 === 0 ? radius * 0.84 : radius * 0.89;
          const outer = radius * 0.96;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ta) * inner, Math.sin(ta) * inner);
          ctx.lineTo(Math.cos(ta) * outer, Math.sin(ta) * outer);
          ctx.strokeStyle = t % 4 === 0 ? 'rgba(240,185,73,0.72)' : 'rgba(243,239,230,0.22)';
          ctx.lineWidth = t % 4 === 0 ? 2 : 1;
          ctx.stroke();
        }
        ctx.restore();

        // Inner recessed vault face
        const faceGrad = ctx.createRadialGradient(
          cx + doorShift,
          cy - radius * 0.12,
          radius * 0.06,
          cx + doorShift,
          cy,
          radius * 0.84
        );
        faceGrad.addColorStop(0, '#2a3342');
        faceGrad.addColorStop(0.6, '#151b24');
        faceGrad.addColorStop(1, '#0d1016');
        ctx.fillStyle = faceGrad;
        ctx.beginPath();
        ctx.arc(cx + doorShift, cy, radius * 0.82, 0, Math.PI * 2);
        ctx.fill();

        // Interlocking counter-rotating gears
        drawGear(
          cx + doorShift,
          cy,
          radius * 0.72,
          radius * 0.61,
          12,
          s.gearAngle,
          'rgba(48, 39, 25, 0.92)',
          '#c99635'
        );
        drawGear(
          cx + doorShift,
          cy,
          radius * 0.44,
          radius * 0.36,
          8,
          -s.gearAngle * 1.45,
          'rgba(29, 36, 48, 0.95)',
          '#f0b949'
        );

        // Center core emblem & lock counter
        ctx.beginPath();
        ctx.arc(cx + doorShift, cy, radius * 0.25, 0, Math.PI * 2);
        const coreGrad = ctx.createRadialGradient(
          cx + doorShift - radius * 0.05,
          cy - radius * 0.05,
          2,
          cx + doorShift,
          cy,
          radius * 0.26
        );
        if (s.crackedCount >= lockGoal) {
          coreGrad.addColorStop(0, '#fff7db');
          coreGrad.addColorStop(1, '#d99b26');
        } else {
          coreGrad.addColorStop(0, '#2a3240');
          coreGrad.addColorStop(1, '#11151d');
        }
        ctx.fillStyle = coreGrad;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = s.crackedCount >= lockGoal ? '#fff2c2' : '#d99b26';
        ctx.stroke();

        ctx.fillStyle = s.crackedCount >= lockGoal ? '#1e1608' : '#f7f1e3';
        ctx.font = `700 ${Math.max(15, Math.round(radius * 0.2))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${s.crackedCount}/${lockGoal}`, cx + doorShift, cy + 1);

        ctx.restore();
      }

      // Interactive brass satellite tumbler dials A–D flanking the vault rim
      const dialAngles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.78, Math.PI * 0.22];
      const dialDist = radius * 1.32;
      const dialR = Math.max(14, Math.min(26, radius * 0.22));
      KEYS.forEach((key, idx) => {
        const ang = dialAngles[idx];
        const dx = Math.max(dialR + 6, Math.min(w - dialR - 6, cx + Math.cos(ang) * dialDist));
        const dy = Math.max(dialR + 4, Math.min(h - dialR - 4, cy + Math.sin(ang) * dialDist));
        const isResolved = s.phase === 'resolved';
        const isSelected = s.selectedKey === key;
        const isCorrectOpt = s.correctKey === key;
        const isHover = !isResolved && s.hoveredDialKey === key;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * radius * 1.04, cy + Math.sin(ang) * radius * 1.04);
        ctx.lineTo(dx, dy);
        ctx.strokeStyle = isHover ? 'rgba(240, 185, 73, 0.75)' : 'rgba(217, 155, 38, 0.28)';
        ctx.lineWidth = isHover ? 3 : 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(dx, dy, dialR + (isHover ? 4 : 0), 0, Math.PI * 2);
        ctx.fillStyle =
          isResolved && isCorrectOpt
            ? '#1d6949'
            : isResolved && isSelected && !isCorrectOpt
              ? '#8f2925'
              : isHover
                ? '#2d3748'
                : '#171c26';
        ctx.fill();
        ctx.lineWidth = isHover ? 2.6 : 2;
        ctx.strokeStyle =
          isResolved && isCorrectOpt
            ? '#5ee0a4'
            : isResolved && isSelected && !isCorrectOpt
              ? '#f2716d'
              : isHover
                ? '#ffe59e'
                : '#c89b3c';
        ctx.stroke();

        ctx.fillStyle = '#f8f2e4';
        ctx.font = `700 ${Math.round(dialR * 0.85)}px Cinzel, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(key, dx, dy + 1);
        ctx.restore();
      });

      // Level 6+: Rotating Arcane Ward Laser Sweep (Dual beam at Lv 10+)
      if (levelRef.current >= 6 && s.openProgress < 0.3) {
        const sweepSpeed = 0.0018 + Math.max(0, levelRef.current - 6) * 0.00018;
        const drawBeam = (angle: number, stroke: string, tipColor: string) => {
          const ex = cx + Math.cos(angle) * radius * 0.94;
          const ey = cy + Math.sin(angle) * radius * 0.94;
          ctx.save();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = tipColor;
          ctx.fill();
          ctx.restore();
        };
        drawBeam(
          now * sweepSpeed,
          levelRef.current >= 9 ? 'rgba(130, 175, 255, 0.42)' : 'rgba(240, 185, 73, 0.38)',
          levelRef.current >= 9 ? '#a6c8ff' : '#ffe39b'
        );
        if (levelRef.current >= 10) {
          drawBeam(-now * (sweepSpeed * 1.15), 'rgba(255, 130, 110, 0.4)', '#ff9e94');
        }
      }

      // Render sparks and steam particles
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const p = s.sparks[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          s.sparks.splice(i, 1);
          continue;
        }
        const ratio = 1 - p.life / p.maxLife;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') {
          p.vy += 240 * dt;
          ctx.globalAlpha = ratio;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + ratio * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else {
          p.vx *= 0.96;
          p.vy *= 0.96;
          ctx.globalAlpha = ratio * 0.7;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 + (1 - ratio) * 0.9), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Impact screen flash (gold on crack, muted red on alarm)
      if (s.flashAlpha > 0.01) {
        ctx.fillStyle =
          s.flashColor === 'gold'
            ? `rgba(240, 185, 73, ${(s.flashAlpha * 0.36).toFixed(3)})`
            : `rgba(200, 65, 61, ${(s.flashAlpha * 0.42).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [lockGoal]);

  const hitTestSatelliteDial = (clientX: number, clientY: number): AnswerKey | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const w = rect.width;
    const h = rect.height;
    const padY = Math.max(6, Math.min(14, h * 0.05));
    const availH = Math.max(80, h - padY * 2);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.max(36, Math.min(w * 0.3, availH * 0.42, 150));
    const dialAngles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.78, Math.PI * 0.22];
    const dialDist = radius * 1.32;
    const dialR = Math.max(14, Math.min(26, radius * 0.22));

    for (let i = 0; i < KEYS.length; i++) {
      const dx = Math.max(dialR + 6, Math.min(w - dialR - 6, cx + Math.cos(dialAngles[i]) * dialDist));
      const dy = Math.max(dialR + 4, Math.min(h - dialR - 4, cy + Math.sin(dialAngles[i]) * dialDist));
      if (Math.hypot(x - dx, y - dy) <= dialR + 12) {
        return KEYS[i];
      }
    }
    return null;
  };

  const vaultOpened = crackedCount >= lockGoal;

  return (
    <section
      aria-label="Relic Vault Heist Arena"
      className="relative w-full h-full overflow-hidden bg-[#0e1116] select-none flex flex-col justify-between"
    >
      {/* Painted Treasury Vault Chamber Backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        {!imgError ? (
          <img
            src={GAME_ART.vaultChamber}
            alt="Sunlit stone treasury vault chamber"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover opacity-85"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-[#1f242e] via-[#12161d] to-[#0a0c10]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b0e14]/78 via-[#0d1118]/35 to-[#090c11]/88" />
      </div>

      {/* Compact Top HUD Strip */}
      <div className="relative z-20 shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 sm:px-4 sm:py-3 text-[11px] sm:text-xs text-[#f3efe6]">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <span className="font-display font-bold text-[#f0b949] whitespace-nowrap">
            Lv {level}
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="flex items-center gap-1 font-semibold text-[#f7f1e3] whitespace-nowrap">
            {vaultOpened ? (
              <LockOpen className="w-3.5 h-3.5 text-[#5ee0a4]" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#f0b949]" />
            )}
            <span className="font-mono-num">
              {crackedCount}/{lockGoal} <span className="hidden sm:inline">Locks</span>
            </span>
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="flex items-center gap-1 font-mono-num whitespace-nowrap text-[#f3efe6]/85">
            <AlertTriangle
              className={`w-3.5 h-3.5 ${strikesLeft <= 1 ? 'text-[#e05d58]' : 'text-[#f0b949]'}`}
            />
            <span>
              {strikesLeft}/{maxStrikes} <span className="hidden sm:inline">Strikes</span>
            </span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-white/25">
            ·
          </span>
          <span className="hidden sm:inline font-mono-num text-[#f0b949] whitespace-nowrap">
            Score {score}
          </span>
          {streak > 0 && (
            <>
              <span aria-hidden="true" className="hidden md:inline text-white/25">
                ·
              </span>
              <span className="hidden md:inline font-mono-num text-[#5ee0a4] whitespace-nowrap">
                {streak}×
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {speedTimerEnabled && turnSecondsLeft !== null && (
            <span className="flex items-center gap-1 font-mono-num text-[#f0b949] pr-1">
              <Timer className="w-3.5 h-3.5" />
              <span>{turnSecondsLeft}s</span>
            </span>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#141a24]/82 border border-white/15 text-[#f3efe6] hover:bg-[#202938] transition-colors"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#141a24]/82 border border-white/15 text-[#f3efe6] hover:bg-[#202938] transition-colors"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dedicated Flex-1 Stage for High-DPI Brass Vault Mechanism Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full z-10">
        <canvas
          ref={canvasRef}
          aria-label="Interactive vault tumbler dials A to D"
          onPointerMove={(e) => {
            if (phase !== 'answering') {
              stateRef.current.hoveredDialKey = null;
              return;
            }
            stateRef.current.hoveredDialKey = hitTestSatelliteDial(e.clientX, e.clientY);
          }}
          onPointerLeave={() => {
            stateRef.current.hoveredDialKey = null;
          }}
          onPointerDown={(e) => {
            if (phase !== 'answering') return;
            const hit = hitTestSatelliteDial(e.clientX, e.clientY);
            if (hit) onPullKey(hit);
          }}
          className={`block w-full h-full touch-none ${
            phase === 'answering' ? 'cursor-pointer' : 'cursor-default'
          }`}
        />
      </div>

      {/* Bottom Mechanical Brass Tumbler Keypad (A–D interactive levers) */}
      <div className="relative z-20 shrink-0 px-3 pb-2 pt-0.5 sm:px-4 sm:pb-3.5 sm:pt-1 flex flex-col items-center gap-1 sm:gap-2">
        <div className="text-[10.5px] sm:text-[11px] text-[#f3efe6]/75 tracking-wide text-center truncate max-w-full">
          {vaultOpened
            ? 'All six tumblers unlocked — vault door open'
            : phase === 'resolved'
              ? selectedKey === correctKey
                ? `Tumbler ${selectedKey} clicked free`
                : `Alarm tripped on ${selectedKey} — correct key was ${correctKey}`
              : 'Pull the matching brass tumbler key'}
        </div>

        <div className="grid grid-cols-4 gap-2 sm:gap-2.5 w-full max-w-md">
          {KEYS.map((key, idx) => {
            const isSelected = selectedKey === key;
            const isCorrectOpt = key === correctKey;

            let toneClasses =
              'bg-gradient-to-b from-[#2f3644] to-[#1a1f29] border-[#b89242]/55 text-[#f5ecd6] hover:from-[#3a4354] hover:to-[#222834] hover:border-[#f0b949]';

            if (phase === 'resolved') {
              if (isCorrectOpt) {
                toneClasses =
                  'bg-gradient-to-b from-[#2e8b63] to-[#1b5a3f] border-[#6be8b0] text-white shadow-[0_0_18px_rgba(46,139,99,0.45)] translate-y-[2px]';
              } else if (isSelected && !isCorrectOpt) {
                toneClasses =
                  'bg-gradient-to-b from-[#b93b37] to-[#74221f] border-[#f0837e] text-white shadow-[0_0_16px_rgba(200,65,61,0.45)] translate-y-[2px]';
              } else {
                toneClasses =
                  'bg-[#171c25]/80 border-white/12 text-[#f3efe6]/40';
              }
            }

            return (
              <button
                key={key}
                type="button"
                disabled={phase === 'resolved'}
                onClick={() => onPullKey(key)}
                className={`relative min-h-[44px] sm:min-h-[52px] rounded-xl border-2 font-display text-base sm:text-lg font-bold tracking-wider flex items-center justify-center gap-1.5 transition-all duration-150 shadow-[0_3px_0_rgba(0,0,0,0.45)] sm:shadow-[0_4px_0_rgba(0,0,0,0.45)] active:translate-y-[2px] active:shadow-[0_2px_0_rgba(0,0,0,0.45)] focus-visible:outline-2 focus-visible:outline-[#f0b949] ${toneClasses}`}
              >
                <span>{key}</span>
                <span className="font-mono-num text-[9.5px] sm:text-[10px] font-medium opacity-60 absolute right-1.5 sm:right-2 top-1 sm:top-1.5">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
