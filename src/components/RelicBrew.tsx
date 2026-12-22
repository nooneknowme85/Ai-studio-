import { useEffect, useRef } from 'react';
import { FlaskConical, Pause, ShieldAlert, Sparkles, Timer, Volume2, VolumeX } from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicBrewProps {
  level?: number;
  turnNumber: number;
  brewGoal: number;
  brewedCount: number;
  stabilityLeft: number;
  maxStability: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  pourTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onPourVial: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface VialNode {
  key: AnswerKey;
  slotIndex: number;
  offsetXRatio: number;
  offsetYRatio: number;
  scale: number;
  bobPhase: number;
  shape: 'round' | 'flask' | 'diamond' | 'tall';
}

interface BrewParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'bubble' | 'spark' | 'smoke';
}

interface BrewRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

const VIAL_PALETTE: Record<
  AnswerKey,
  { liquidTop: string; liquidBottom: string; glow: string; badge: string }
> = {
  A: {
    liquidTop: '#ff8a7a',
    liquidBottom: '#b82d2d',
    glow: 'rgba(242, 108, 94, 0.48)',
    badge: '#ef6b5e',
  },
  B: {
    liquidTop: '#7cc4ff',
    liquidBottom: '#205ca8',
    glow: 'rgba(90, 169, 245, 0.48)',
    badge: '#5baaf5',
  },
  C: {
    liquidTop: '#7ef2be',
    liquidBottom: '#1c7c54',
    glow: 'rgba(72, 201, 143, 0.48)',
    badge: '#47c98f',
  },
  D: {
    liquidTop: '#ffe38e',
    liquidBottom: '#b67414',
    glow: 'rgba(240, 185, 73, 0.52)',
    badge: '#f0b949',
  },
};

function buildVialLayout(seed: number): VialNode[] {
  const order: AnswerKey[] = [...KEYS];
  const shapes: VialNode['shape'][] = ['round', 'flask', 'diamond', 'tall'];
  let s = seed * 2654435761 + 1597334677;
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
    offsetXRatio: (rand() - 0.5) * 0.04,
    offsetYRatio: (rand() - 0.5) * 0.08,
    scale: 0.94 + rand() * 0.14,
    bobPhase: rand() * Math.PI * 2,
    shape: shapes[(idx + seed) % shapes.length],
  }));
}

function getStageLayout(
  width: number,
  height: number,
  vials: VialNode[],
  timeMs = 0,
  level = 1
) {
  const isShort = height < 280;
  const cauldronX = width * 0.5;
  const cauldronY = isShort
    ? Math.min(height - 46, Math.max(height * 0.77, 134))
    : Math.min(height - 78, Math.max(height * 0.72, 188));
  const cauldronRx = Math.max(38, Math.min(82, width * 0.135, height * (isShort ? 0.175 : 0.2)));
  const cauldronRy = cauldronRx * 0.34;
  const dropRadius = Math.max(52, cauldronRx * 1.42);

  const marginX = Math.max(width < 440 ? 34 : 48, width * 0.125);
  const spanW = Math.max(120, width - marginX * 2);
  const baseRadius = Math.max(isShort ? 16 : 20, Math.min(31, width / 16, height / (isShort ? 10 : 11)));
  const topAnchorY = Math.max(isShort ? 68 : 92, height * (isShort ? 0.29 : 0.28));

  const swayAmp = level >= 3 ? Math.min(isShort ? 16 : 28, 7 + level * 1.05) : 0;
  const swaySpeed = 0.0015 + Math.min(0.0032, Math.max(0, level - 3) * 0.00022);

  const vialPositions = vials.map((node) => {
    const arcLift = node.slotIndex === 1 || node.slotIndex === 2 ? (isShort ? -6 : -10) : (isShort ? 5 : 8);
    const swayX = swayAmp > 0 ? Math.sin(timeMs * swaySpeed + node.bobPhase) * swayAmp : 0;
    const bobY = Math.sin(timeMs * 0.0022 + node.bobPhase) * (isShort ? 2.2 : 3.5);
    const rawX = marginX + (node.slotIndex / 3) * spanW + node.offsetXRatio * width + swayX;
    const x = Math.max(baseRadius + 12, Math.min(width - baseRadius - 12, rawX));
    const y = Math.min(
      cauldronY - cauldronRx * 0.96,
      Math.max(isShort ? 64 : 82, topAnchorY + arcLift + node.offsetYRatio * height + bobY)
    );
    return {
      ...node,
      x,
      y,
      r: baseRadius * node.scale,
    };
  });

  return { cauldronX, cauldronY, cauldronRx, cauldronRy, dropRadius, vialPositions };
}

