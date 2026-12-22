/**
 * Shared pure geometry & curve helpers for 2D canvas game modes.
 */

export function getDefuseWireY(
  xRatio: number,
  baseY: number,
  sag: number,
  time: number,
  phase: number,
  weaveAmp: number,
  slotIndex: number,
  level: number
): number {
  const catenary = Math.sin(xRatio * Math.PI) * sag;
  const microHum = Math.sin(xRatio * Math.PI * 3 + time * 4 + phase) * 3.5;
  const weaveDir = slotIndex % 2 === 0 ? 1 : -1;
  const braid =
    level >= 3
      ? Math.sin(xRatio * Math.PI * (level >= 8 ? 2 : 1.5) + phase * 0.7) * weaveAmp * weaveDir
      : 0;
  return baseY + catenary + microHum + braid;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Evaluates a smooth Catmull-Rom spline along waypoints for Citadel Siege.
 * Returns normalized position and forward tangent angle in radians.
 */
export function sampleCatmullRomPoint(
  points: ReadonlyArray<Point2D>,
  t: number
): { x: number; y: number; angle: number } {
  if (points.length === 0) return { x: 0, y: 0, angle: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, angle: 0 };

  const clamped = Math.max(0, Math.min(1, t));
  const segCount = points.length - 1;
  const scaled = clamped * segCount;
  const seg = Math.min(segCount - 1, Math.floor(scaled));
  const u = scaled - seg;

  const p0 = points[Math.max(0, seg - 1)];
  const p1 = points[seg];
  const p2 = points[seg + 1];
  const p3 = points[Math.min(points.length - 1, seg + 2)];

  const u2 = u * u;
  const u3 = u2 * u;

  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * u +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);

  const y =
    0.5 *
    (2 * p1.y +
      (-p0.y + p2.y) * u +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);

  const dx =
    0.5 *
    ((-p0.x + p2.x) +
      2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u +
      3 * (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u2);

  const dy =
    0.5 *
    ((-p0.y + p2.y) +
      2 * (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u +
      3 * (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u2);

  return { x, y, angle: Math.atan2(dy, dx) };
}
