import { useEffect, useRef } from 'react';
import { Flame, Hammer, Pause, ShieldAlert, Timer, Volume2, VolumeX } from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicForgeProps {
  level?: number;
  turnNumber: number;
  runeGoal: number;
  forgedCount: number;
  integrityLeft: number;
  maxIntegrity: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  strikeTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onStrikeRune: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface SealNode {
  key: AnswerKey;
  slotIndex: number;
  offsetXRatio: number;
  offsetYRatio: number;
  radiusScale: number;
  tilt: number;
  pulsePhase: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'spark' | 'smoke' | 'ember';
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

const SEAL_ACCENTS: Record<AnswerKey, { fill: string; rim: string; glow: string }> = {
  A: { fill: '#2c1718', rim: '#ea6c5d', glow: 'rgba(234, 108, 93, 0.5)' },
  B: { fill: '#152232', rim: '#5aa9f5', glow: 'rgba(90, 169, 245, 0.5)' },
  C: { fill: '#13281f', rim: '#48c98f', glow: 'rgba(72, 201, 143, 0.5)' },
  D: { fill: '#2b2012', rim: '#f0b949', glow: 'rgba(240, 185, 73, 0.55)' },
};

function buildSealLayout(seed: number): SealNode[] {
  const order: AnswerKey[] = [...KEYS];
  let s = seed * 2654435761 + 2246822519;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((key, idx) => ({
    key,
    slotIndex: idx,
    offsetXRatio: (rand() - 0.5) * 0.08,
    offsetYRatio: (rand() - 0.5) * 0.14,
    radiusScale: 0.92 + rand() * 0.18,
    tilt: (rand() - 0.5) * 0.28,
    pulsePhase: rand() * Math.PI * 2,
  }));
}

function drawOctagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = rotation + (i * Math.PI) / 4 + Math.PI / 8;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function RelicForge({
  level = 1,
  turnNumber,
  runeGoal,
  forgedCount,
  integrityLeft,
  maxIntegrity,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  strikeTrigger,
  muted,
  onToggleMute,
  onPause,
  onStrikeRune,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicForgeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 640, height: 360 });
  const anvilRecoilRef = useRef(0);

  const sealsRef = useRef<SealNode[]>(buildSealLayout(1));
  const hoveredKeyRef = useRef<AnswerKey | null>(null);
  const draggingRef = useRef<{
    active: boolean;
    pointerId: number | null;
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    x: 320,
    y: 120,
    startX: 320,
    startY: 120,
    moved: false,
  });

  const hammerAnimRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    progress: number;
    impacted: boolean;
    key: AnswerKey | null;
  }>({
    active: false,
    startX: 320,
    startY: 120,
    targetX: 320,
    targetY: 220,
    progress: 0,
    impacted: false,
    key: null,
  });

  const particlesRef = useRef<SparkParticle[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const shakeRef = useRef(0);
  const lastTriggerIdRef = useRef(0);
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
    runeGoal,
    forgedCount,
    integrityLeft,
    streak,
    phase,
    correctKey,
    selectedKey,
    onStrikeRune,
  });
  propsRef.current = {
    level,
    turnNumber,
    runeGoal,
    forgedCount,
    integrityLeft,
    streak,
    phase,
    correctKey,
    selectedKey,
    onStrikeRune,
  };

  // Scramble rune seal positions subtly each turn
  useEffect(() => {
    sealsRef.current = buildSealLayout(turnNumber);
    hoveredKeyRef.current = null;
    draggingRef.current.moved = false;
    hammerAnimRef.current.active = false;
  }, [turnNumber]);

  // Trigger hammer smash + sparks whenever an answer resolves
  useEffect(() => {
    if (!strikeTrigger || strikeTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = strikeTrigger.id;

    const { width, height } = sizeRef.current;
    const positions = getSealPositions(
      width,
      height,
      sealsRef.current,
      performance.now() * 0.001,
      propsRef.current.level
    );
    const sealPos = positions.find((p) => p.key === strikeTrigger.key);
    const targetX = sealPos ? sealPos.x : width * 0.5;
    const targetY = sealPos ? sealPos.y : height * 0.65;

    const startX = draggingRef.current.moved ? draggingRef.current.x : width * 0.5;
    const startY = draggingRef.current.moved ? draggingRef.current.y : Math.max(82, height * 0.25);
    draggingRef.current.moved = false;

    hammerAnimRef.current = {
      active: true,
      startX,
      startY,
      targetX,
      targetY,
      progress: 0,
      impacted: false,
      key: strikeTrigger.key,
    };
  }, [strikeTrigger]);

  // Resize observer updates backing store cleanly outside rAF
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

  function getSealPositions(
    w: number,
    h: number,
    seals: SealNode[],
    timeSec = 0,
    lv = 1
  ) {
    const isShort = h < 280;
    const hudTop = isShort ? 44 : 64;
    const safeBottom = isShort ? 28 : 38;
    const usableH = Math.max(108, h - hudTop - safeBottom);
    const usableW = Math.max(220, w - 32);
    const baseRadius = Math.min(34, Math.max(18, Math.min(usableW * 0.08, usableH * 0.145)));

    // Two seals flank upper-left/right, two lower-left/right around the central anvil blade
    const anchors = [
      { x: w * 0.17, y: hudTop + usableH * 0.28 },
      { x: w * 0.83, y: hudTop + usableH * 0.28 },
      { x: w * 0.22, y: hudTop + usableH * 0.78 },
      { x: w * 0.78, y: hudTop + usableH * 0.78 },
    ];

    const driftAmp = lv >= 6 ? Math.min(isShort ? 12 : 22, 6 + (lv - 6) * 1.4) : 0;
    const driftSpeed = 1.25 + Math.max(0, lv - 6) * 0.12;

    return seals.map((seal) => {
      const anchor = anchors[seal.slotIndex] ?? anchors[0];
      const dx = driftAmp > 0 ? Math.sin(timeSec * driftSpeed + seal.pulsePhase) * driftAmp : 0;
      const dy =
        driftAmp > 0
          ? Math.cos(timeSec * driftSpeed * 0.85 + seal.pulsePhase * 1.3) * (driftAmp * 0.65)
          : 0;
      return {
        ...seal,
        x: Math.max(
          baseRadius + 14,
          Math.min(w - baseRadius - 14, anchor.x + seal.offsetXRatio * w + dx)
        ),
        y: Math.max(
          hudTop + baseRadius + 4,
          Math.min(h - safeBottom - baseRadius - 4, anchor.y + seal.offsetYRatio * usableH + dy)
        ),
        r: baseRadius * seal.radiusScale,
      };
    });
  }

  function spawnImpactFx(x: number, y: number, isCorrect: boolean, isFinished: boolean) {
    anvilRecoilRef.current = 1;
    if (isCorrect) {
      if (isFinished) soundEngine.playRelicForged();
      else soundEngine.playAnvilStrike();

      shakeRef.current = isFinished ? 11 : 7;
      ringsRef.current.push({
        x,
        y,
        radius: 16,
        maxRadius: isFinished ? 140 : 96,
        life: 0,
        maxLife: 0.45,
        color: isFinished ? '#fff4b0' : '#f0b949',
      });
      const count = isFinished ? 44 : 28;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 90 + Math.random() * 210;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 45,
          size: 2 + Math.random() * 3.4,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.45,
          color: i % 3 === 0 ? '#fff6cc' : i % 2 === 0 ? '#f0b949' : '#ff8a3d',
          kind: 'spark',
        });
      }
      feedbackRef.current = {
        text: isFinished ? 'RELIC FORGED!' : 'RUNE TEMPERED',
        subtext: isFinished ? 'Sunblade complete' : 'Clean hammer strike',
        tone: 'good',
        life: 0,
        maxLife: 1.5,
      };
    } else {
      soundEngine.playForgeCrack();
      shakeRef.current = 10;
      ringsRef.current.push({
        x,
        y,
        radius: 14,
        maxRadius: 84,
        life: 0,
        maxLife: 0.4,
        color: '#e0584f',
      });
      for (let i = 0; i < 20; i++) {
        const ang = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 110;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 35,
          size: 5 + Math.random() * 8,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.4,
          color: i % 2 === 0 ? 'rgba(185, 195, 208, 0.55)' : 'rgba(224, 88, 79, 0.65)',
          kind: 'smoke',
        });
      }
      feedbackRef.current = {
        text: 'SLAG CRACK!',
        subtext: `True rune: ${propsRef.current.correctKey}`,
        tone: 'bad',
        life: 0,
        maxLife: 1.6,
      };
    }
  }

  // Main render & animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const { width: w, height: h } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Background ambient embers
      if (Math.random() < 0.35 && particlesRef.current.length < 90) {
        particlesRef.current.push({
          x: w * (0.15 + Math.random() * 0.7),
          y: h - 10,
          vx: (Math.random() - 0.5) * 18,
          vy: -26 - Math.random() * 34,
          size: 1.4 + Math.random() * 2,
          life: 0,
          maxLife: 1.6 + Math.random() * 1.4,
          color: Math.random() < 0.5 ? '#ffae42' : '#ffe294',
          kind: 'ember',
        });
      }

      // Advance hammer strike animation
      const anim = hammerAnimRef.current;
      if (anim.active) {
        anim.progress = Math.min(1, anim.progress + dt * 4.4);
        if (anim.progress >= 0.62 && !anim.impacted) {
          anim.impacted = true;
          const isCorrect = anim.key === propsRef.current.correctKey;
          const isFinished = isCorrect && propsRef.current.forgedCount >= propsRef.current.runeGoal;
          spawnImpactFx(anim.targetX, anim.targetY, isCorrect, isFinished);
        }
        if (anim.progress >= 1) {
          anim.active = false;
        }
      }

      // Update particles & rings
      particlesRef.current = particlesRef.current.filter((p) => {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') {
          p.vy += 320 * dt;
        } else if (p.kind === 'smoke') {
          p.vx *= 0.96;
          p.vy -= 18 * dt;
          p.size += 8 * dt;
        }
        return p.life < p.maxLife;
      });

      ringsRef.current = ringsRef.current.filter((r) => {
        r.life += dt;
        const t = r.life / r.maxLife;
        r.radius = 14 + (r.maxRadius - 14) * (1 - Math.pow(1 - t, 2.4));
        return r.life < r.maxLife;
      });

      if (feedbackRef.current) {
        feedbackRef.current.life += dt;
        if (feedbackRef.current.life >= feedbackRef.current.maxLife) {
          feedbackRef.current = null;
        }
      }

      if (anvilRecoilRef.current > 0) {
        anvilRecoilRef.current = Math.max(0, anvilRecoilRef.current - dt * 5.2);
      }

      shakeRef.current = Math.max(0, shakeRef.current - dt * 28);
      const sx = shakeRef.current > 0.2 ? (Math.random() - 0.5) * shakeRef.current : 0;
      const sy = shakeRef.current > 0.2 ? (Math.random() - 0.5) * shakeRef.current : 0;

      ctx.save();
      ctx.translate(sx, sy);

      // 2. Central Anvil Pedestal, Bellows Heat Pulse & Forging Sunblade
      const centerX = w * 0.5;
      const anvilSquash = Math.sin(anvilRecoilRef.current * Math.PI) * 5;
      const anvilY = Math.max(150, h * 0.54) + anvilSquash;
      const bladeLen = Math.min(210, Math.max(136, w * 0.34));
      const bellowsPulse = 0.26 + (Math.sin(now * 0.0038) * 0.5 + 0.5) * 0.14 + anvilRecoilRef.current * 0.25;

      // Warm bellows furnace glow underneath anvil
      const forgeGlow = ctx.createRadialGradient(centerX, anvilY + 6, 12, centerX, anvilY + 6, bladeLen * 0.96);
      forgeGlow.addColorStop(0, `rgba(255, 166, 56, ${bellowsPulse.toFixed(3)})`);
      forgeGlow.addColorStop(0.5, 'rgba(217, 107, 39, 0.16)');
      forgeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = forgeGlow;
      ctx.beginPath();
      ctx.arc(centerX, anvilY + 6, bladeLen * 0.96, 0, Math.PI * 2);
      ctx.fill();

      // Grounded hearth contact shadow + sculpted beveled anvil pedestal
      ctx.save();
      ctx.translate(centerX, anvilY + 18);
      ctx.scale(1 + anvilRecoilRef.current * 0.03, 1 - anvilRecoilRef.current * 0.06);

      ctx.fillStyle = 'rgba(5, 7, 11, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 30, bladeLen * 0.54, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stepped iron base feet
      ctx.fillStyle = '#151922';
      ctx.strokeStyle = 'rgba(217, 155, 38, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-bladeLen * 0.44, 24);
      ctx.lineTo(-bladeLen * 0.32, 6);
      ctx.lineTo(bladeLen * 0.32, 6);
      ctx.lineTo(bladeLen * 0.44, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Anvil face with tapered horn on right
      const anvilGrad = ctx.createLinearGradient(0, -16, 0, 14);
      anvilGrad.addColorStop(0, '#2b3240');
      anvilGrad.addColorStop(1, '#12161e');
      ctx.fillStyle = anvilGrad;
      ctx.strokeStyle = anvilRecoilRef.current > 0.2 ? 'rgba(255, 226, 140, 0.78)' : 'rgba(217, 155, 38, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-bladeLen * 0.54, -14);
      ctx.lineTo(bladeLen * 0.46, -14);
      ctx.lineTo(bladeLen * 0.62, -6);
      ctx.lineTo(bladeLen * 0.4, 10);
      ctx.lineTo(-bladeLen * 0.48, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Forged Sunblade resting horizontally across anvil (Level 3+ plasma & Level 9+ Mythril Crown)
      const { forgedCount: currForged, runeGoal: currGoal, level: currLv, streak: currStreak } = propsRef.current;
      const heatRatio = Math.min(1, currForged / Math.max(1, currGoal));
      const plasmaHeat = currLv >= 3 && currStreak >= 2;
      const mythrilBlade = currLv >= 9;
      ctx.save();
      ctx.translate(centerX, anvilY - 4);

      // Pommel + Guard on Left
      ctx.fillStyle = mythrilBlade ? '#fff0a8' : '#d99b26';
      ctx.beginPath();
      ctx.arc(-bladeLen * 0.54, 0, mythrilBlade ? 7.8 : 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3c3022';
      ctx.fillRect(-bladeLen * 0.51, -3, 18, 6);
      ctx.fillStyle = plasmaHeat ? '#7cc4ff' : '#f0b949';
      ctx.beginPath();
      ctx.roundRect(-bladeLen * 0.4, -15, 7, 30, 3);
      ctx.fill();

      // Blade Steel Body
      const bladeGrad = ctx.createLinearGradient(-bladeLen * 0.36, 0, bladeLen * 0.52, 0);
      if (mythrilBlade) {
        bladeGrad.addColorStop(0, '#c8e4ff');
        bladeGrad.addColorStop(0.55, '#ffe794');
        bladeGrad.addColorStop(1, '#ffffff');
      } else if (plasmaHeat) {
        bladeGrad.addColorStop(0, '#72c2ff');
        bladeGrad.addColorStop(0.65, '#ffe082');
        bladeGrad.addColorStop(1, '#ffffff');
      } else {
        bladeGrad.addColorStop(0, heatRatio > 0.5 ? '#ffe7a6' : '#8590a3');
        bladeGrad.addColorStop(0.65, heatRatio > 0.2 ? '#e0a94c' : '#5e6676');
        bladeGrad.addColorStop(1, '#fff0c4');
      }
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(-bladeLen * 0.36, -9);
      ctx.lineTo(bladeLen * 0.38, -7);
      ctx.lineTo(bladeLen * 0.52, 0);
      ctx.lineTo(bladeLen * 0.38, 7);
      ctx.lineTo(-bladeLen * 0.36, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = plasmaHeat ? 'rgba(130, 212, 255, 0.78)' : 'rgba(255, 240, 190, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Progressive molten forge vein glowing from guard toward tip
      if (heatRatio > 0) {
        const veinEnd = -bladeLen * 0.32 + bladeLen * 0.74 * heatRatio;
        ctx.strokeStyle = plasmaHeat ? 'rgba(140, 224, 255, 0.9)' : 'rgba(255, 196, 86, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-bladeLen * 0.32, 0);
        ctx.lineTo(veinEnd, 0);
        ctx.stroke();
      }

      // 6 Temper Rune Sockets along blade fuller (gradient halo instead of shadowBlur)
      const socketStart = -bladeLen * 0.26;
      const socketSpan = bladeLen * 0.58;
      for (let i = 0; i < currGoal; i++) {
        const rx = socketStart + (socketSpan * i) / Math.max(1, currGoal - 1);
        const lit = i < currForged;
        ctx.save();
        ctx.translate(rx, 0);
        if (lit) {
          const rg = ctx.createRadialGradient(0, 0, 1, 0, 0, 10);
          rg.addColorStop(0, 'rgba(255, 232, 146, 0.65)');
          rg.addColorStop(1, 'rgba(240, 185, 73, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = lit ? '#fff3be' : 'rgba(15, 18, 24, 0.85)';
        ctx.strokeStyle = lit ? '#f0b949' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(4.5, 0);
        ctx.lineTo(0, 4.5);
        ctx.lineTo(-4.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 3. Four Dynamic Octagonal Rune Seals (A, B, C, D)
      const seals = getSealPositions(w, h, sealsRef.current, now * 0.001, currLv);
      const { phase: currPhase, correctKey: currCorrect, selectedKey: currSelected } = propsRef.current;

      for (const s of seals) {
        const accent = SEAL_ACCENTS[s.key];
        const isHovered = currPhase === 'answering' && hoveredKeyRef.current === s.key;
        const isSelected = currSelected === s.key;
        const isTrueSeal = currPhase === 'resolved' && s.key === currCorrect;
        const isWrongPicked = currPhase === 'resolved' && isSelected && s.key !== currCorrect;

        const bob = Math.sin(now * 0.0024 + s.pulsePhase) * 2.5;
        const syPos = s.y + bob;

        ctx.save();
        ctx.translate(s.x, syPos);

        // Radial glow aura (no expensive shadowBlur)
        if (isHovered || isTrueSeal || isWrongPicked) {
          const halo = ctx.createRadialGradient(0, 0, s.r * 0.35, 0, 0, s.r * 1.6);
          halo.addColorStop(
            0,
            isTrueSeal ? 'rgba(62, 196, 140, 0.48)' : isWrongPicked ? 'rgba(224, 88, 79, 0.48)' : accent.glow
          );
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, s.r * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Outer Ring / Pedestal Frame
        drawOctagon(ctx, 0, 0, s.r, s.tilt);
        ctx.fillStyle = isTrueSeal
          ? '#163829'
          : isWrongPicked
            ? '#3c1616'
            : accent.fill;
        ctx.fill();

        ctx.lineWidth = isHovered || isTrueSeal || isWrongPicked ? 3 : 2;
        ctx.strokeStyle = isTrueSeal
          ? '#5ee0a4'
          : isWrongPicked
            ? '#f27e7a'
            : isHovered
              ? '#fff0c2'
              : accent.rim;
        ctx.stroke();

        // Inner Rune Circle
        ctx.beginPath();
        ctx.arc(0, 0, s.r * 0.68, 0, Math.PI * 2);
        ctx.strokeStyle = isTrueSeal
          ? 'rgba(94, 224, 164, 0.55)'
          : isWrongPicked
            ? 'rgba(242, 126, 122, 0.55)'
            : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Key Letter (A / B / C / D)
        ctx.fillStyle = isTrueSeal ? '#c9ffe5' : isWrongPicked ? '#ffc4c2' : '#f7f1e3';
        ctx.font = `700 ${Math.round(s.r * 0.72)}px Cinzel, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.key, 0, 1);

        ctx.restore();
      }

      // 4. Shockwave Rings & Particles
      for (const r of ringsRef.current) {
        const alpha = Math.max(0, 1 - r.life / r.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3 * alpha + 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const p of particlesRef.current) {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Arcane Smithing Hammer (Idle Hover, Pointer Drag, or Strike Swing)
      let hammerX = w * 0.5;
      const idleHammerY = Math.max(h < 280 ? 54 : 82, anvilY - (h < 280 ? 48 : 76));
      let hammerY = idleHammerY + Math.sin(now * 0.003) * 4;
      let hammerAngle = -0.35 + Math.sin(now * 0.0022) * 0.05;
      let hammerScale = 1;

      if (anim.active) {
        const t = anim.progress;
        // Ease swiftly down to impact at 0.62, then recoil gently back
        if (t < 0.62) {
          const p = t / 0.62;
          const ease = p * p;
          hammerX = anim.startX + (anim.targetX - anim.startX) * ease;
          hammerY = anim.startY + (anim.targetY - anim.startY) * ease - Math.sin(p * Math.PI) * 34;
          hammerAngle = -0.75 + ease * 1.15;
          hammerScale = 1 + Math.sin(p * Math.PI) * 0.14;
        } else {
          const p = (t - 0.62) / 0.38;
          hammerX = anim.targetX + (w * 0.5 - anim.targetX) * p;
          hammerY = anim.targetY + (idleHammerY - anim.targetY) * p;
          hammerAngle = 0.4 - p * 0.75;
        }
      } else if (draggingRef.current.active && currPhase === 'answering') {
        hammerX = draggingRef.current.x;
        hammerY = draggingRef.current.y;
        hammerAngle = hoveredKeyRef.current ? -0.58 : -0.25;
        hammerScale = 1.08;
      }

      // Crescent hammer swing smear arc during strike descent
      if (anim.active && anim.progress > 0.08 && anim.progress < 0.66) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 228, 146, 0.48)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(anim.startX, anim.startY - 10);
        ctx.quadraticCurveTo(
          (anim.startX + anim.targetX) * 0.5,
          Math.min(anim.startY, anim.targetY) - 42,
          hammerX,
          hammerY
        );
        ctx.stroke();
        ctx.restore();
      }

      // Draw Hammer when answering or mid-swing
      if (currPhase === 'answering' || anim.active) {
        ctx.save();
        ctx.translate(hammerX, hammerY);
        ctx.rotate(hammerAngle);
        ctx.scale(hammerScale, hammerScale);

        // Soft warm radial halo around hammer head
        const hHalo = ctx.createRadialGradient(0, -7, 4, 0, -7, 28);
        hHalo.addColorStop(0, hoveredKeyRef.current ? 'rgba(255, 228, 158, 0.42)' : 'rgba(240, 185, 73, 0.24)');
        hHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = hHalo;
        ctx.beginPath();
        ctx.arc(0, -7, 28, 0, Math.PI * 2);
        ctx.fill();

        // Wooden/Brass Handle
        ctx.fillStyle = '#8b5a2b';
        ctx.strokeStyle = '#d99b26';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-3.5, -2, 7, 36, 3);
        ctx.fill();
        ctx.stroke();

        // Heavy Engraved Beveled Smithing Hammer Head
        const headGrad = ctx.createLinearGradient(-19, -15, 19, 2);
        headGrad.addColorStop(0, '#ffe8a8');
        headGrad.addColorStop(0.5, '#d99b26');
        headGrad.addColorStop(1, '#7a4d0e');
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.moveTo(-18, -14);
        ctx.lineTo(15, -14);
        ctx.lineTo(20, -9);
        ctx.lineTo(16, 1);
        ctx.lineTo(-18, 1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fff3d1';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.restore();
      }

      // 6. Floating Impact Callout Banner
      if (feedbackRef.current) {
        const fb = feedbackRef.current;
        const alpha = fb.life < 0.15 ? fb.life / 0.15 : Math.max(0, 1 - (fb.life - 0.8) / (fb.maxLife - 0.8));
        ctx.save();
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.textAlign = 'center';
        ctx.font = '700 17px Cinzel, Georgia, serif';
        ctx.fillStyle = fb.tone === 'good' ? '#8ef5c4' : '#ff9d99';
        ctx.fillText(fb.text, w * 0.5, Math.max(82, anvilY - 62));
        ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(247, 241, 227, 0.9)';
        ctx.fillText(fb.subtext, w * 0.5, Math.max(100, anvilY - 43));
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const findHitSeal = (x: number, y: number): AnswerKey | null => {
    const { width, height } = sizeRef.current;
    const seals = getSealPositions(
      width,
      height,
      sealsRef.current,
      performance.now() * 0.001,
      propsRef.current.level
    );
    let best: { key: AnswerKey; dist: number } | null = null;
    for (const s of seals) {
      const dist = Math.hypot(x - s.x, y - s.y);
      if (dist <= s.r + 16 && (!best || dist < best.dist)) {
        best = { key: s.key, dist };
      }
    }
    return best ? best.key : null;
  };

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'answering') return;
    const { x, y } = getPointerCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const directSeal = findHitSeal(x, y);
    hoveredKeyRef.current = directSeal;
    draggingRef.current = {
      active: true,
      pointerId: e.pointerId,
      x,
      y,
      startX: x,
      startY: y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getPointerCoords(e);
    hoveredKeyRef.current = phase === 'answering' ? findHitSeal(x, y) : null;
    if (!draggingRef.current.active || draggingRef.current.pointerId !== e.pointerId) return;
    if (Math.hypot(x - draggingRef.current.startX, y - draggingRef.current.startY) > 10) {
      draggingRef.current.moved = true;
    }
    draggingRef.current.x = x;
    draggingRef.current.y = y;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current.active || draggingRef.current.pointerId !== e.pointerId) return;
    const { x, y } = getPointerCoords(e);
    const hitKey = findHitSeal(x, y);
    draggingRef.current.active = false;
    draggingRef.current.pointerId = null;

    if (phase === 'answering' && hitKey) {
      onStrikeRune(hitKey);
    } else {
      draggingRef.current.moved = false;
    }
  };

  const handlePointerCancel = () => {
    draggingRef.current.active = false;
    draggingRef.current.pointerId = null;
    draggingRef.current.moved = false;
    hoveredKeyRef.current = null;
  };

  const temperPct = Math.round((forgedCount / Math.max(1, runeGoal)) * 100);

  return (
    <section
      ref={containerRef}
      aria-label="Relic Forge Anvil"
      className="relative w-full h-full overflow-hidden bg-[#0e1116] select-none"
    >
      <img
        src={GAME_ART.forgeSanctuary}
        alt="Arcane smithy sanctuary"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#0a0d12]/72 via-[#0e1014]/45 to-[#0a0b10]/84"
      />
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={() => {
          if (!draggingRef.current.active) hoveredKeyRef.current = null;
        }}
        className="relative z-10 w-full h-full block touch-none cursor-crosshair"
      />

      {/* Top HUD */}
      <div className="absolute top-0 left-0 right-0 z-20 px-2.5 sm:px-4 pt-2 sm:pt-3 flex items-center justify-between gap-2 pointer-events-none">
        {/* Left: Level + Runes Tempered + Integrity */}
        <div className="flex items-center gap-2 sm:gap-2.5 bg-[#10141c]/92 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5 pointer-events-auto">
          <span className="font-display text-[11px] font-bold text-[#f0b949] whitespace-nowrap">
            Lv {level}
          </span>
          <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <Hammer className="w-3.5 h-3.5 text-[#f0b949]" />
            <span className="font-mono-num text-xs font-bold text-[#f7f1e3]">
              {forgedCount}/{runeGoal}
            </span>
          </div>
          <div className="hidden sm:block w-16 h-1.5 rounded-full bg-white/12 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#d99b26] to-[#fff0a6] transition-all duration-300"
              style={{ width: `${temperPct}%` }}
            />
          </div>
          <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
          <div className="flex items-center gap-1" title={`${integrityLeft} of ${maxIntegrity} Anvil Integrity`}>
            {Array.from({ length: maxIntegrity }).map((_, i) => {
              const intact = i < integrityLeft;
              return intact ? (
                <Flame key={i} className="w-3.5 h-3.5 text-[#f09b49] fill-[#f09b49]/35" />
              ) : (
                <ShieldAlert key={i} className="w-3.5 h-3.5 text-white/25" />
              );
            })}
          </div>
        </div>

        {/* Right: Speed Timer, Streak, Score, Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {speedTimerEnabled && turnSecondsLeft !== null && phase === 'answering' && (
            <div className="flex items-center gap-1 rounded-lg bg-[#10141c]/82 border border-white/12 px-2 py-1 text-[11px] font-mono-num text-[#f0b949]">
              <Timer className="w-3 h-3" />
              <span>{turnSecondsLeft}s</span>
            </div>
          )}

          <div className="hidden sm:flex items-center gap-2 rounded-lg bg-[#10141c]/82 border border-white/12 px-2.5 py-1 text-xs font-mono-num">
            <span className="text-[#5ee0a4]">×{streak}</span>
            <span className="text-white/20">|</span>
            <span className="text-[#f0b949] font-semibold">{score}</span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#10141c]/82 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause forge"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#10141c]/82 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quiet Bottom Instruction */}
      <div className="absolute bottom-1.5 sm:bottom-2.5 inset-x-3 sm:inset-x-4 z-20 flex justify-center pointer-events-none">
        <span className="inline-flex items-center rounded-xl bg-[#111620]/90 border border-white/12 px-3 sm:px-3.5 py-1 sm:py-1.5 text-[10.5px] sm:text-[11px] text-[#e8e1d2]/85 max-w-full truncate">
          {phase === 'answering'
            ? 'Tap rune A–D or drag hammer to temper'
            : selectedKey === correctKey
              ? 'Anvil strike rang true — next turn'
              : `Slag crack — true seal was ${correctKey}`}
        </span>
      </div>
    </section>
  );
}