export function RelicBrew({
  level = 1,
  turnNumber,
  brewGoal,
  brewedCount,
  stabilityLeft,
  maxStability,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  pourTrigger,
  muted,
  onToggleMute,
  onPause,
  onPourVial,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicBrewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 640, height: 380 });

  const vialsRef = useRef<VialNode[]>(buildVialLayout(1));
  const hoveredKeyRef = useRef<AnswerKey | null>(null);

  const dragRef = useRef<{
    active: boolean;
    key: AnswerKey | null;
    pointerId: number | null;
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  }>({
    active: false,
    key: null,
    pointerId: null,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    moved: false,
  });

  const springBackRef = useRef<{
    active: boolean;
    key: AnswerKey | null;
    shape: VialNode['shape'];
    radius: number;
    fromX: number;
    fromY: number;
    progress: number;
  }>({
    active: false,
    key: null,
    shape: 'round',
    radius: 26,
    fromX: 0,
    fromY: 0,
    progress: 0,
  });

  const pourAnimRef = useRef<{
    active: boolean;
    key: AnswerKey | null;
    shape: VialNode['shape'];
    radius: number;
    startX: number;
    startY: number;
    progress: number;
    splashed: boolean;
  }>({
    active: false,
    key: null,
    shape: 'flask',
    radius: 26,
    startX: 0,
    startY: 0,
    progress: 0,
    splashed: false,
  });

  const particlesRef = useRef<BrewParticle[]>([]);
  const ripplesRef = useRef<BrewRipple[]>([]);
  const shakeRef = useRef(0);
  const cauldronGlowRef = useRef(0);
  const cauldronTintRef = useRef<'neutral' | 'gold' | 'toxic'>('neutral');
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
    brewGoal,
    brewedCount,
    stabilityLeft,
    phase,
    correctKey,
    selectedKey,
    onPourVial,
  });
  propsRef.current = {
    level,
    turnNumber,
    brewGoal,
    brewedCount,
    stabilityLeft,
    phase,
    correctKey,
    selectedKey,
    onPourVial,
  };

  // Scramble vials on each new question turn
  useEffect(() => {
    vialsRef.current = buildVialLayout(turnNumber);
    hoveredKeyRef.current = null;
    dragRef.current.active = false;
    dragRef.current.key = null;
    dragRef.current.moved = false;
    springBackRef.current.active = false;
    pourAnimRef.current.active = false;
    cauldronTintRef.current = 'neutral';
  }, [turnNumber]);

  // Animate pouring sequence whenever an answer resolves (canvas or keyboard)
  useEffect(() => {
    if (!pourTrigger || pourTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = pourTrigger.id;

    const { width, height } = sizeRef.current;
    const layout = getStageLayout(
      width,
      height,
      vialsRef.current,
      performance.now(),
      propsRef.current.level
    );
    const matched = layout.vialPositions.find((v) => v.key === pourTrigger.key);
    const startX =
      dragRef.current.key === pourTrigger.key && dragRef.current.moved
        ? dragRef.current.x
        : matched
          ? matched.x
          : width * 0.5;
    const startY =
      dragRef.current.key === pourTrigger.key && dragRef.current.moved
        ? dragRef.current.y
        : matched
          ? matched.y
          : height * 0.25;

    dragRef.current.active = false;
    dragRef.current.key = null;
    dragRef.current.moved = false;
    springBackRef.current.active = false;

    pourAnimRef.current = {
      active: true,
      key: pourTrigger.key,
      shape: matched?.shape ?? 'flask',
      radius: matched?.r ?? 26,
      startX,
      startY,
      progress: 0,
      splashed: false,
    };
  }, [pourTrigger]);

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

    const drawVial = (
      cx: number,
      cy: number,
      r: number,
      key: AnswerKey,
      shape: VialNode['shape'],
      tiltRad: number,
      hovered: boolean,
      stateTone: 'idle' | 'correct' | 'wrong' | 'dim',
      fillFrac = 1
    ) => {
      const pal = VIAL_PALETTE[key];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltRad);
      if (stateTone === 'dim') ctx.globalAlpha = 0.36;

      // Ambient glow behind flask
      const aura = ctx.createRadialGradient(0, 4, r * 0.2, 0, 4, r * 1.45);
      aura.addColorStop(
        0,
        stateTone === 'correct'
          ? 'rgba(94, 224, 164, 0.55)'
          : stateTone === 'wrong'
            ? 'rgba(224, 88, 79, 0.55)'
            : hovered
              ? 'rgba(240, 185, 73, 0.55)'
              : pal.glow
      );
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 4, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Cork & neck
      const neckW = r * 0.42;
      const neckTop = -r * 1.05;
      ctx.fillStyle = '#c48a3a';
      ctx.beginPath();
      ctx.roundRect(-neckW * 0.42, neckTop - r * 0.18, neckW * 0.84, r * 0.26, 3);
      ctx.fill();

      // Brass collar
      ctx.fillStyle = '#ffe194';
      ctx.beginPath();
      ctx.roundRect(-neckW * 0.58, neckTop + r * 0.04, neckW * 1.16, r * 0.18, 3);
      ctx.fill();

      // Flask silhouette path
      ctx.beginPath();
      if (shape === 'round') {
        ctx.moveTo(-neckW * 0.45, neckTop + r * 0.18);
        ctx.lineTo(-neckW * 0.45, -r * 0.32);
        ctx.bezierCurveTo(-r * 1.05, -r * 0.1, -r * 1.05, r * 0.96, 0, r * 0.96);
        ctx.bezierCurveTo(r * 1.05, r * 0.96, r * 1.05, -r * 0.1, neckW * 0.45, -r * 0.32);
        ctx.lineTo(neckW * 0.45, neckTop + r * 0.18);
      } else if (shape === 'diamond') {
        ctx.moveTo(-neckW * 0.45, neckTop + r * 0.18);
        ctx.lineTo(-neckW * 0.45, -r * 0.34);
        ctx.lineTo(-r * 0.95, r * 0.24);
        ctx.lineTo(0, r * 0.98);
        ctx.lineTo(r * 0.95, r * 0.24);
        ctx.lineTo(neckW * 0.45, -r * 0.34);
        ctx.lineTo(neckW * 0.45, neckTop + r * 0.18);
      } else if (shape === 'tall') {
        ctx.moveTo(-neckW * 0.45, neckTop + r * 0.18);
        ctx.lineTo(-neckW * 0.45, -r * 0.28);
        ctx.lineTo(-r * 0.68, r * 0.85);
        ctx.quadraticCurveTo(0, r * 1.04, r * 0.68, r * 0.85);
        ctx.lineTo(neckW * 0.45, -r * 0.28);
        ctx.lineTo(neckW * 0.45, neckTop + r * 0.18);
      } else {
        // Erlenmeyer flask
        ctx.moveTo(-neckW * 0.45, neckTop + r * 0.18);
        ctx.lineTo(-neckW * 0.45, -r * 0.25);
        ctx.lineTo(-r * 0.92, r * 0.72);
        ctx.quadraticCurveTo(0, r * 1.02, r * 0.92, r * 0.72);
        ctx.lineTo(neckW * 0.45, -r * 0.25);
        ctx.lineTo(neckW * 0.45, neckTop + r * 0.18);
      }
      ctx.closePath();

      // Dark tinted glass fill
      ctx.fillStyle = 'rgba(17, 24, 32, 0.82)';
      ctx.fill();

      // Clipped glowing liquid inside (supports live fillFrac drain)
      const clampedFill = Math.max(0.02, Math.min(1, fillFrac));
      ctx.save();
      ctx.clip();
      const liqGrad = ctx.createLinearGradient(0, -r * 0.1, 0, r);
      liqGrad.addColorStop(0, pal.liquidTop);
      liqGrad.addColorStop(1, pal.liquidBottom);
      ctx.fillStyle = liqGrad;
      const baseSurfaceY = r * 0.08 + (1 - clampedFill) * r * 0.88;
      const waveY = baseSurfaceY + Math.sin(performance.now() * 0.004 + cx) * 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 1.2, waveY);
      ctx.quadraticCurveTo(0, waveY - 4, r * 1.2, waveY);
      ctx.lineTo(r * 1.2, r * 1.2);
      ctx.lineTo(-r * 1.2, r * 1.2);
      ctx.closePath();
      ctx.fill();

      // Specular liquid sheen
      if (clampedFill > 0.25) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.25, r * (0.42 + (1 - clampedFill) * 0.3), r * 0.14, r * 0.34 * clampedFill, -0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Crisp glass outline
      ctx.strokeStyle =
        stateTone === 'correct'
          ? '#6bf0b4'
          : stateTone === 'wrong'
            ? '#f06b65'
            : hovered
              ? '#ffe49e'
              : 'rgba(235, 242, 245, 0.78)';
      ctx.lineWidth = hovered || stateTone !== 'idle' ? 2.6 : 1.9;
      ctx.stroke();

      // Bold Letter Medallion centered on vial
      const badgeR = Math.max(11, r * 0.42);
      ctx.fillStyle =
        stateTone === 'correct'
          ? '#2e8b63'
          : stateTone === 'wrong'
            ? '#c8413d'
            : '#131922';
      ctx.beginPath();
      ctx.arc(0, r * 0.34, badgeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hovered ? '#ffe59e' : pal.badge;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#fff9eb';
      ctx.font = `700 ${Math.round(badgeR * 1.15)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, 0, r * 0.35);

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const { width, height } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const state = propsRef.current;
      const layout = getStageLayout(width, height, vialsRef.current, now, state.level);

      // Update spring-back animation if user dropped vial outside cauldron
      const sb = springBackRef.current;
      if (sb.active) {
        sb.progress = Math.min(1, sb.progress + dt * 4.8);
        if (sb.progress >= 1) {
          sb.active = false;
          sb.key = null;
        }
      }

      // Update pour animation
      const pour = pourAnimRef.current;
      if (pour.active && pour.key) {
        pour.progress = Math.min(1, pour.progress + dt * 2.25);

        if (pour.progress >= 0.62 && !pour.splashed) {
          pour.splashed = true;
          const isCorrect = pour.key === state.correctKey;
          const pal = VIAL_PALETTE[pour.key];

          if (isCorrect) {
            cauldronTintRef.current = 'gold';
            cauldronGlowRef.current = 1;
            if (state.brewedCount >= state.brewGoal) {
              soundEngine.playElixirDistilled();
            } else {
              soundEngine.playPotionPour();
            }
            ripplesRef.current.push({
              x: layout.cauldronX,
              y: layout.cauldronY - layout.cauldronRy * 0.6,
              radius: 10,
              maxRadius: layout.cauldronRx * 1.65,
              life: 0,
              maxLife: 0.65,
              color: '#ffe588',
            });
            for (let i = 0; i < 28; i++) {
              const angle = -Math.PI + Math.random() * Math.PI;
              const speed = 70 + Math.random() * 190;
              particlesRef.current.push({
                x: layout.cauldronX + (Math.random() - 0.5) * layout.cauldronRx * 0.7,
                y: layout.cauldronY - layout.cauldronRy * 0.6,
                vx: Math.cos(angle) * speed * 0.7,
                vy: -Math.abs(Math.sin(angle) * speed) - 40,
                size: 2.2 + Math.random() * 3.8,
                life: 0,
                maxLife: 0.55 + Math.random() * 0.45,
                color: i % 2 === 0 ? '#ffe48f' : pal.liquidTop,
                kind: i % 3 === 0 ? 'bubble' : 'spark',
              });
            }
            feedbackRef.current = {
              text: 'ELIXIR DISTILLED!',
              subtext: `Vial ${pour.key} harmonized cleanly`,
              tone: 'good',
              life: 0,
              maxLife: 1.45,
            };
          } else {
            cauldronTintRef.current = 'toxic';
            cauldronGlowRef.current = 1;
            shakeRef.current = 10;
            soundEngine.playPotionBoilover();
            ripplesRef.current.push({
              x: layout.cauldronX,
              y: layout.cauldronY - layout.cauldronRy * 0.6,
              radius: 10,
              maxRadius: layout.cauldronRx * 1.6,
              life: 0,
              maxLife: 0.58,
              color: '#e65b55',
            });
            for (let i = 0; i < 24; i++) {
              particlesRef.current.push({
                x: layout.cauldronX + (Math.random() - 0.5) * layout.cauldronRx,
                y: layout.cauldronY - layout.cauldronRy * 0.5,
                vx: (Math.random() - 0.5) * 160,
                vy: -60 - Math.random() * 140,
                size: 6 + Math.random() * 10,
                life: 0,
                maxLife: 0.65 + Math.random() * 0.4,
                color: i % 2 === 0 ? '#df5550' : '#a84dc9',
                kind: 'smoke',
              });
            }
            feedbackRef.current = {
              text: 'TOXIC BOILOVER!',
              subtext: `Vial ${pour.key} curdled the brew (−1 stability)`,
              tone: 'bad',
              life: 0,
              maxLife: 1.45,
            };
          }
        }

        if (pour.progress >= 1) {
          pour.active = false;
        }
      }

      // Ambient simmering bubbles above cauldron
      if (Math.random() < dt * 7.5) {
        particlesRef.current.push({
          x: layout.cauldronX + (Math.random() - 0.5) * layout.cauldronRx * 1.15,
          y: layout.cauldronY - layout.cauldronRy * 0.65,
          vx: (Math.random() - 0.5) * 14,
          vy: -24 - Math.random() * 34,
          size: 2 + Math.random() * 3.5,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.8,
          color:
            cauldronTintRef.current === 'toxic'
              ? '#eb7382'
              : cauldronTintRef.current === 'gold'
                ? '#ffe794'
                : '#67e8b2',
          kind: 'bubble',
        });
      }

      if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt * 28);
      if (cauldronGlowRef.current > 0) {
        cauldronGlowRef.current = Math.max(0, cauldronGlowRef.current - dt * 1.4);
      }

      ctx.save();
      if (shakeRef.current > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current,
          (Math.random() - 0.5) * shakeRef.current
        );
      }

      // 1. Hearth Glow & Stone Pedestal under Cauldron (Backdrop handled by DOM img)
      const glowHue =
        cauldronTintRef.current === 'toxic'
          ? 'rgba(214, 72, 92,'
          : cauldronTintRef.current === 'gold'
            ? 'rgba(245, 196, 82,'
            : 'rgba(66, 204, 145,';
      const hearthGlow = ctx.createRadialGradient(
        layout.cauldronX,
        layout.cauldronY + 8,
        12,
        layout.cauldronX,
        layout.cauldronY + 8,
        layout.cauldronRx * 1.9
      );
      hearthGlow.addColorStop(0, `${glowHue} ${0.26 + cauldronGlowRef.current * 0.28})`);
      hearthGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hearthGlow;
      ctx.beginPath();
      ctx.arc(layout.cauldronX, layout.cauldronY + 8, layout.cauldronRx * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Drag drop-target halo when user drags a vial
      const drag = dragRef.current;
      const distToDrop = drag.active
        ? Math.hypot(drag.x - layout.cauldronX, drag.y - (layout.cauldronY - layout.cauldronRy * 0.7))
        : Infinity;
      const isOverDrop = drag.active && distToDrop <= layout.dropRadius;

      if (drag.active) {
        ctx.save();
        ctx.strokeStyle = isOverDrop ? '#ffe588' : 'rgba(240, 185, 73, 0.45)';
        ctx.lineWidth = isOverDrop ? 3 : 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(
          layout.cauldronX,
          layout.cauldronY - layout.cauldronRy * 0.7,
          layout.dropRadius,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // 3. Cauldron Body (copper/iron basin + glowing brew mouth)
      const cx = layout.cauldronX;
      const cy = layout.cauldronY;
      const rx = layout.cauldronRx;
      const ry = layout.cauldronRy;

      // Iron legs & hearth coals
      ctx.strokeStyle = '#383d47';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.56, cy + ry * 1.45);
      ctx.lineTo(cx - rx * 0.74, cy + ry * 2.15);
      ctx.moveTo(cx + rx * 0.56, cy + ry * 1.45);
      ctx.lineTo(cx + rx * 0.74, cy + ry * 2.15);
      ctx.stroke();

      // Cauldron belly
      const potGrad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry * 2);
      potGrad.addColorStop(0, '#3e4756');
      potGrad.addColorStop(0.55, '#1d232d');
      potGrad.addColorStop(1, '#11151c');
      ctx.fillStyle = potGrad;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.94, cy - ry * 0.4);
      ctx.bezierCurveTo(
        cx - rx * 1.15,
        cy + ry * 1.9,
        cx + rx * 1.15,
        cy + ry * 1.9,
        cx + rx * 0.94,
        cy - ry * 0.4
      );
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isOverDrop ? '#ffe59e' : '#b88332';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Brass rim & luminous brew surface
      ctx.fillStyle = '#181e27';
      ctx.beginPath();
      ctx.ellipse(cx, cy - ry * 0.45, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isOverDrop ? '#ffe694' : '#d99b26';
      ctx.lineWidth = isOverDrop ? 3.5 : 2.6;
      ctx.stroke();

      const liquidGrad = ctx.createRadialGradient(
        cx - rx * 0.2,
        cy - ry * 0.5,
        4,
        cx,
        cy - ry * 0.45,
        rx * 0.9
      );
      if (cauldronTintRef.current === 'toxic') {
        liquidGrad.addColorStop(0, '#ff8e9e');
        liquidGrad.addColorStop(1, '#8c223c');
      } else if (cauldronTintRef.current === 'gold') {
        liquidGrad.addColorStop(0, '#fff5b8');
        liquidGrad.addColorStop(1, '#c48318');
      } else {
        liquidGrad.addColorStop(0, '#9dffcf');
        liquidGrad.addColorStop(1, '#1e7854');
      }
      ctx.fillStyle = liquidGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy - ry * 0.42, rx * 0.84, ry * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Simmering cauldron liquid caustic sheen rings
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.4;
      const shimmerRx = rx * (0.44 + Math.sin(now * 0.0036) * 0.14);
      ctx.beginPath();
      ctx.ellipse(cx, cy - ry * 0.44, shimmerRx, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 4. Liquid Pouring Stream during pour animation (preserves exact vial shape & drains liquid)
      if (pour.active && pour.key) {
        const pal = VIAL_PALETTE[pour.key];
        const hoverX = cx + rx * 0.72;
        const hoverY = cy - ry * 2.45;
        const tMove = Math.min(1, pour.progress / 0.36);
        const eased = 1 - Math.pow(1 - tMove, 3);
        const curX = pour.startX + (hoverX - pour.startX) * eased;
        const curY = pour.startY + (hoverY - pour.startY) * eased;
        const tilt = -0.86 * eased;
        const fillFrac =
          pour.progress < 0.26
            ? 1
            : pour.progress > 0.78
              ? 0.05
              : 1 - ((pour.progress - 0.26) / 0.52) * 0.95;

        if (pour.progress > 0.26 && pour.progress < 0.78) {
          ctx.save();
          ctx.lineCap = 'round';
          // Outer soft liquid glow stream (replaces shadowBlur)
          ctx.strokeStyle = pal.liquidTop;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 11.5;
          ctx.beginPath();
          ctx.moveTo(curX - 18, curY + 8);
          ctx.quadraticCurveTo(cx + 8, curY + 26, cx, cy - ry * 0.45);
          ctx.stroke();

          // Bright core stream
          ctx.globalAlpha = 0.96;
          ctx.strokeStyle = pal.liquidTop;
          ctx.lineWidth = 5.5;
          ctx.stroke();

          ctx.strokeStyle = '#fff9e6';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        drawVial(curX, curY, pour.radius, pour.key, pour.shape, tilt, true, 'idle', fillFrac);
      }

      // 5. Shelf Vials (skip actively dragged, springing, or pouring key)
      layout.vialPositions.forEach((vial) => {
        if (
          (drag.active && drag.key === vial.key) ||
          (sb.active && sb.key === vial.key) ||
          (pour.active && pour.key === vial.key)
        ) {
          return;
        }
        const isResolved = state.phase === 'resolved';
        let tone: 'idle' | 'correct' | 'wrong' | 'dim' = 'idle';
        if (isResolved) {
          if (vial.key === state.correctKey) tone = 'correct';
          else if (vial.key === state.selectedKey) tone = 'wrong';
          else tone = 'dim';
        }
        const hovered = !isResolved && hoveredKeyRef.current === vial.key;
        drawVial(
          vial.x,
          vial.y,
          vial.r,
          vial.key,
          vial.shape,
          hovered ? -0.08 : 0,
          hovered,
          tone
        );
      });

      // Spring-back vial animating smoothly back to shelf after missed drop
      if (sb.active && sb.key) {
        const matched = layout.vialPositions.find((v) => v.key === sb.key);
        const targetX = matched?.x ?? sb.fromX;
        const targetY = matched?.y ?? sb.fromY;
        const ease = 1 - Math.pow(1 - sb.progress, 3);
        const curX = sb.fromX + (targetX - sb.fromX) * ease;
        const curY = sb.fromY + (targetY - sb.fromY) * ease - Math.sin(sb.progress * Math.PI) * 14;
        drawVial(
          curX,
          curY,
          matched?.r ?? sb.radius,
          sb.key,
          matched?.shape ?? sb.shape,
          -0.12 * (1 - ease),
          false,
          'idle'
        );
      }

      // Actively dragged vial rendered on top
      if (drag.active && drag.key) {
        const matched = layout.vialPositions.find((v) => v.key === drag.key);
        const tilt = isOverDrop ? -0.72 : -0.14;
        drawVial(
          drag.x,
          drag.y,
          (matched?.r ?? 26) * 1.08,
          drag.key,
          matched?.shape ?? 'round',
          tilt,
          true,
          'idle'
        );
      }

      // 6. Ripples & Particles
      ripplesRef.current = ripplesRef.current.filter((rp) => {
        rp.life += dt;
        const t = rp.life / rp.maxLife;
        if (t >= 1) return false;
        const rNow = rp.radius + (rp.maxRadius - rp.radius) * t;
        ctx.save();
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = 2.6 * (1 - t);
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rNow, rNow * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return true;
      });

      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life += dt;
        if (pt.life >= pt.maxLife) return false;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'spark') pt.vy += 260 * dt;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = pt.kind === 'smoke' ? alpha * 0.55 : alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // 7. Floating Turn Feedback Banner
      const fb = feedbackRef.current;
      if (fb) {
        fb.life += dt;
        if (fb.life >= fb.maxLife) {
          feedbackRef.current = null;
        } else {
          const alpha = fb.life < 0.15 ? fb.life / 0.15 : Math.max(0, 1 - (fb.life - 0.85) / 0.6);
          ctx.save();
          ctx.globalAlpha = alpha;
          const bw = Math.min(310, width - 32);
          const bx = (width - bw) / 2;
          const by = 64;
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

  const findHitVial = (px: number, py: number): AnswerKey | null => {
    const { width, height } = sizeRef.current;
    const layout = getStageLayout(
      width,
      height,
      vialsRef.current,
      performance.now(),
      propsRef.current.level
    );
    for (const v of layout.vialPositions) {
      if (Math.hypot(px - v.x, py - v.y) <= v.r * 1.45) {
        return v.key;
      }
    }
    return null;
  };

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (propsRef.current.phase !== 'answering') return;
    const { x, y } = getLocalCoords(e);
    const hit = findHitVial(x, y);
    if (!hit) return;

    soundEngine.playSelect();
    dragRef.current = {
      active: true,
      key: hit,
      pointerId: e.pointerId,
      x,
      y,
      startX: x,
      startY: y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
      dragRef.current.x = x;
      dragRef.current.y = y;
      if (Math.hypot(x - dragRef.current.startX, y - dragRef.current.startY) > 10) {
        dragRef.current.moved = true;
      }
      return;
    }
    hoveredKeyRef.current = propsRef.current.phase === 'answering' ? findHitVial(x, y) : null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const { x, y } = getLocalCoords(e);
    const draggedKey = dragRef.current.key;
    const wasMoved = dragRef.current.moved;

    const { width, height } = sizeRef.current;
    const layout = getStageLayout(width, height, vialsRef.current);
    const droppedInCauldron =
      Math.hypot(x - layout.cauldronX, y - (layout.cauldronY - layout.cauldronRy * 0.7)) <=
      layout.dropRadius;

    dragRef.current.active = false;
    dragRef.current.pointerId = null;

    if (draggedKey && propsRef.current.phase === 'answering' && (!wasMoved || droppedInCauldron)) {
      propsRef.current.onPourVial(draggedKey);
    } else {
      if (draggedKey && wasMoved) {
        const matched = layout.vialPositions.find((v) => v.key === draggedKey);
        springBackRef.current = {
          active: true,
          key: draggedKey,
          shape: matched?.shape ?? 'round',
          radius: matched?.r ?? 26,
          fromX: x,
          fromY: y,
          progress: 0,
        };
      }
      dragRef.current.key = null;
      dragRef.current.moved = false;
    }
  };

  const handlePointerCancel = () => {
    dragRef.current.active = false;
    dragRef.current.key = null;
    dragRef.current.moved = false;
  };

  return (
    <section
      aria-label="Relic Brew Apothecary"
      className="relative flex flex-col w-full h-full overflow-hidden bg-[#0e1116] text-[#f3efe6] select-none"
    >
      {/* Interactive Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full">
        <img
          src={GAME_ART.brewApothecary}
          alt="Mystic apothecary brewing chamber"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-48 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#0a0e14]/72 via-[#0c1017]/45 to-[#090c11]/88"
        />
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          className="relative z-10 block w-full h-full touch-none cursor-pointer"
        />

        {/* Top HUD Overlay */}
        <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-2.5 sm:px-4 pt-2 sm:pt-2.5 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-[#121722]/86 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5">
            <span className="font-display text-[11px] font-bold text-[#f0b949] whitespace-nowrap">
              Lv {level}
            </span>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-xs font-mono-num text-[#f0b949] font-semibold">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>
                {brewedCount}/{brewGoal}
              </span>
            </div>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1" title={`Stability ${stabilityLeft}/${maxStability}`}>
              {Array.from({ length: maxStability }).map((_, i) => (
                <ShieldAlert
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < stabilityLeft ? 'text-[#5ee0a4]' : 'text-white/18'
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
              aria-label="Pause Relic Brew"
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
                ? 'Drag vial into cauldron or tap A–D'
                : selectedKey === correctKey
                  ? `Vial ${selectedKey} distilled cleanly — next formula`
                  : `Vial ${selectedKey} boiled over — check note`}
            </span>
          </div>
        </footer>
      </div>
    </section>
  );
}
