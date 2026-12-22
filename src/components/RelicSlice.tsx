import { useEffect, useRef } from 'react';
import { Pause, ShieldAlert, Sparkles, Sword, Timer, Volume2, VolumeX } from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicSliceProps {
  level?: number;
  turnNumber: number;
  sliceGoal: number;
  slicedCount: number;
  bladesLeft: number;
  maxBlades: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  sliceTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSliceFruit: (key: AnswerKey) => void;
  onHitHazard?: () => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface FruitNode {
  key: AnswerKey;
  slotIndex: number;
  orbitPhase: number;
  orbitRxRatio: number;
  orbitRyRatio: number;
  spinSpeed: number;
  baseAngle: number;
  radiusScale: number;
  species: 'watermelon' | 'orange' | 'kiwi' | 'dragon';
}

interface BladePoint {
  x: number;
  y: number;
  life: number;
}

interface SplitHalf {
  key: AnswerKey;
  species: FruitNode['species'];
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  cutAngle: number;
  spin: number;
  spinVel: number;
  side: -1 | 1;
  alpha: number;
}

interface JuiceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'drop' | 'spark' | 'bruise';
}

interface SlashFlash {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

const FRUIT_COLORS: Record<
  FruitNode['species'],
  { rind: string; pith: string; flesh: string; juice: string; seed: string }
> = {
  watermelon: {
    rind: '#277a4b',
    pith: '#d8f3dc',
    flesh: '#e64949',
    juice: '#ff7070',
    seed: '#1b1817',
  },
  orange: {
    rind: '#d97218',
    pith: '#fff2cc',
    flesh: '#ff9f2e',
    juice: '#ffc257',
    seed: '#fff8db',
  },
  kiwi: {
    rind: '#785636',
    pith: '#a8e05f',
    flesh: '#5ec962',
    juice: '#9eff94',
    seed: '#1b1817',
  },
  dragon: {
    rind: '#b8295c',
    pith: '#ffd6e5',
    flesh: '#f5eef2',
    juice: '#ff6ea8',
    seed: '#261e24',
  },
};

function buildFruitLayout(seed: number): FruitNode[] {
  const order: AnswerKey[] = [...KEYS];
  const speciesList: FruitNode['species'][] = ['watermelon', 'orange', 'kiwi', 'dragon'];
  let s = seed * 2654435761 + 19349663;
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
    orbitPhase: rand() * Math.PI * 2,
    orbitRxRatio: 0.025 + rand() * 0.022,
    orbitRyRatio: 0.035 + rand() * 0.025,
    spinSpeed: (idx % 2 === 0 ? 1 : -1) * (1.25 + rand() * 0.85),
    baseAngle: rand() * Math.PI * 2,
    radiusScale: 0.94 + rand() * 0.14,
    species: speciesList[(idx + seed) % speciesList.length],
  }));
}

function segmentIntersectsCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) {
    return Math.hypot(cx - ax, cy - ay) <= r;
  }
  let t = ((cx - ax) * dx + (cy - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(cx - closestX, cy - closestY) <= r;
}

function getAllFruitPositions(
  nodes: FruitNode[],
  width: number,
  height: number,
  timeSec: number,
  level = 1
): Array<{ node: FruitNode; x: number; y: number; r: number }> {
  const isShort = height < 300;
  const sizeFactor = Math.max(0.82, 1 - Math.max(0, level - 8) * 0.02);
  const baseRadius = Math.max(
    isShort ? 17 : 22,
    Math.min(40, width / 13.5, height / (isShort ? 7.8 : 8.8)) * sizeFactor
  );
  const colPositions = [
    { nx: 0.25, ny: 0.34 },
    { nx: 0.75, ny: 0.34 },
    { nx: 0.28, ny: 0.65 },
    { nx: 0.72, ny: 0.65 },
  ];
  const speedScale = Math.min(2.4, 1 + Math.max(0, level - 1) * 0.085);
  const ampScale = level >= 3 ? Math.min(1.8, 1.3 + (level - 3) * 0.05) : 1;
  const safeTop = (isShort ? 42 : 78) + baseRadius;
  const safeBottom = Math.max(safeTop + 34, height - (isShort ? 36 : 66) - baseRadius);

  const list = nodes.map((node) => {
    const anchor = colPositions[node.slotIndex % 4];
    const clampedY = Math.min(safeBottom, Math.max(safeTop, anchor.ny * height));
    const r = baseRadius * node.radiusScale;
    const x =
      anchor.nx * width +
      Math.sin(timeSec * 1.15 * speedScale + node.orbitPhase) *
        (width * node.orbitRxRatio * ampScale);
    const y =
      clampedY +
      Math.cos(timeSec * 1.45 * speedScale + node.orbitPhase * 1.3) *
        (height * node.orbitRyRatio * ampScale);
    return { node, x, y, r };
  });

  // 2-pass pairwise separation so orbiting fruits never stack on top of one another
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minDist = a.r + b.r + (isShort ? 8 : 14);
        if (dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const ux = dx / dist;
          const uy = dy / dist;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
      list[i].x = Math.max(list[i].r + 14, Math.min(width - list[i].r - 14, list[i].x));
      list[i].y = Math.max(safeTop, Math.min(safeBottom, list[i].y));
    }
  }

  return list;
}

