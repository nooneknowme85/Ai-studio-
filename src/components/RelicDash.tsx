import { useEffect, useRef } from 'react';
import { Flame, Pause, ShieldAlert, Sparkles, Timer, Volume2, VolumeX, Zap } from 'lucide-react';
import { AnswerKey } from '../types/game';
import { GAME_ART } from '../data/gameData';
import { soundEngine } from '../lib/audio';

interface RelicDashProps {
  level?: number;
  turnNumber: number;
  dashGoal: number;
  clearedCount: number;
  hullLeft: number;
  maxHull: number;
  score: number;
  streak: number;
  phase: 'answering' | 'resolved';
  correctKey: AnswerKey;
  selectedKey: AnswerKey | null;
  dashTrigger: { id: number; key: AnswerKey; fromCanvas: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onDashGate: (key: AnswerKey) => void;
  speedTimerEnabled: boolean;
  turnSecondsLeft: number | null;
}

interface DashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

const KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];

const LANE_COLORS: Record<AnswerKey, string> = {
  A: '#f0b949',
  B: '#5ee0a4',
  C: '#6cb4ff',
  D: '#d28eff',
};

function getTrackLayout(width: number, height: number) {
  const isShort = height < 280;
  const horizonX = width * 0.5;
  const horizonY = Math.max(isShort ? 42 : 58, height * 0.16);
  const bottomY = height - (isShort ? 34 : 46);
  const spreadTop = Math.min(width * 0.2, 95);
  const spreadBottom = Math.min(width * (width < 460 ? 0.85 : 0.78), width - (width < 460 ? 36 : 64));

  const getLaneX = (laneIdx: number, t: number) => {
    const norm = (laneIdx - 1.5) / 1.5; // -1, -1/3, +1/3, +1
    const halfSpan = spreadTop * 0.5 + (spreadBottom * 0.5 - spreadTop * 0.5) * Math.pow(t, 1.05);
    return horizonX + norm * halfSpan;
  };

  const getY = (t: number) => horizonY + (bottomY - horizonY) * Math.pow(t, 1.25);

  return { horizonX, horizonY, bottomY, getLaneX, getY };
}

