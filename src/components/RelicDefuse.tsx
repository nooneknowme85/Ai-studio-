import { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Scissors,
  Shield,
  ShieldAlert,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicDefuseProps {
  level?: number;
  turnNumber: number;
  wireGoal: number;
  defusedCount: number;
  integrityLeft: number;
  maxIntegrity: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  cutTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onCutWire: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface WireMeta {
  key: AnswerKey;
  color: string;
  glow: string;
  dark: string;
  label: string;
}

interface WireSlot {
  key: AnswerKey;
  slotIndex: number;
  sag: number;
  wavePhase: number;
  cutXRatio: number;
  cutProgress: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'spark' | 'smoke';
}

interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

const WIRE_META: Record<AnswerKey, WireMeta> = {
  A: {
    key: 'A',
    color: '#e0584f',
    glow: 'rgba(224, 88, 79, 0.55)',
    dark: '#752520',
    label: 'Crimson',
  },
  B: {
    key: 'B',
    color: '#4ea1f0',
    glow: 'rgba(78, 161, 240, 0.55)',
    dark: '#1e4b7a',
    label: 'Sapphire',
  },
  C: {
    key: 'C',
    color: '#3ec48c',
    glow: 'rgba(62, 196, 140, 0.55)',
    dark: '#17593d',
    label: 'Emerald',
  },
  D: {
    key: 'D',
    color: '#f0b949',
    glow: 'rgba(240, 185, 73, 0.55)',
    dark: '#7a5713',
    label: 'Amber',
  },
};

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

function buildWireLayout(seed: number): WireSlot[] {
  // Deterministic per-turn shuffle so wire order & slack sag change cleanly every question
  const order: AnswerKey[] = [...KEYS];
  let s = seed * 2654435761 + 1013904223;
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
    sag: 14 + rand() * 20,
    wavePhase: rand() * Math.PI * 2,
    cutXRatio: 0.5,
    cutProgress: 0,
  }));
}

function getRigBounds(w: number, h: number) {
  const isCompactH = h < 280;
  const safeTop = isCompactH ? 38 : 48;
  const safeBottom = isCompactH ? 28 : 42;
  const availH = Math.max(104, h - safeTop - safeBottom);
  const padX = Math.max(14, Math.min(68, w * (w < 460 ? 0.045 : 0.08)));
  const manifoldW = Math.max(24, Math.min(44, w * 0.068));
  const leftX = padX + manifoldW;
  const rightX = Math.max(leftX + 120, w - padX - manifoldW);
  const rigTop = safeTop + Math.max(8, availH * 0.06);
  const rigBottom = safeTop + availH - Math.max(6, availH * 0.04);
  const spanH = Math.max(96, rigBottom - rigTop);
  const tagR = Math.max(10.5, Math.min(17, spanH / 9.2));
  return { leftX, rightX, rigTop, rigBottom, spanH, manifoldW, tagR };
}

function getWireY(slotIndex: number, rigTop: number, spanH: number): number {
  const step = spanH / 4;
  return rigTop + step * (slotIndex + 0.5);
}

function getWireCurveY(
  t: number,
  baseY: number,
  sag: number,
  time: number,
  phase: number,
  weaveAmp = 0,
  slotIndex = 0,
  level = 1
): number {
  const arch = 4 * t * (1 - t);
  const pulse = Math.sin(time * 1.9 + phase) * 2.2 * arch;
  const weaveDir = slotIndex % 2 === 0 ? 1 : -1;
  const weave = weaveAmp * weaveDir * Math.sin(t * Math.PI * 1.5);
  const highVoltageSway =
    level >= 9
      ? Math.sin(time * (1.8 + level * 0.08) + phase + t * 3.2) *
        Math.min(9, 3.5 + (level - 9) * 0.6) *
        arch
      : 0;
  return baseY + arch * sag + pulse + weave + highVoltageSway;
}