function getBombPositions(
  width: number,
  height: number,
  timeSec: number,
  level: number
): Array<{ x: number; y: number; r: number }> {
  if (level < 6) return [];
  const r = Math.max(18, Math.min(27, width / 19));
  const bombSpeed = Math.min(2.1, 1 + Math.max(0, level - 6) * 0.08);
  const bombs = [
    {
      x: width * 0.5 + Math.sin(timeSec * 1.45 * bombSpeed) * (width * 0.2),
      y: height * 0.49 + Math.cos(timeSec * 2.15 * bombSpeed) * (height * 0.14),
      r,
    },
  ];
  if (level >= 9) {
    bombs.push({
      x: width * 0.5 + Math.sin(timeSec * 1.45 * bombSpeed + Math.PI) * (width * 0.22),
      y: height * 0.49 + Math.cos(timeSec * 2.15 * bombSpeed + Math.PI) * (height * 0.16),
      r,
    });
  }
  return bombs;
}

export function RelicSlice({
  level = 1,
  turnNumber,
  sliceGoal,
  slicedCount,
  bladesLeft,
  maxBlades,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  sliceTrigger,
  muted,
  onToggleMute,
  onPause,
  onSliceFruit,
  onHitHazard,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicSliceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 640, height: 380 });

  const fruitsRef = useRef<FruitNode[]>(buildFruitLayout(1));
  const hoveredKeyRef = useRef<AnswerKey | null>(null);
  const slicedKeyRef = useRef<AnswerKey | null>(null);
  const cutAngleRef = useRef<number>(-0.55);

  const bladeTrailRef = useRef<BladePoint[]>([]);
  const pointerRef = useRef<{
    down: boolean;
    pointerId: number | null;
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    startX: number;
    startY: number;
    angle: number;
    activeHover: boolean;
  }>({
    down: false,
    pointerId: null,
    x: 320,
    y: 300,
    prevX: 320,
    prevY: 300,
    startX: 320,
    startY: 300,
    angle: -0.75,
    activeHover: false,
  });

  const halvesRef = useRef<SplitHalf[]>([]);
  const particlesRef = useRef<JuiceParticle[]>([]);
  const flashesRef = useRef<SlashFlash[]>([]);
  const shakeRef = useRef(0);
  const lastTriggerIdRef = useRef(0);
  const feedbackRef = useRef<{
    text: string;
    subtext: string;
    tone: 'good' | 'bad';
    life: number;
    maxLife: number;
  } | null>(null);

  const bombCooldownRef = useRef<number>(0);

  const propsRef = useRef({
    level,
    turnNumber,
    sliceGoal,
    slicedCount,
    bladesLeft,
    phase,
    correctKey,
    selectedKey,
    onSliceFruit,
    onHitHazard,
  });
  propsRef.current = {
    level,
    turnNumber,
    sliceGoal,
    slicedCount,
    bladesLeft,
    phase,
    correctKey,
    selectedKey,
    onSliceFruit,
    onHitHazard,
  };

  // Scramble & spawn fresh rotating fruits every turn
  useEffect(() => {
    fruitsRef.current = buildFruitLayout(turnNumber);
    slicedKeyRef.current = null;
    hoveredKeyRef.current = null;
    halvesRef.current = [];
  }, [turnNumber]);

  // Spawn split halves + juice + slash flash when answer resolves
  useEffect(() => {
    if (!sliceTrigger || sliceTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = sliceTrigger.id;

    const { width, height } = sizeRef.current;
    const nowSec = performance.now() * 0.001;
    const positions = getAllFruitPositions(
      fruitsRef.current,
      width,
      height,
      nowSec,
      propsRef.current.level
    );
    const matched = positions.find((p) => p.node.key === sliceTrigger.key);
    if (!matched) return;

    const fruitNode = matched.node;
    const pos = { x: matched.x, y: matched.y, r: matched.r };
    const angle = sliceTrigger.fromCanvas ? cutAngleRef.current : -0.62;
    slicedKeyRef.current = sliceTrigger.key;

    const isCorrect = sliceTrigger.key === propsRef.current.correctKey;
    const colors = FRUIT_COLORS[fruitNode.species];

    soundEngine.playBladeSlice();
    window.setTimeout(() => {
      soundEngine.playFruitSplash(isCorrect);
    }, 55);

    // Add glowing blade slash streak across the fruit
    const slashLen = pos.r * 2.5;
    const dx = Math.cos(angle) * slashLen;
    const dy = Math.sin(angle) * slashLen;
    flashesRef.current.push({
      x1: pos.x - dx,
      y1: pos.y - dy,
      x2: pos.x + dx,
      y2: pos.y + dy,
      life: 0,
      maxLife: 0.34,
      color: isCorrect ? '#ffe794' : '#ff6b66',
    });

    // Move knife to the exit edge of the slash
    pointerRef.current.x = pos.x + dx * 0.65;
    pointerRef.current.y = pos.y + dy * 0.65;
    pointerRef.current.angle = angle;
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      bladeTrailRef.current.push({
        x: pos.x - dx * 0.7 + dx * 1.4 * f,
        y: pos.y - dy * 0.7 + dy * 1.4 * f,
        life: 0.22 + f * 0.08,
      });
    }

    // Spawn two flying fruit halves perpendicular to cut angle
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const splitSpeed = 125;
    halvesRef.current = [
      {
        key: fruitNode.key,
        species: fruitNode.species,
        x: pos.x - nx * 4,
        y: pos.y - ny * 4,
        vx: -nx * splitSpeed + Math.cos(angle) * 35,
        vy: -ny * splitSpeed - 95,
        r: pos.r,
        cutAngle: angle,
        spin: 0,
        spinVel: -2.6,
        side: -1,
        alpha: 1,
      },
      {
        key: fruitNode.key,
        species: fruitNode.species,
        x: pos.x + nx * 4,
        y: pos.y + ny * 4,
        vx: nx * splitSpeed + Math.cos(angle) * 35,
        vy: ny * splitSpeed - 95,
        r: pos.r,
        cutAngle: angle,
        spin: 0,
        spinVel: 2.6,
        side: 1,
        alpha: 1,
      },
    ];

    // Juice droplets & sparks
    for (let i = 0; i < 28; i++) {
      const pAng = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      particlesRef.current.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(pAng) * spd,
        vy: Math.sin(pAng) * spd - 65,
        size: 2.5 + Math.random() * 4.5,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.4,
        color: isCorrect ? (i % 3 === 0 ? '#ffe59e' : colors.juice) : i % 2 === 0 ? '#d94844' : '#7a5275',
        kind: isCorrect ? (i % 3 === 0 ? 'spark' : 'drop') : 'bruise',
      });
    }

    if (!isCorrect) {
      shakeRef.current = 9;
    }

    feedbackRef.current = {
      text: isCorrect ? 'CLEAN SLICE!' : 'WRONG FRUIT!',
      subtext: isCorrect
        ? `Sliced Fruit ${sliceTrigger.key} cleanly`
        : `Fruit ${sliceTrigger.key} missed the answer (−1 blade)`,
      tone: isCorrect ? 'good' : 'bad',
      life: 0,
      maxLife: 1.4,
    };
  }, [sliceTrigger]);

  // Resize observer updates canvas backing dimensions cleanly outside rAF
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

  // Main 60fps Canvas loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const drawFruitInterior = (
      r: number,
      species: FruitNode['species'],
      spinAngle: number
    ) => {
      const col = FRUIT_COLORS[species];
      ctx.save();
      ctx.rotate(spinAngle);

      // Outer rind
      ctx.fillStyle = col.rind;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Watermelon stripes
      if (species === 'watermelon') {
        ctx.strokeStyle = '#15472a';
        ctx.lineWidth = r * 0.14;
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.92, a - 0.12, a + 0.12);
          ctx.stroke();
        }
      }

      // Pith ring
      ctx.fillStyle = col.pith;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.87, 0, Math.PI * 2);
      ctx.fill();

      // Juicy flesh
      ctx.fillStyle = col.flesh;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.79, 0, Math.PI * 2);
      ctx.fill();

      // Species interior details rotating smoothly
      if (species === 'orange') {
        ctx.strokeStyle = col.pith;
        ctx.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
          ctx.stroke();
        }
      } else if (species === 'kiwi') {
        ctx.fillStyle = '#e8f7c8';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col.seed;
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI * 2) / 10;
          ctx.beginPath();
          ctx.ellipse(
            Math.cos(a) * r * 0.5,
            Math.sin(a) * r * 0.5,
            2.4,
            1.3,
            a,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      } else if (species === 'watermelon') {
        ctx.fillStyle = col.seed;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + 0.2;
          ctx.beginPath();
          ctx.ellipse(
            Math.cos(a) * r * 0.54,
            Math.sin(a) * r * 0.54,
            2.8,
            1.6,
            a,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      } else {
        // Dragonfruit seeds
        ctx.fillStyle = col.seed;
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI * 2) / 12;
          const dist = i % 2 === 0 ? r * 0.58 : r * 0.43;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Gloss highlight arc
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, -Math.PI * 0.85, -Math.PI * 0.35);
      ctx.stroke();

      ctx.restore();
    };

    const drawFruitExterior = (
      r: number,
      species: FruitNode['species'],
      spinAngle: number
    ) => {
      ctx.save();
      ctx.rotate(spinAngle);

      if (species === 'dragon') {
        // Pointed lime-tipped dragonfruit fins around crimson skin
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.save();
          ctx.rotate(a);
          ctx.fillStyle = '#5ec962';
          ctx.beginPath();
          ctx.moveTo(r * 0.84, -r * 0.14);
          ctx.quadraticCurveTo(r * 1.18, -r * 0.04, r * 1.12, r * 0.08);
          ctx.lineTo(r * 0.84, r * 0.14);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      const rx = species === 'kiwi' ? r * 0.92 : r;
      const ry = species === 'kiwi' ? r * 1.03 : r;
      const grad = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, r * 0.1, 0, 0, r * 1.05);

      if (species === 'watermelon') {
        grad.addColorStop(0, '#5fd184');
        grad.addColorStop(0.55, '#277a4b');
        grad.addColorStop(1, '#103b22');
      } else if (species === 'orange') {
        grad.addColorStop(0, '#ffd46b');
        grad.addColorStop(0.55, '#eb7f1c');
        grad.addColorStop(1, '#8c3d08');
      } else if (species === 'kiwi') {
        grad.addColorStop(0, '#b58c58');
        grad.addColorStop(0.6, '#7a5634');
        grad.addColorStop(1, '#432c17');
      } else {
        grad.addColorStop(0, '#ff6ea8');
        grad.addColorStop(0.6, '#b8295c');
        grad.addColorStop(1, '#5e102e');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Surface details per whole fruit species
      if (species === 'watermelon') {
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = '#124226';
        ctx.lineWidth = r * 0.15;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(i * r * 0.36, -r);
          ctx.quadraticCurveTo(i * r * 0.22, 0, i * r * 0.36, r);
          ctx.stroke();
        }
        ctx.restore();
      } else if (species === 'orange') {
        // Citrus dimple pores & top leaf
        ctx.fillStyle = 'rgba(130, 50, 5, 0.32)';
        for (let i = 0; i < 9; i++) {
          const a = (i * Math.PI * 2) / 9;
          const dist = r * (0.45 + (i % 2) * 0.22);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#47b35b';
        ctx.beginPath();
        ctx.ellipse(r * 0.22, -r * 0.96, r * 0.26, r * 0.11, -0.38, 0, Math.PI * 2);
        ctx.fill();
      } else if (species === 'kiwi') {
        ctx.strokeStyle = 'rgba(255, 224, 178, 0.28)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI * 2) / 10;
          const dist = r * (0.48 + (i % 2) * 0.2);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * dist, Math.sin(a) * dist);
          ctx.lineTo(Math.cos(a) * (dist + 3.5), Math.sin(a) * (dist + 3.5));
          ctx.stroke();
        }
      }

      // 3D Gloss highlight crescent
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, -Math.PI * 0.85, -Math.PI * 0.38);
      ctx.stroke();

      ctx.restore();
    };

    const drawWholeFruit = (
      cx: number,
      cy: number,
      r: number,
      node: FruitNode,
      spinAngle: number,
      hovered: boolean,
      stateTone: 'idle' | 'correct' | 'wrong' | 'dim'
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      if (stateTone === 'dim') ctx.globalAlpha = 0.34;

      // Soft shadow & highlight halo
      const halo = ctx.createRadialGradient(0, 4, r * 0.5, 0, 4, r * 1.38);
      halo.addColorStop(
        0,
        stateTone === 'correct'
          ? 'rgba(94, 224, 164, 0.55)'
          : stateTone === 'wrong'
            ? 'rgba(224, 88, 79, 0.55)'
            : hovered
              ? 'rgba(255, 229, 158, 0.55)'
              : 'rgba(0, 0, 0, 0.38)'
      );
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 4, r * 1.38, 0, Math.PI * 2);
      ctx.fill();

      drawFruitExterior(r, node.species, spinAngle);

      // Crisp selection / hover rim
      if (hovered || stateTone !== 'idle') {
        ctx.strokeStyle =
          stateTone === 'correct'
            ? '#6bf0b4'
            : stateTone === 'wrong'
              ? '#f06b65'
              : '#ffe59e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Upright embedded Option Medallion (always readable while fruit spins!)
      const badgeR = Math.max(12.5, r * 0.38);
      ctx.fillStyle =
        stateTone === 'correct'
          ? '#2e8b63'
          : stateTone === 'wrong'
            ? '#c8413d'
            : 'rgba(17, 22, 30, 0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hovered ? '#ffe59e' : '#f0b949';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = '#fff9eb';
      ctx.font = `700 ${Math.round(badgeR * 1.15)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.key, 0, 1);

      ctx.restore();
    };

    const drawKnife = (x: number, y: number, angleRad: number, activeSlash: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleRad);

      // Soft blade shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(-6, 6, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wooden handle + brass bolster
      ctx.fillStyle = '#5c361a';
      ctx.strokeStyle = '#d99b26';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-34, -4.5, 19, 9, 3);
      ctx.fill();
      ctx.stroke();

      // Brass guard
      ctx.fillStyle = '#f0b949';
      ctx.fillRect(-16, -6.5, 4, 13);

      // Gleaming curved steel blade pointing right (+X)
      const bladeGrad = ctx.createLinearGradient(-12, -8, 30, 8);
      bladeGrad.addColorStop(0, '#c6d2dc');
      bladeGrad.addColorStop(0.55, '#f7fbff');
      bladeGrad.addColorStop(1, activeSlash ? '#fff3bd' : '#a9bac7');
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(14, -6);
      ctx.quadraticCurveTo(28, -5, 34, 0);
      ctx.quadraticCurveTo(24, 7, -12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = activeSlash ? '#ffe59e' : '#7b8d9c';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const nowSec = now * 0.001;

      const { width, height } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const state = propsRef.current;
      if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt * 28);

      ctx.save();
      if (shakeRef.current > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current,
          (Math.random() - 0.5) * shakeRef.current
        );
      }

      // 2. Rotating Volumetric Fruits with pairwise overlap separation
      const fruitPositions = getAllFruitPositions(fruitsRef.current, width, height, nowSec, state.level);
      fruitPositions.forEach(({ node, x, y, r }) => {
        if (state.phase === 'resolved' && slicedKeyRef.current === node.key) return;
        const spinSpeed = node.spinSpeed * (state.level >= 6 ? 1.35 : state.level >= 3 ? 1.15 : 1);
        const spinAngle = node.baseAngle + nowSec * spinSpeed;
        const isResolved = state.phase === 'resolved';
        let tone: 'idle' | 'correct' | 'wrong' | 'dim' = 'idle';
        if (isResolved) {
          if (node.key === state.correctKey) tone = 'correct';
          else if (node.key === state.selectedKey) tone = 'wrong';
          else tone = 'dim';
        }
        const hovered = !isResolved && hoveredKeyRef.current === node.key;
        drawWholeFruit(x, y, r, node, spinAngle, hovered, tone);
      });

      // 2b. Spiked Bomb Hazards (Lv 6+: 1 bomb, Lv 9+: twin bombs)
      if (state.level >= 6 && state.phase === 'answering') {
        const bombs = getBombPositions(width, height, nowSec, state.level);
        for (const bomb of bombs) {
          ctx.save();
          ctx.translate(bomb.x, bomb.y);
          ctx.rotate(nowSec * (1.1 + Math.max(0, state.level - 6) * 0.12));
          // Spikes
          ctx.fillStyle = '#d9534f';
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a - 0.2) * bomb.r * 0.85, Math.sin(a - 0.2) * bomb.r * 0.85);
            ctx.lineTo(Math.cos(a) * (bomb.r + 7), Math.sin(a) * (bomb.r + 7));
            ctx.lineTo(Math.cos(a + 0.2) * bomb.r * 0.85, Math.sin(a + 0.2) * bomb.r * 0.85);
            ctx.closePath();
            ctx.fill();
          }
          // Iron casing
          const bgGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, bomb.r);
          bgGrad.addColorStop(0, '#5a6373');
          bgGrad.addColorStop(1, '#14171f');
          ctx.fillStyle = bgGrad;
          ctx.beginPath();
          ctx.arc(0, 0, bomb.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff6b66';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.rotate(-nowSec * (1.1 + Math.max(0, state.level - 6) * 0.12));
          ctx.fillStyle = '#ff9d99';
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✕', 0, 1);
          ctx.restore();
        }
      }

      // 3. Flying Split Halves
      halvesRef.current = halvesRef.current.filter((half) => {
        half.vy += 430 * dt;
        half.x += half.vx * dt;
        half.y += half.vy * dt;
        half.spin += half.spinVel * dt;
        half.alpha = Math.max(0, half.alpha - dt * 0.55);
        if (half.y > height + half.r * 2 || half.alpha <= 0.02) return false;

        ctx.save();
        ctx.globalAlpha = half.alpha;
        ctx.translate(half.x, half.y);
        ctx.rotate(half.cutAngle + half.spin);
        ctx.beginPath();
        if (half.side === -1) {
          ctx.arc(0, 0, half.r, Math.PI, Math.PI * 2);
        } else {
          ctx.arc(0, 0, half.r, 0, Math.PI);
        }
        ctx.closePath();
        ctx.clip();
        drawFruitInterior(half.r, half.species, 0);
        ctx.restore();
        return true;
      });

      // 4. Juice Splatter & Sparks
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life += dt;
        if (pt.life >= pt.maxLife) return false;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 320 * dt;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = pt.kind === 'bruise' ? alpha * 0.72 : alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // 5. Katana Slash Trail & Flashes
      bladeTrailRef.current = bladeTrailRef.current.filter((pt) => {
        pt.life -= dt;
        return pt.life > 0;
      });

      if (bladeTrailRef.current.length >= 2) {
        const trailRgb =
          state.level >= 9
            ? '255, 215, 92' // Astral Gold
            : state.level >= 6
              ? '120, 214, 255' // Frost Blue
              : state.level >= 3
                ? '255, 132, 72' // Flame Orange
                : '255, 240, 175'; // Classic Steel
        for (let i = 1; i < bladeTrailRef.current.length; i++) {
          const p0 = bladeTrailRef.current[i - 1];
          const p1 = bladeTrailRef.current[i];
          const t = Math.min(1, p1.life / 0.22);
          ctx.save();
          ctx.strokeStyle = `rgba(${trailRgb}, ${(t * 0.92).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, t * 8.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      flashesRef.current = flashesRef.current.filter((fl) => {
        fl.life += dt;
        const t = fl.life / fl.maxLife;
        if (t >= 1) return false;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = fl.color;
        ctx.lineWidth = (1 - t) * 7 + 1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fl.x1, fl.y1);
        ctx.lineTo(fl.x2, fl.y2);
        ctx.stroke();
        ctx.restore();
        return true;
      });

      // 6. Tactile Knife Cursor / Idle Ready Blade
      const ptr = pointerRef.current;
      const idleKnifeX = width * 0.5 + Math.sin(nowSec * 1.4) * 10;
      const idleKnifeY = height - 86 + Math.cos(nowSec * 2) * 3;
      const knifeX = ptr.down || ptr.activeHover ? ptr.x : idleKnifeX;
      const knifeY = ptr.down || ptr.activeHover ? ptr.y : idleKnifeY;
      const knifeAngle = ptr.down || ptr.activeHover ? ptr.angle : -0.65 + Math.sin(nowSec * 1.4) * 0.08;
      drawKnife(knifeX, knifeY, knifeAngle, ptr.down);

      // 7. Turn Outcome Floating Banner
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
          const by = 60;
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

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const findHitFruit = (px: number, py: number, prevX?: number, prevY?: number): AnswerKey | null => {
    const { width, height } = sizeRef.current;
    const nowSec = performance.now() * 0.001;
    const positions = getAllFruitPositions(fruitsRef.current, width, height, nowSec, propsRef.current.level);
    for (const pos of positions) {
      const hitRadius = pos.r * 1.12;
      const hit =
        prevX !== undefined && prevY !== undefined
          ? segmentIntersectsCircle(prevX, prevY, px, py, pos.x, pos.y, hitRadius)
          : Math.hypot(px - pos.x, py - pos.y) <= hitRadius;
      if (hit) return pos.node.key;
    }
    return null;
  };

  const checkBombHit = (px: number, py: number, prevX?: number, prevY?: number): boolean => {
    if (propsRef.current.level < 6 || propsRef.current.phase !== 'answering') return false;
    const now = performance.now();
    if (now < bombCooldownRef.current) return false;
    const { width, height } = sizeRef.current;
    const bombs = getBombPositions(width, height, now * 0.001, propsRef.current.level);
    const hitBomb = bombs.find((bomb) =>
      prevX !== undefined && prevY !== undefined
        ? segmentIntersectsCircle(prevX, prevY, px, py, bomb.x, bomb.y, bomb.r)
        : Math.hypot(px - bomb.x, py - bomb.y) <= bomb.r
    );
    if (!hitBomb) return false;

    bombCooldownRef.current = now + 1100;
    soundEngine.playForgeCrack();
    shakeRef.current = 12;

    // Fiery bomb detonation particles + blast flash
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 85 + Math.random() * 215;
      particlesRef.current.push({
        x: hitBomb.x,
        y: hitBomb.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 50,
        size: 3 + Math.random() * 5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        color: i % 3 === 0 ? '#ffe58f' : i % 2 === 0 ? '#ff594f' : '#2d333d',
        kind: 'spark',
      });
    }

    feedbackRef.current = {
      text: 'SPIKED BOMB!',
      subtext: 'Dodged hazard poorly (−1 blade)',
      tone: 'bad',
      life: 0,
      maxLife: 1.2,
    };
    propsRef.current.onHitHazard?.();
    return true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (propsRef.current.phase !== 'answering') return;
    const { x, y } = getLocalCoords(e);
    pointerRef.current = {
      down: true,
      pointerId: e.pointerId,
      x,
      y,
      prevX: x,
      prevY: y,
      startX: x,
      startY: y,
      angle: pointerRef.current.angle,
      activeHover: true,
    };
    bladeTrailRef.current.push({ x, y, life: 0.24 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const ptr = pointerRef.current;
    const dx = x - ptr.x;
    const dy = y - ptr.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1.5) {
      ptr.angle = Math.atan2(dy, dx);
    }

    ptr.prevX = ptr.x;
    ptr.prevY = ptr.y;
    ptr.x = x;
    ptr.y = y;
    ptr.activeHover = true;

    if (ptr.down && ptr.pointerId === e.pointerId) {
      bladeTrailRef.current.push({ x, y, life: 0.24 });
      const totalMove = Math.hypot(x - ptr.startX, y - ptr.startY);
      if (propsRef.current.phase === 'answering' && totalMove > 8) {
        if (checkBombHit(x, y, ptr.prevX, ptr.prevY)) {
          ptr.down = false;
          ptr.pointerId = null;
          return;
        }
        const hit = findHitFruit(x, y, ptr.prevX, ptr.prevY);
        if (hit) {
          cutAngleRef.current = dist > 1 ? Math.atan2(dy, dx) : -0.62;
          ptr.down = false;
          ptr.pointerId = null;
          propsRef.current.onSliceFruit(hit);
          return;
        }
      }
    }

    hoveredKeyRef.current = propsRef.current.phase === 'answering' ? findHitFruit(x, y) : null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ptr = pointerRef.current;
    if (!ptr.down || ptr.pointerId !== e.pointerId) return;
    const { x, y } = getLocalCoords(e);
    const totalMove = Math.hypot(x - ptr.startX, y - ptr.startY);
    ptr.down = false;
    ptr.pointerId = null;

    if (propsRef.current.phase === 'answering' && totalMove <= 14) {
      if (checkBombHit(x, y)) return;
      const hit = findHitFruit(x, y);
      if (hit) {
        cutAngleRef.current = -0.62;
        propsRef.current.onSliceFruit(hit);
      }
    }
  };

  const handlePointerLeave = () => {
    pointerRef.current.activeHover = false;
    hoveredKeyRef.current = null;
  };

  return (
    <section
      aria-label="Fruit Cutter Dojo"
      className="relative flex flex-col w-full h-full overflow-hidden bg-[#0e1116] text-[#f3efe6] select-none"
    >
      {/* Interactive Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full">
        <img
          src={GAME_ART.sliceFruitDojo}
          alt="Cedarwood dojo training hall"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#0b0e14]/72 via-[#0e1117]/46 to-[#0a0c10]/84"
        />
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerLeave}
          onPointerLeave={handlePointerLeave}
          className="relative z-10 block w-full h-full touch-none cursor-crosshair"
        />

        {/* Top HUD Overlay */}
        <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-2.5 sm:px-4 pt-2 sm:pt-2.5 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-[#121722]/86 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5">
            <span className="font-display text-[11px] font-bold text-[#f0b949] whitespace-nowrap">
              Lv {level}
            </span>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-xs font-mono-num text-[#f0b949] font-semibold">
              <Sword className="w-3.5 h-3.5" />
              <span>
                {slicedCount}/{sliceGoal}
              </span>
            </div>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1" title={`Blades ${bladesLeft}/${maxBlades}`}>
              {Array.from({ length: maxBlades }).map((_, i) => (
                <ShieldAlert
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < bladesLeft ? 'text-[#5ee0a4]' : 'text-white/18'
                  }`}
                />
              ))}
            </div>
            <span className="hidden sm:inline text-[11px] font-mono-num text-[#f3efe6]/65">
              Turn {turnNumber}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            {speedTimerEnabled && turnSecondsLeft !== null && phase === 'answering' && (
              <div className="flex items-center gap-1 rounded-lg bg-[#121722]/86 border border-white/12 px-2 py-1 text-[11px] font-mono-num text-[#f0b949]">
                <Timer className="w-3 h-3" />
                <span>{turnSecondsLeft}s</span>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 rounded-lg bg-[#121722]/86 border border-white/12 px-2.5 py-1 text-xs font-mono-num">
              <span className="text-[#5ee0a4]">×{streak}</span>
              <span className="text-white/20">|</span>
              <span className="text-[#f0b949] font-semibold">{score}</span>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#121722]/86 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause Fruit Cutter"
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#121722]/86 border border-white/12 text-[#f3efe6] hover:bg-[#1e2634] transition-colors"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Bottom Quiet Instruction Bar */}
        <footer className="pointer-events-none absolute bottom-1.5 sm:bottom-2.5 left-3 right-3 z-20 flex justify-center">
          <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-[#111620]/88 border border-white/12 px-3 sm:px-3.5 py-1 sm:py-1.5 text-[10.5px] sm:text-xs text-[#e8e1d2]/85 max-w-full">
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f0b949] shrink-0" />
            <span className="truncate">
              {phase === 'answering'
                ? 'Swipe knife or tap fruit A–D to slice'
                : selectedKey === correctKey
                  ? `Clean cut on fruit ${selectedKey} — next harvest`
                  : `Wrong cut on fruit ${selectedKey} — review note`}
            </span>
          </div>
        </footer>
      </div>
    </section>
  );
}