export function RelicDash({
  level = 1,
  turnNumber,
  dashGoal,
  clearedCount,
  hullLeft,
  maxHull,
  score,
  streak,
  phase,
  correctKey,
  selectedKey,
  dashTrigger,
  muted,
  onToggleMute,
  onPause,
  onDashGate,
  speedTimerEnabled,
  turnSecondsLeft,
}: RelicDashProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 640, height: 380 });

  const activeLaneRef = useRef<number>(1);
  const visualLaneRef = useRef<number>(1);
  const prevLaneTargetRef = useRef<number>(1);
  const hoveredLaneRef = useRef<number | null>(null);
  const scrollOffsetRef = useRef<number>(0);
  const wheelAngleRef = useRef<number>(0);
  const dashSurgeRef = useRef<number>(0);
  const shakeRef = useRef<number>(0);
  const lastTriggerIdRef = useRef<number>(0);
  const particlesRef = useRef<DashParticle[]>([]);
  const bouldersRef = useRef<Array<{ t: number; laneIdx: number; spin: number }>>([
    { t: 0.14, laneIdx: 0, spin: 0 },
    { t: 0.62, laneIdx: 2, spin: 1.5 },
  ]);
  const swipeStartRef = useRef<{ x: number; y: number; lane: number; pointerId: number } | null>(null);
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
    onDashGate,
  });
  propsRef.current = {
    level,
    turnNumber,
    streak,
    phase,
    correctKey,
    selectedKey,
    onDashGate,
  };

  // Keyboard Left/Right lane switching during answering
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (propsRef.current.phase !== 'answering') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activeLaneRef.current = Math.max(0, activeLaneRef.current - 1);
        soundEngine.playRailSwitch();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        activeLaneRef.current = Math.min(3, activeLaneRef.current + 1);
        soundEngine.playRailSwitch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Handle dash resolution FX
  useEffect(() => {
    if (!dashTrigger || dashTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = dashTrigger.id;

    const targetLane = KEYS.indexOf(dashTrigger.key);
    if (targetLane >= 0) {
      activeLaneRef.current = targetLane;
    }

    const isCorrect = dashTrigger.key === propsRef.current.correctKey;
    soundEngine.playRailGate(isCorrect);
    dashSurgeRef.current = 1;

    const { width, height } = sizeRef.current;
    const layout = getTrackLayout(width, height);
    const gateT = 0.44;
    const gx = layout.getLaneX(Math.max(0, targetLane), gateT);
    const gy = layout.getY(gateT);

    for (let i = 0; i < 28; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      particlesRef.current.push({
        x: gx,
        y: gy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2.5 + Math.random() * 4,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.35,
        color: isCorrect ? (i % 2 === 0 ? '#ffe59e' : '#5ee0a4') : i % 2 === 0 ? '#ff6b66' : '#8b95a5',
      });
    }

    if (!isCorrect) {
      shakeRef.current = 10;
    }

    feedbackRef.current = {
      text: isCorrect ? 'TURBO GATE CLEARED!' : 'TRACK BARRICADE HIT!',
      subtext: isCorrect
        ? `Rockets through Gate ${dashTrigger.key}`
        : `Gate ${dashTrigger.key} slammed shut (−1 hull)`,
      tone: isCorrect ? 'good' : 'bad',
      life: 0,
      maxLife: 1.4,
    };
  }, [dashTrigger]);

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

  // Main Canvas Animation Loop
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

      const { width, height } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const state = propsRef.current;
      const turbo = state.streak >= 2;
      const railSpeed =
        (0.85 + Math.min(1.6, (state.level - 1) * 0.12)) *
        (turbo ? 1.25 : 1) *
        (dashSurgeRef.current > 0.1 ? 1.9 : 1);

      scrollOffsetRef.current = (scrollOffsetRef.current + dt * railSpeed) % 1;
      wheelAngleRef.current += dt * railSpeed * 14;
      dashSurgeRef.current = Math.max(0, dashSurgeRef.current - dt * 1.65);
      shakeRef.current = Math.max(0, shakeRef.current - dt * 26);

      // Smooth cart lane interpolation + friction sparks on lane switch
      const layout = getTrackLayout(width, height);
      if (prevLaneTargetRef.current !== activeLaneRef.current) {
        prevLaneTargetRef.current = activeLaneRef.current;
        const sx = layout.getLaneX(visualLaneRef.current, 0.8);
        const sy = layout.getY(0.8);
        for (let i = 0; i < 8; i++) {
          particlesRef.current.push({
            x: sx + (Math.random() - 0.5) * 18,
            y: sy + 4,
            vx: (Math.random() - 0.5) * 110,
            vy: -30 - Math.random() * 80,
            size: 1.8 + Math.random() * 2.2,
            life: 0,
            maxLife: 0.25 + Math.random() * 0.2,
            color: i % 2 === 0 ? '#ffe59e' : '#ff9f43',
          });
        }
      }
      const laneDiff = activeLaneRef.current - visualLaneRef.current;
      visualLaneRef.current += laneDiff * Math.min(1, dt * 14);

      ctx.save();
      if (shakeRef.current > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current,
          (Math.random() - 0.5) * shakeRef.current
        );
      }

      // Canyon speed streaks during turbo or surge
      if (turbo || dashSurgeRef.current > 0.15) {
        ctx.save();
        ctx.strokeStyle = turbo ? 'rgba(255, 229, 158, 0.24)' : 'rgba(130, 210, 255, 0.22)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) {
          const frac = (i / 8 + scrollOffsetRef.current) % 1;
          const side = i % 2 === 0 ? -1 : 1;
          const sx = width * 0.5 + side * (width * (0.28 + frac * 0.2));
          const sy = layout.horizonY + frac * (layout.bottomY - layout.horizonY);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + side * 12, sy + 24);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Viaduct Deck Bed
      const topL = layout.getLaneX(0, 0) - 24;
      const topR = layout.getLaneX(3, 0) + 24;
      const botL = layout.getLaneX(0, 1) - 46;
      const botR = layout.getLaneX(3, 1) + 46;

      ctx.fillStyle = 'rgba(17, 22, 32, 0.78)';
      ctx.beginPath();
      ctx.moveTo(topL, layout.horizonY);
      ctx.lineTo(topR, layout.horizonY);
      ctx.lineTo(botR, layout.bottomY + 26);
      ctx.lineTo(botL, layout.bottomY + 26);
      ctx.closePath();
      ctx.fill();

      // 3. Draw 4 Lanes, Receding Wooden Ties, & Steel Rails
      for (let laneIdx = 0; laneIdx < 4; laneIdx++) {
        const key = KEYS[laneIdx];
        const isHovered = hoveredLaneRef.current === laneIdx && state.phase === 'answering';
        const isCurrent = Math.round(activeLaneRef.current) === laneIdx;
        const laneHalfTop = 10;
        const laneHalfBot = 34;

        const tx = layout.getLaneX(laneIdx, 0);
        const bx = layout.getLaneX(laneIdx, 1);

        // Subtle lane highlight ribbon
        if (isHovered || isCurrent || (state.phase === 'resolved' && state.correctKey === key)) {
          ctx.fillStyle =
            state.phase === 'resolved'
              ? state.correctKey === key
                ? 'rgba(94, 224, 164, 0.18)'
                : state.selectedKey === key
                  ? 'rgba(224, 88, 79, 0.2)'
                  : 'rgba(255,255,255,0.02)'
              : isHovered
                ? 'rgba(240, 185, 73, 0.18)'
                : 'rgba(240, 185, 73, 0.10)';
          ctx.beginPath();
          ctx.moveTo(tx - laneHalfTop * 1.4, layout.horizonY);
          ctx.lineTo(tx + laneHalfTop * 1.4, layout.horizonY);
          ctx.lineTo(bx + laneHalfBot * 1.3, layout.bottomY + 24);
          ctx.lineTo(bx - laneHalfBot * 1.3, layout.bottomY + 24);
          ctx.closePath();
          ctx.fill();
        }

        // Scrolling sleepers (rail ties)
        const numTies = 10;
        for (let i = 0; i < numTies; i++) {
          const t = (i + scrollOffsetRef.current) / numTies;
          const y = layout.getY(t);
          const cx = layout.getLaneX(laneIdx, t);
          const halfW = (laneHalfTop + (laneHalfBot - laneHalfTop) * Math.pow(t, 1.05)) * 1.08;
          ctx.strokeStyle = `rgba(110, 84, 52, ${(0.35 + t * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2 + t * 3.5;
          ctx.beginPath();
          ctx.moveTo(cx - halfW, y);
          ctx.lineTo(cx + halfW, y);
          ctx.stroke();
        }

        // Twin steel rails
        const railColor = turbo && isCurrent ? '#ffe59e' : '#9eb0c4';
        ctx.strokeStyle = railColor;
        ctx.lineWidth = turbo && isCurrent ? 3 : 2.2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(tx + side * laneHalfTop * 0.72, layout.horizonY);
          ctx.lineTo(bx + side * laneHalfBot * 0.72, layout.bottomY + 24);
          ctx.stroke();
        }
      }

      // 4. Persistent Smooth Rolling Boulder Hazards (Lv 6+)
      if (state.level >= 6 && state.phase === 'answering') {
        const boulderCount = state.level >= 9 ? 2 : 1;
        const safeWrongLanes = [0, 1, 2, 3].filter((idx) => KEYS[idx] !== state.correctKey);
        for (let b = 0; b < boulderCount; b++) {
          const item = bouldersRef.current[b];
          item.t += dt * (0.34 + Math.min(0.24, (state.level - 6) * 0.025));
          item.spin += dt * 5.8;
          if (item.t > 0.94) {
            item.t = 0.05;
            item.laneIdx = safeWrongLanes[(state.turnNumber + b + Math.floor(now * 0.01)) % safeWrongLanes.length] ?? 0;
          }
          if (KEYS[item.laneIdx] === state.correctKey) {
            item.laneIdx = safeWrongLanes[0] ?? 0;
          }
          const rx = layout.getLaneX(item.laneIdx, item.t);
          const ry = layout.getY(item.t);
          const r = 7 + item.t * 14;
          ctx.save();
          ctx.translate(rx, ry - r * 0.5);
          ctx.rotate(item.spin);
          ctx.fillStyle = '#534c46';
          ctx.strokeStyle = '#ff7b6b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Rock facet crack
          ctx.strokeStyle = '#2d2824';
          ctx.beginPath();
          ctx.moveTo(-r * 0.45, -r * 0.25);
          ctx.lineTo(r * 0.25, r * 0.35);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Four Track Gates (A, B, C, D)
      const gateT = 0.44;
      const gateY = layout.getY(gateT);
      for (let laneIdx = 0; laneIdx < 4; laneIdx++) {
        const key = KEYS[laneIdx];
        const gx = layout.getLaneX(laneIdx, gateT);
        const isResolved = state.phase === 'resolved';
        const isSelected = state.selectedKey === key;
        const isCorrectGate = state.correctKey === key;
        const isHovered = hoveredLaneRef.current === laneIdx && !isResolved;
        const isFocused = Math.round(activeLaneRef.current) === laneIdx && !isResolved;

        const archW = Math.max(44, Math.min(64, width / 11));
        const archH = 54;
        const col =
          isResolved && isCorrectGate
            ? '#5ee0a4'
            : isResolved && isSelected
              ? '#e0584f'
              : LANE_COLORS[key];

        ctx.save();
        ctx.translate(gx, gateY);
        if (isResolved && !isCorrectGate && !isSelected) {
          ctx.globalAlpha = 0.36;
        }

        // Gate glow pillar posts
        ctx.strokeStyle = col;
        ctx.lineWidth = isHovered || isFocused ? 4 : 2.8;
        ctx.beginPath();
        ctx.moveTo(-archW * 0.5, 10);
        ctx.lineTo(-archW * 0.5, -archH + 16);
        ctx.quadraticCurveTo(0, -archH - 6, archW * 0.5, -archH + 16);
        ctx.lineTo(archW * 0.5, 10);
        ctx.stroke();

        // Translucent energy curtain inside gate
        ctx.fillStyle = isHovered || isFocused ? 'rgba(240, 185, 73, 0.22)' : 'rgba(20, 28, 42, 0.55)';
        ctx.beginPath();
        ctx.moveTo(-archW * 0.45, 8);
        ctx.lineTo(-archW * 0.45, -archH + 18);
        ctx.quadraticCurveTo(0, -archH, archW * 0.45, -archH + 18);
        ctx.lineTo(archW * 0.45, 8);
        ctx.closePath();
        ctx.fill();

        // Crisp A/B/C/D Medallion
        const badgeR = 15;
        ctx.fillStyle = isResolved
          ? isCorrectGate
            ? '#247553'
            : isSelected
              ? '#b83733'
              : '#141923'
          : '#121824';
        ctx.beginPath();
        ctx.arc(0, -archH * 0.48, badgeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isHovered || isFocused ? '#fff2be' : col;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ctx.fillStyle = '#fff9ec';
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(key, 0, -archH * 0.48 + 1);

        ctx.restore();
      }

      // 6. Gilded Relic Minecart (Hero Runner blasts all the way through gateT = 0.44 on surge)
      const surgeArc = Math.sin(Math.min(1, dashSurgeRef.current) * Math.PI);
      const cartT = 0.8 - surgeArc * 0.44;
      const cartX = layout.getLaneX(visualLaneRef.current, cartT);
      const cartY = layout.getY(cartT);
      const bankTilt = Math.max(-0.22, Math.min(0.22, (activeLaneRef.current - visualLaneRef.current) * 0.18));

      ctx.save();
      ctx.translate(cartX, cartY);
      ctx.rotate(bankTilt);

      // Turbo / Dash Afterburner Flame Plume
      if (turbo || dashSurgeRef.current > 0.12) {
        const flameLen = dashSurgeRef.current > 0.12 ? 32 : 18;
        const pGrad = ctx.createLinearGradient(0, 2, 0, flameLen);
        pGrad.addColorStop(0, 'rgba(255, 232, 130, 0.85)');
        pGrad.addColorStop(1, 'rgba(255, 110, 40, 0)');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.moveTo(-12, 2);
        ctx.lineTo(0, flameLen);
        ctx.lineTo(12, 2);
        ctx.closePath();
        ctx.fill();
      }

      // Headlamp glow beam forward
      const beamGrad = ctx.createLinearGradient(0, -18, 0, -110);
      beamGrad.addColorStop(0, turbo ? 'rgba(255, 229, 130, 0.36)' : 'rgba(240, 185, 73, 0.22)');
      beamGrad.addColorStop(1, 'rgba(240, 185, 73, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(-12, -18);
      ctx.lineTo(-34, -108);
      ctx.lineTo(34, -108);
      ctx.lineTo(12, -18);
      ctx.closePath();
      ctx.fill();

      // Cart shadow
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 28, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotating Spoked Brass Wheels
      ctx.fillStyle = '#1b212c';
      ctx.strokeStyle = '#d99b26';
      ctx.lineWidth = 2;
      for (const wx of [-19, 19]) {
        ctx.save();
        ctx.translate(wx, 3);
        ctx.rotate(wheelAngleRef.current);
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffe59e';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(5, 0);
        ctx.moveTo(0, -5);
        ctx.lineTo(0, 5);
        ctx.stroke();
        ctx.restore();
      }

      // Armored Minecart Hull
      ctx.fillStyle = turbo ? '#2c2314' : '#1b2333';
      ctx.strokeStyle = turbo ? '#ffe59e' : '#f0b949';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-24, -22);
      ctx.lineTo(24, -22);
      ctx.lineTo(18, 2);
      ctx.lineTo(-18, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing Relic Gem & Rider Visor inside cart
      ctx.fillStyle = turbo ? '#ffe59e' : '#5ee0a4';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(8, -22);
      ctx.lineTo(-8, -22);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f0b949';
      ctx.fillRect(-10, -13, 20, 4);

      ctx.restore();

      // 7. Sparks & Gem Particles
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life += dt;
        if (pt.life >= pt.maxLife) return false;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 260 * dt;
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

  const findLaneAtX = (px: number, py: number): number | null => {
    const { width, height } = sizeRef.current;
    if (py < 45 || py > height - 20) return null;
    const layout = getTrackLayout(width, height);
    const t = Math.max(0.15, Math.min(1, (py - layout.horizonY) / (layout.bottomY - layout.horizonY)));
    let bestLane = 0;
    let bestDist = Infinity;
    for (let i = 0; i < 4; i++) {
      const dist = Math.abs(px - layout.getLaneX(i, t));
      if (dist < bestDist) {
        bestDist = dist;
        bestLane = i;
      }
    }
    return bestDist < width * 0.2 ? bestLane : null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (propsRef.current.phase !== 'answering') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    swipeStartRef.current = { x, y, lane: activeLaneRef.current, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    hoveredLaneRef.current = propsRef.current.phase === 'answering' ? findLaneAtX(x, y) : null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sw = swipeStartRef.current;
    if (!sw || sw.pointerId !== e.pointerId) return;
    swipeStartRef.current = null;
    if (propsRef.current.phase !== 'answering') return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = x - sw.x;
    const dy = y - sw.y;

    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy)) {
      const nextLane = Math.max(0, Math.min(3, sw.lane + (dx > 0 ? 1 : -1)));
      if (nextLane !== activeLaneRef.current) {
        activeLaneRef.current = nextLane;
        soundEngine.playRailSwitch();
      }
      return;
    }

    const clickedLane = findLaneAtX(x, y);
    if (clickedLane !== null) {
      activeLaneRef.current = clickedLane;
      propsRef.current.onDashGate(KEYS[clickedLane]);
    }
  };

  return (
    <section
      aria-label="4-Lane Relic Dash"
      className="relative flex flex-col w-full h-full overflow-hidden bg-[#0e1116] text-[#f3efe6] select-none"
    >
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full">
        <img
          src={GAME_ART.dashRelicRails}
          alt="Underground relic rail canyon"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#0b0e15]/72 via-[#0d1119]/48 to-[#0a0d12]/88"
        />
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            hoveredLaneRef.current = null;
          }}
          className="relative z-10 block w-full h-full touch-none cursor-pointer"
        />

        {/* Top HUD */}
        <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-2.5 sm:px-4 pt-2 sm:pt-2.5 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-[#121722]/88 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5">
            <span className="font-display text-[11px] font-bold text-[#f0b949] whitespace-nowrap">
              Lv {level}
            </span>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-xs font-mono-num text-[#f0b949] font-semibold">
              <Zap className="w-3.5 h-3.5" />
              <span>
                {clearedCount}/{dashGoal}
              </span>
            </div>
            <span className="h-3.5 w-px bg-white/14" aria-hidden="true" />
            <div className="flex items-center gap-1" title={`Cart Hull ${hullLeft}/${maxHull}`}>
              {Array.from({ length: maxHull }).map((_, i) => (
                <ShieldAlert
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < hullLeft ? 'text-[#5ee0a4]' : 'text-white/18'
                  }`}
                />
              ))}
            </div>
            {streak >= 2 && (
              <>
                <span className="h-3.5 w-px bg-white/14 hidden sm:inline" aria-hidden="true" />
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono-num text-[#ffe59e]">
                  <Flame className="w-3 h-3 text-[#f0b949]" />
                  Turbo
                </span>
              </>
            )}
            <span className="hidden md:inline text-[11px] font-mono-num text-[#f3efe6]/65">
              Turn {turnNumber}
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
              aria-label="Pause Relic Dash"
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
                ? 'Tap gate A–D or swipe left/right'
                : selectedKey === correctKey
                  ? `Cleared Gate ${selectedKey} — next stretch`
                  : `Crashed at Gate ${selectedKey} — check note`}
            </span>
          </div>
        </footer>
      </div>
    </section>
  );
}