export function RelicDefuse({
  level = 1,
  turnNumber,
  wireGoal,
  defusedCount,
  integrityLeft,
  maxIntegrity,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  cutTrigger,
  muted,
  onToggleMute,
  onPause,
  onCutWire,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicDefuseProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgError, setImgError] = useState(false);

  const stateRef = useRef({
    wires: buildWireLayout(turnNumber),
    lastTurn: turnNumber,
    lastTriggerId: 0,
    hoveredKey: null as AnswerKey | null,
    isSwiping: false,
    swipeTriggered: false,
    pointerX: 0,
    pointerY: 0,
    hasPointer: false,
    snipAnim: 0,
    trail: [] as TrailPoint[],
    particles: [] as Particle[],
    shake: 0,
    flashColor: '' as '' | 'blue' | 'red',
    flashAlpha: 0,
    time: 0,
    phase,
    selectedKey,
    correctKey,
    defusedCount,
    wireGoal,
    level,
  });

  stateRef.current.phase = phase;
  stateRef.current.selectedKey = selectedKey;
  stateRef.current.correctKey = correctKey;
  stateRef.current.defusedCount = defusedCount;
  stateRef.current.wireGoal = wireGoal;
  stateRef.current.level = level;

  // Scramble wire slots & sag curves on every new question
  useEffect(() => {
    if (turnNumber !== stateRef.current.lastTurn) {
      stateRef.current.lastTurn = turnNumber;
      stateRef.current.wires = buildWireLayout(turnNumber);
      stateRef.current.hoveredKey = null;
      stateRef.current.isSwiping = false;
      stateRef.current.swipeTriggered = false;
      stateRef.current.trail = [];
    }
  }, [turnNumber]);

  // Trigger snip animation, electric arcs, sparks, and procedural audio
  useEffect(() => {
    if (!cutTrigger || cutTrigger.id === stateRef.current.lastTriggerId) return;
    stateRef.current.lastTriggerId = cutTrigger.id;

    const s = stateRef.current;
    const wire = s.wires.find((w) => w.key === cutTrigger.key);
    if (!wire) return;

    const canvas = canvasRef.current;
    const cw = canvas ? canvas.clientWidth : 640;
    const ch = canvas ? canvas.clientHeight : 420;
    const bounds = getRigBounds(cw, ch);
    const baseY = getWireY(wire.slotIndex, bounds.rigTop, bounds.spanH);
    const cutX = bounds.leftX + (bounds.rightX - bounds.leftX) * wire.cutXRatio;
    const weaveAmp = s.level >= 3 ? Math.min(34, 14 + s.level * 1.4) : 0;
    const cutY = getWireCurveY(
      wire.cutXRatio,
      baseY,
      wire.sag,
      s.time,
      wire.wavePhase,
      weaveAmp,
      wire.slotIndex,
      s.level
    );

    wire.cutProgress = Math.max(0.02, wire.cutProgress);
    s.snipAnim = 1;

    const isCorrect = cutTrigger.key === correctKey;
    if (isCorrect) {
      s.flashColor = 'blue';
      s.flashAlpha = 0.34;
      s.shake = 5;
      if (defusedCount >= wireGoal) {
        soundEngine.playChargeDefused();
      } else {
        soundEngine.playWireSnip();
      }
      const count = defusedCount >= wireGoal ? 58 : 28;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 70 + Math.random() * (defusedCount >= wireGoal ? 210 : 140);
        s.particles.push({
          x: cutX,
          y: cutY,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 40,
          size: 2 + Math.random() * 2.8,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.45,
          color: i % 2 === 0 ? '#a8f5d5' : '#fff3c4',
          kind: 'spark',
        });
      }
    } else {
      s.flashColor = 'red';
      s.flashAlpha = 0.46;
      s.shake = 13;
      soundEngine.playWireSpark();
      for (let i = 0; i < 32; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 55 + Math.random() * 145;
        const isSmoke = i % 3 === 0;
        s.particles.push({
          x: cutX + (Math.random() - 0.5) * 24,
          y: cutY + (Math.random() - 0.5) * 12,
          vx: Math.cos(a) * speed * (isSmoke ? 0.55 : 1),
          vy: Math.sin(a) * speed * (isSmoke ? 0.5 : 1) - (isSmoke ? 30 : 20),
          size: isSmoke ? 12 + Math.random() * 16 : 2.2 + Math.random() * 2.8,
          life: 0,
          maxLife: isSmoke ? 0.65 + Math.random() * 0.4 : 0.38 + Math.random() * 0.35,
          color: isSmoke
            ? 'rgba(55, 42, 40, 0.52)'
            : i % 2 === 0
              ? '#ffd6a3'
              : '#ff6f61',
          kind: isSmoke ? 'smoke' : 'spark',
        });
      }
    }
  }, [cutTrigger, correctKey, defusedCount, wireGoal]);

  // High-DPI animated wire rig renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.floor(rect.width * dpr));
      const nextH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let last = performance.now();

    const drawTerminalTag = (
      x: number,
      y: number,
      meta: WireMeta,
      highlighted: boolean,
      isCorrectReveal: boolean,
      isWrongReveal: boolean,
      r = 17
    ) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = isCorrectReveal
        ? '#1f6f4f'
        : isWrongReveal
          ? '#8c2824'
          : highlighted
            ? '#2e3848'
            : '#141a24';
      ctx.fill();
      ctx.lineWidth = highlighted || isCorrectReveal || isWrongReveal ? 2.6 : 1.8;
      ctx.strokeStyle = isCorrectReveal
        ? '#7af0bc'
        : isWrongReveal
          ? '#ff8b83'
          : meta.color;
      ctx.stroke();

      ctx.fillStyle = '#f8f4ec';
      ctx.font = `700 ${Math.max(10, Math.round(r * 0.78))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.key, x, y + 0.5);
    };

    const drawBolt = (x: number, y: number) => {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#b99345';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#3b2d12';
      ctx.stroke();
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const s = stateRef.current;
      s.time += dt;
      s.shake = Math.max(0, s.shake - dt * 30);
      s.flashAlpha = Math.max(0, s.flashAlpha - dt * 1.8);
      s.snipAnim = Math.max(0, s.snipAnim - dt * 4.5);

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const shakeX = s.shake > 0 ? (Math.random() - 0.5) * s.shake : 0;
      const shakeY = s.shake > 0 ? (Math.random() - 0.5) * s.shake : 0;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      const bounds = getRigBounds(w, h);
      const spanX = bounds.rightX - bounds.leftX;

      // Soft central arcane core glow behind the wires
      const allDefused = s.defusedCount >= s.wireGoal;
      const coreX = (bounds.leftX + bounds.rightX) * 0.5;
      const coreY = bounds.rigTop + bounds.spanH * 0.5;
      const coreR = Math.min(spanX * 0.45, bounds.spanH * 0.72);
      const coreGrad = ctx.createRadialGradient(coreX, coreY, 8, coreX, coreY, coreR);
      if (allDefused) {
        coreGrad.addColorStop(0, 'rgba(94, 224, 164, 0.34)');
        coreGrad.addColorStop(0.55, 'rgba(62, 196, 140, 0.12)');
      } else if (s.phase === 'resolved' && s.selectedKey !== s.correctKey) {
        coreGrad.addColorStop(0, 'rgba(224, 88, 79, 0.34)');
        coreGrad.addColorStop(0.55, 'rgba(200, 65, 61, 0.1)');
      } else {
        coreGrad.addColorStop(0, 'rgba(240, 185, 73, 0.20)');
        coreGrad.addColorStop(0.55, 'rgba(217, 155, 38, 0.06)');
      }
      coreGrad.addColorStop(1, 'rgba(14, 17, 22, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(coreX, coreY, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Left & right bolted brass terminal manifolds
      const mTop = bounds.rigTop - 10;
      const mH = bounds.spanH + 20;
      const drawManifold = (mx: number) => {
        const mg = ctx.createLinearGradient(mx, mTop, mx + bounds.manifoldW, mTop);
        mg.addColorStop(0, '#4f4025');
        mg.addColorStop(0.32, '#282f3b');
        mg.addColorStop(0.7, '#161c25');
        mg.addColorStop(1, '#5d4723');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.roundRect(mx, mTop, bounds.manifoldW, mH, 10);
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = 'rgba(217, 155, 38, 0.55)';
        ctx.stroke();

        drawBolt(mx + bounds.manifoldW * 0.5, mTop + 10);
        drawBolt(mx + bounds.manifoldW * 0.5, mTop + mH - 10);
      };
      drawManifold(bounds.leftX - bounds.manifoldW);
      drawManifold(bounds.rightX);

      // Subtle backplate rail shadow framing the wire chamber
      ctx.fillStyle = 'rgba(10, 13, 18, 0.55)';
      ctx.beginPath();
      ctx.roundRect(bounds.leftX - 2, mTop + 6, spanX + 4, mH - 12, 6);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(240, 185, 73, 0.16)';
      ctx.stroke();

      // Draw each of the 4 braided glowing arcane wires
      for (const wire of s.wires) {
        const meta = WIRE_META[wire.key];
        const baseY = getWireY(wire.slotIndex, bounds.rigTop, bounds.spanH);
        const isCut = s.phase === 'resolved' && s.selectedKey === wire.key;
        const isCorrectReveal = s.phase === 'resolved' && s.correctKey === wire.key;
        const isWrongReveal = isCut && wire.key !== s.correctKey;
        const isHover = s.phase === 'answering' && s.hoveredKey === wire.key;

        if (isCut) {
          wire.cutProgress = Math.min(1, wire.cutProgress + dt * 5.2);
        } else {
          wire.cutProgress = 0;
        }

        const dimmed = s.phase === 'resolved' && !isCut && !isCorrectReveal;
        ctx.save();
        ctx.globalAlpha = dimmed ? 0.36 : 1;

        const weaveAmp = s.level >= 3 ? Math.min(34, 14 + s.level * 1.4) : 0;

        if (!isCut) {
          const segments = 24;
          const strokeWire = (color: string, width: number, dash: number[] = []) => {
            ctx.beginPath();
            for (let i = 0; i <= segments; i++) {
              const t = i / segments;
              const px = bounds.leftX + spanX * t;
              const py = getWireCurveY(
                t,
                baseY,
                wire.sag,
                s.time,
                wire.wavePhase,
                weaveAmp,
                wire.slotIndex,
                s.level
              );
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.lineCap = 'round';
            ctx.setLineDash(dash);
            ctx.stroke();
            ctx.setLineDash([]);
          };

          // Soft ambient glow when hovered or highlighted on reveal
          if (isHover || isCorrectReveal) {
            strokeWire(isCorrectReveal ? 'rgba(94, 224, 164, 0.55)' : meta.glow, 16);
          }

          // Wire casing + metallic core + braided accent sheen
          strokeWire('rgba(8, 10, 14, 0.72)', isHover ? 11.5 : 10);
          strokeWire(meta.dark, isHover ? 9 : 7.8);
          strokeWire(isCorrectReveal ? '#69e7af' : meta.color, isHover ? 5.6 : 4.6);
          strokeWire('rgba(255, 248, 225, 0.45)', 1.5, [7, 11]);

          // Traveling arcane current pulse bead along live cable
          const pulseT = ((s.time * (0.48 + s.level * 0.04) + wire.wavePhase) % 1 + 1) % 1;
          const pulsePx = bounds.leftX + spanX * pulseT;
          const pulsePy = getWireCurveY(
            pulseT,
            baseY,
            wire.sag,
            s.time,
            wire.wavePhase,
            weaveAmp,
            wire.slotIndex,
            s.level
          );
          ctx.beginPath();
          ctx.arc(pulsePx, pulsePy, isHover ? 5.5 : 4, 0, Math.PI * 2);
          ctx.fillStyle = '#fff9df';
          ctx.fill();

          // Inline center identification badge on Lv 3+ tangled braids so crossing paths stay crisp
          if (s.level >= 3 && !isHover) {
            const bx = bounds.leftX + spanX * 0.5;
            const by = getWireCurveY(
              0.5,
              baseY,
              wire.sag,
              s.time,
              wire.wavePhase,
              weaveAmp,
              wire.slotIndex,
              s.level
            );
            ctx.beginPath();
            ctx.arc(bx, by, 10, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(14, 18, 26, 0.9)';
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = meta.color;
            ctx.stroke();
            ctx.fillStyle = '#f8f4ec';
            ctx.font = '700 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(meta.key, bx, by + 0.5);
          }

          // Subtle center snip-marker reticle when hovered
          if (isHover) {
            const mx = bounds.leftX + spanX * 0.5;
            const my = getWireCurveY(
              0.5,
              baseY,
              wire.sag,
              s.time,
              wire.wavePhase,
              weaveAmp,
              wire.slotIndex,
              s.level
            );
            ctx.beginPath();
            ctx.arc(mx, my, 12, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(20, 26, 36, 0.9)';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#f0b949';
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(mx - 4, my - 4);
            ctx.lineTo(mx + 4, my + 4);
            ctx.moveTo(mx + 4, my - 4);
            ctx.lineTo(mx - 4, my + 4);
            ctx.strokeStyle = '#f7f1e3';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        } else {
          // Split wire elastic recoil into two drooping halves (matches exact weave curve!)
          const cp = wire.cutProgress;
          const recoil = Math.sin(cp * Math.PI) * 14 + cp * 18;
          const droop = cp * cp * 26;
          const cutX = bounds.leftX + spanX * wire.cutXRatio;
          const gapHalf = 10 + cp * 26;
          const leftEnd = Math.max(bounds.leftX + 18, cutX - gapHalf);
          const rightStart = Math.min(bounds.rightX - 18, cutX + gapHalf);
          const midY =
            getWireCurveY(
              wire.cutXRatio,
              baseY,
              wire.sag,
              s.time,
              wire.wavePhase,
              weaveAmp,
              wire.slotIndex,
              s.level
            ) + droop;

          const drawHalf = (tStart: number, tEnd: number, tipX: number, tipY: number, fromLeft: boolean) => {
            const segs = 10;
            const pts: Array<{ x: number; y: number }> = [];
            for (let k = 0; k <= segs; k++) {
              const frac = k / segs;
              const t = tStart + (tEnd - tStart) * frac;
              const px = fromLeft
                ? bounds.leftX + (tipX - bounds.leftX) * frac
                : tipX + (bounds.rightX - tipX) * frac;
              const droopFrac = fromLeft ? frac * frac : (1 - frac) * (1 - frac);
              const py =
                getWireCurveY(
                  t,
                  baseY,
                  wire.sag,
                  s.time,
                  wire.wavePhase,
                  weaveAmp,
                  wire.slotIndex,
                  s.level
                ) +
                droop * droopFrac +
                recoil * 0.25 * Math.sin(frac * Math.PI);
              pts.push({ x: px, y: py });
            }
            if (fromLeft) pts[pts.length - 1] = { x: tipX, y: tipY };
            else pts[0] = { x: tipX, y: tipY };

            ctx.beginPath();
            pts.forEach((p, idx) => {
              if (idx === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.strokeStyle = meta.dark;
            ctx.lineWidth = 8;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.strokeStyle = isWrongReveal ? '#e0584f' : '#5ee0a4';
            ctx.lineWidth = 4.4;
            ctx.stroke();
          };

          const leftEndT = Math.max(0.05, (leftEnd - bounds.leftX) / spanX);
          const rightStartT = Math.min(0.95, (rightStart - bounds.leftX) / spanX);
          drawHalf(0, leftEndT, leftEnd, midY, true);
          drawHalf(rightStartT, 1, rightStart, midY, false);

          // Wrong wire crackles with electric arc bolts between the severed ends
          if (isWrongReveal && Math.random() < 0.72) {
            ctx.beginPath();
            ctx.moveTo(leftEnd, midY);
            const steps = 6;
            for (let k = 1; k < steps; k++) {
              const ax = leftEnd + ((rightStart - leftEnd) * k) / steps;
              const ay = midY + (Math.random() - 0.5) * 20;
              ctx.lineTo(ax, ay);
            }
            ctx.lineTo(rightStart, midY);
            ctx.strokeStyle = '#ffd699';
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }
        }

        // Left & right brass letter terminal badges (never hue-only!)
        drawTerminalTag(
          bounds.leftX - bounds.manifoldW * 0.5,
          baseY,
          meta,
          isHover,
          isCorrectReveal,
          isWrongReveal,
          bounds.tagR
        );
        drawTerminalTag(
          bounds.rightX + bounds.manifoldW * 0.5,
          baseY,
          meta,
          isHover,
          isCorrectReveal,
          isWrongReveal,
          bounds.tagR
        );

        ctx.restore();
      }

      // Render glowing swipe-cut trail
      for (let i = s.trail.length - 1; i >= 0; i--) {
        s.trail[i].life -= dt * 3.8;
        if (s.trail[i].life <= 0) {
          s.trail.splice(i, 1);
        }
      }
      if (s.trail.length > 1) {
        ctx.save();
        for (let i = 1; i < s.trail.length; i++) {
          const p0 = s.trail[i - 1];
          const p1 = s.trail[i];
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(255, 224, 130, ${(p1.life * 0.9).toFixed(3)})`;
          ctx.lineWidth = p1.life * 4.5;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }

      // Floating brass wire-cutter shears following pointer inside chamber
      if (s.hasPointer && s.phase === 'answering') {
        const jawSpread = s.snipAnim > 0 ? 0.08 : s.hoveredKey ? 0.24 : 0.44;
        ctx.save();
        ctx.translate(s.pointerX, s.pointerY);
        ctx.rotate(-Math.PI * 0.25);
        for (const bladeSign of [-1, 1]) {
          ctx.save();
          ctx.rotate(bladeSign * jawSpread);
          ctx.beginPath();
          ctx.moveTo(-2, 0);
          ctx.lineTo(18, -bladeSign * 2.5);
          ctx.lineTo(2, bladeSign * 2.2);
          ctx.closePath();
          ctx.fillStyle = s.hoveredKey ? '#ffe8a8' : '#d8e0eb';
          ctx.fill();
          ctx.strokeStyle = '#333b4a';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-14, bladeSign * 6);
          ctx.strokeStyle = '#c89b3c';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#f0b949';
        ctx.fill();
        ctx.restore();
      }

      // Render sparks & smoke puffs
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          s.particles.splice(i, 1);
          continue;
        }
        const ratio = 1 - p.life / p.maxLife;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') {
          p.vy += 260 * dt;
          ctx.globalAlpha = ratio;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + ratio * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else {
          p.vx *= 0.95;
          p.vy *= 0.95;
          ctx.globalAlpha = ratio * 0.72;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 + (1 - ratio) * 0.8), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (s.flashAlpha > 0.01) {
        ctx.fillStyle =
          s.flashColor === 'blue'
            ? `rgba(94, 224, 164, ${(s.flashAlpha * 0.28).toFixed(3)})`
            : `rgba(224, 88, 79, ${(s.flashAlpha * 0.36).toFixed(3)})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const hitTestWire = (x: number, y: number, tolerance: number): { key: AnswerKey; ratio: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const s = stateRef.current;
    const bounds = getRigBounds(canvas.clientWidth, canvas.clientHeight);
    if (x < bounds.leftX - bounds.manifoldW - 10 || x > bounds.rightX + bounds.manifoldW + 10) {
      return null;
    }
    const clampedT = Math.max(0.18, Math.min(0.82, (x - bounds.leftX) / Math.max(1, bounds.rightX - bounds.leftX)));
    let best: { key: AnswerKey; ratio: number; dist: number } | null = null;
    const weaveAmp = s.level >= 3 ? Math.min(34, 14 + s.level * 1.4) : 0;
    for (const wire of s.wires) {
      const baseY = getWireY(wire.slotIndex, bounds.rigTop, bounds.spanH);
      const wy =
        x < bounds.leftX || x > bounds.rightX
          ? baseY
          : getWireCurveY(
              clampedT,
              baseY,
              wire.sag,
              s.time,
              wire.wavePhase,
              weaveAmp,
              wire.slotIndex,
              s.level
            );
      const d = Math.abs(y - wy);
      if (d <= tolerance && (!best || d < best.dist)) {
        best = { key: wire.key, ratio: clampedT, dist: d };
      }
    }
    return best ? { key: best.key, ratio: best.ratio } : null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'answering') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    stateRef.current.isSwiping = true;
    stateRef.current.swipeTriggered = false;
    stateRef.current.trail = [{ x, y, life: 1 }];
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const s = stateRef.current;
    s.pointerX = x;
    s.pointerY = y;
    s.hasPointer = true;

    if (phase !== 'answering') {
      s.hoveredKey = null;
      return;
    }

    const hit = hitTestWire(x, y, 34);
    s.hoveredKey = hit ? hit.key : null;

    if (s.isSwiping && !s.swipeTriggered) {
      s.trail.push({ x, y, life: 1 });
      if (s.trail.length > 18) s.trail.shift();
      // Snip immediately when a drag/swipe passes close to a wire inside the central chamber
      if (s.trail.length >= 3 && hit) {
        const wire = s.wires.find((w) => w.key === hit.key);
        if (wire) wire.cutXRatio = hit.ratio;
        s.swipeTriggered = true;
        s.isSwiping = false;
        onCutWire(hit.key);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    const wasSwipeCut = s.swipeTriggered;
    s.isSwiping = false;
    s.swipeTriggered = false;
    if (wasSwipeCut || phase !== 'answering') return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = hitTestWire(x, y, 36);
    if (hit) {
      const wire = s.wires.find((w) => w.key === hit.key);
      if (wire) wire.cutXRatio = hit.ratio;
      onCutWire(hit.key);
    }
  };

  const allDefused = defusedCount >= wireGoal;

  return (
    <section
      ref={containerRef}
      aria-label="Relic Defuse Wire-Cutting Arena"
      className="relative w-full h-full overflow-hidden bg-[#0e1116] select-none flex flex-col justify-between"
    >
      {/* Painted Alchemist Workbench Backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        {!imgError ? (
          <img
            src={GAME_ART.defuseWorkbench}
            alt="Candlelit stone alchemist workshop chamber"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover opacity-82"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-[#1e2330] via-[#12161e] to-[#0a0c10]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b0e14]/78 via-[#0c1017]/38 to-[#090c11]/88" />
      </div>

      {/* Interactive Wire Rig Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          stateRef.current.isSwiping = false;
          stateRef.current.hoveredKey = null;
          stateRef.current.hasPointer = false;
        }}
        onPointerLeave={() => {
          stateRef.current.hoveredKey = null;
          stateRef.current.hasPointer = false;
        }}
        aria-label="Swipe or tap a wire labeled A, B, C, or D to cut it"
        className={`relative z-10 flex-1 w-full h-full touch-none ${
          phase === 'answering' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {/* Compact Top HUD Strip */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3 text-[11px] sm:text-xs text-[#f3efe6] pointer-events-none">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <span className="font-display font-bold text-[#f0b949] whitespace-nowrap">
            Lv {level}
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="flex items-center gap-1 font-semibold text-[#f7f1e3] whitespace-nowrap">
            <Scissors className={`w-3.5 h-3.5 ${allDefused ? 'text-[#5ee0a4]' : 'text-[#f0b949]'}`} />
            <span className="font-mono-num">
              {defusedCount}/{wireGoal} <span className="hidden sm:inline">Defused</span>
            </span>
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="flex items-center gap-1 font-mono-num whitespace-nowrap text-[#f3efe6]/85">
            {integrityLeft <= 1 ? (
              <ShieldAlert className="w-3.5 h-3.5 text-[#e05d58]" />
            ) : (
              <Shield className="w-3.5 h-3.5 text-[#4ea1f0]" />
            )}
            <span>
              {integrityLeft}/{maxIntegrity} <span className="hidden sm:inline">Integrity</span>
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

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 pointer-events-auto">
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

      {/* Quiet Status Line (the wires themselves are the sole interactive options) */}
      <div className="absolute bottom-0 left-0 right-0 z-20 px-3 pb-1.5 sm:px-4 sm:pb-3 pt-1 flex items-center justify-center pointer-events-none">
        <div className="text-[10.5px] sm:text-[11.5px] text-[#f3efe6]/80 tracking-wide text-center truncate max-w-full">
          {allDefused
            ? 'All six charges safely neutralized'
            : phase === 'resolved'
              ? selectedKey === correctKey
                ? `Wire ${selectedKey} cut cleanly`
                : `Short circuit on ${selectedKey} — safe wire was ${correctKey}`
              : 'Swipe across or tap wire A–D to cut'}
        </div>
      </div>
    </section>
  );
}
