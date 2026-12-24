export interface Vec2 {
  x: number;
  y: number;
}

export interface VerticalBounds {
  width: number;
  height: number;
  leftWall: number;
  rightWall: number;
  topBound: number;
  groundY: number;
  anchorX: number;
  anchorY: number;
  orbR: number;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  bounced: boolean;
}

/**
 * Use vertical ball-pop layout on phone-sized / narrow portrait containers.
 */
export function isVerticalRangeLayout(width: number, height: number): boolean {
  return width < 640 || (width < 760 && height > width * 1.15);
}

/**
 * Computes a normalized upward launch direction for vertical ball-pop mode.
 * Supports BOTH intuitive gestures:
 * - Pulling BELOW anchorY acts like a classic slingshot (shoots opposite the pull).
 * - Aiming ABOVE anchorY acts like a bubble-shooter (aims directly toward the finger).
 */
export function computeVerticalAimDir(
  pointerX: number,
  pointerY: number,
  anchorX: number,
  anchorY: number,
  minUpComponent = 0.24
): { dirX: number; dirY: number; dist: number; isSlingshotPull: boolean } {
  const dx = pointerX - anchorX;
  const dy = pointerY - anchorY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) {
    return { dirX: 0, dirY: -1, dist: 0, isSlingshotPull: false };
  }

  const isSlingshotPull = dy >= 0;
  let aimX = isSlingshotPull ? -dx : dx;
  let aimY = isSlingshotPull ? -dy : dy;

  // Always shoot upward (clamp horizontal extreme angles so the ball never goes flat sideways)
  if (aimY > -minUpComponent * Math.hypot(aimX, aimY)) {
    const mag = Math.max(1, Math.hypot(aimX, aimY));
    const signX = aimX === 0 ? 1 : Math.sign(aimX);
    aimY = -minUpComponent * mag;
    aimX = signX * Math.sqrt(Math.max(0, mag * mag - aimY * aimY));
  }

  const len = Math.max(1e-6, Math.hypot(aimX, aimY));
  return {
    dirX: aimX / len,
    dirY: aimY / len,
    dist,
    isSlingshotPull,
  };
}

/**
 * Traces a vertical ball-pop path with crisp left/right side-wall ricochet bounces
 * and optional wind curve (Lv 6+).
 */
export function traceVerticalBallPopPath(
  bounds: VerticalBounds,
  startX: number,
  startY: number,
  vx0: number,
  vy0: number,
  windAx: number,
  stepDt = 0.018,
  maxSteps = 80
): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [];
  let x = startX;
  let y = startY;
  let vx = vx0;
  let vy = vy0;
  let bounced = false;
  const minX = bounds.leftWall + bounds.orbR;
  const maxX = bounds.rightWall - bounds.orbR;

  for (let i = 0; i < maxSteps; i++) {
    vx += windAx * stepDt;
    x += vx * stepDt;
    y += vy * stepDt;

    if (x < minX) {
      x = minX + (minX - x);
      vx = Math.abs(vx);
      bounced = true;
    } else if (x > maxX) {
      x = maxX - (x - maxX);
      vx = -Math.abs(vx);
      bounced = true;
    }

    points.push({ x, y, bounced });
    if (y <= bounds.topBound || y >= bounds.groundY) {
      break;
    }
  }

  return points;
}
