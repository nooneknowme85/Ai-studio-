import {
  BoardLink,
  BoardSpecialTile,
  SnakesBoardConfig,
  SurpriseTileState,
} from '../types/game';

export const SNAKES_BOARD_SIZE = 6;
export const SNAKES_TOTAL_TILES = 36;

export interface TileCoords {
  tile: number;
  rowFromBottom: number;
  col: number;
  /** Normalized 0..1 center X on the board */
  nx: number;
  /** Normalized 0..1 center Y on the board (0 top, 1 bottom) */
  ny: number;
}

export function getTileCoords(tile: number, size = SNAKES_BOARD_SIZE): TileCoords {
  const clamped = Math.max(1, Math.min(size * size, tile));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / size);
  const offsetInRow = zeroBased % size;
  const col = rowFromBottom % 2 === 0 ? offsetInRow : size - 1 - offsetInRow;
  const rowFromTop = size - 1 - rowFromBottom;

  return {
    tile: clamped,
    rowFromBottom,
    col,
    nx: (col + 0.5) / size,
    ny: (rowFromTop + 0.5) / size,
  };
}

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a fresh, non-overlapping 6x6, 8x8, or 10x10 Snake & Ladder board every match.
 * - Ladders & Snakes scale cleanly to the board size
 * - Surprise Fate tiles (morph into a ladder on correct answer or a snake on wrong answer)
 * - Boost (+3) and Frost Freeze traps added for level 4+ (8x8 and 10x10 boards)
 */
export function generateSnakesBoard(size: 6 | 8 | 10 = 6, difficultyLevel = 1): SnakesBoardConfig {
  const totalTiles = size * size;
  const occupied = new Set<number>([1, totalTiles]);
  const links: BoardLink[] = [];

  const ladderCount = size === 6 ? 4 : size === 8 ? 5 : 7;
  const extraSnakes = difficultyLevel >= 12 ? 3 : difficultyLevel >= 10 ? 2 : difficultyLevel >= 7 ? 1 : 0;
  const snakeCount = (size === 6 ? 4 : size === 8 ? 5 : 7) + extraSnakes;

  for (let idx = 0; idx < ladderCount; idx++) {
    const bandStart = Math.max(2, Math.floor(((idx + 0.1) / ladderCount) * (totalTiles * 0.72)));
    const bandEnd = Math.min(totalTiles - size - 2, bandStart + Math.max(4, Math.floor(totalTiles * 0.14)));
    for (let attempt = 0; attempt < 60; attempt++) {
      const from = randomInt(bandStart, Math.max(bandStart, bandEnd));
      const minJump = size + 1;
      const maxJump = Math.max(minJump + 3, Math.floor(totalTiles * 0.3));
      const to = Math.min(totalTiles - 1, from + randomInt(minJump, maxJump));
      if (occupied.has(from) || occupied.has(to) || to <= from + size - 1) continue;
      const fromRow = getTileCoords(from, size).rowFromBottom;
      const toRow = getTileCoords(to, size).rowFromBottom;
      if (toRow <= fromRow) continue;
      occupied.add(from);
      occupied.add(to);
      links.push({ id: `ladder-${idx + 1}`, kind: 'ladder', from, to, variant: 'normal' });
      break;
    }
  }

  for (let idx = 0; idx < snakeCount; idx++) {
    const bandEnd = Math.min(totalTiles - 1, Math.floor(((idx + 1) / snakeCount) * (totalTiles * 0.78) + totalTiles * 0.18));
    const bandStart = Math.max(size + 2, bandEnd - Math.max(5, Math.floor(totalTiles * 0.15)));
    for (let attempt = 0; attempt < 60; attempt++) {
      const from = randomInt(bandStart, Math.max(bandStart, bandEnd));
      const minDrop = size + 1;
      const maxDrop = Math.max(minDrop + 3, Math.floor(totalTiles * 0.32));
      const to = Math.max(2, from - randomInt(minDrop, maxDrop));
      if (occupied.has(from) || occupied.has(to) || from <= to + size - 1) continue;
      const fromRow = getTileCoords(from, size).rowFromBottom;
      const toRow = getTileCoords(to, size).rowFromBottom;
      if (fromRow <= toRow) continue;
      occupied.add(from);
      occupied.add(to);
      links.push({ id: `snake-${idx + 1}`, kind: 'snake', from, to, variant: 'normal' });
      break;
    }
  }

  // Surprise Fate tiles distributed evenly across middle rows
  const surpriseCount = size === 6 ? 4 : size === 8 ? 5 : 6;
  const surprises: SurpriseTileState[] = [];
  for (let sIdx = 0; sIdx < surpriseCount; sIdx++) {
    const minT = Math.max(size + 1, Math.floor(((sIdx + 0.15) / surpriseCount) * (totalTiles - size * 2) + size));
    const maxT = Math.min(totalTiles - size, Math.floor(((sIdx + 0.9) / surpriseCount) * (totalTiles - size * 2) + size));
    const candidates = shuffle(
      Array.from({ length: Math.max(1, maxT - minT + 1) }, (_, i) => minT + i).filter(
        (t) => !occupied.has(t)
      )
    );
    if (candidates.length > 0) {
      const tile = candidates[0];
      occupied.add(tile);
      surprises.push({ tile, status: 'unopened' });
    }
  }

  // Special Boost & Freeze tiles on larger 8x8 and 10x10 boards
  const specialTiles: BoardSpecialTile[] = [];
  if (size >= 8) {
    const freeTiles = shuffle(
      Array.from({ length: totalTiles - 4 }, (_, i) => i + 3).filter((t) => !occupied.has(t))
    );
    const boostCount = size === 8 ? 2 : 3;
    const freezeCount = size === 8 ? 2 : 3;
    for (let i = 0; i < boostCount && freeTiles.length > 0; i++) {
      const tile = freeTiles.pop()!;
      occupied.add(tile);
      specialTiles.push({ tile, kind: 'boost', triggered: false });
    }
    for (let i = 0; i < freezeCount && freeTiles.length > 0; i++) {
      const tile = freeTiles.pop()!;
      occupied.add(tile);
      specialTiles.push({ tile, kind: 'freeze', triggered: false });
    }
  }

  return {
    size,
    totalTiles,
    links,
    surprises,
    specialTiles,
  };
}

/**
 * Picks a clean target tile when a Surprise Gate morphs into a Golden Ladder or Shadow Snake.
 */
export function pickSurpriseTarget(
  board: SnakesBoardConfig,
  surpriseTile: number,
  outcome: 'ladder' | 'snake'
): number {
  const usedStarts = new Set<number>([
    1,
    board.totalTiles,
    ...board.links.map((l) => l.from),
    ...board.surprises.map((s) => s.tile),
  ]);

  const baseJump = board.size + 2;
  if (outcome === 'ladder') {
    const preferredOffsets = [baseJump + 2, baseJump + 1, baseJump + 3, baseJump, baseJump + 4];
    for (const off of preferredOffsets) {
      const candidate = Math.min(board.totalTiles - 1, surpriseTile + off);
      if (candidate > surpriseTile && !usedStarts.has(candidate)) {
        return candidate;
      }
    }
    return Math.min(board.totalTiles - 1, surpriseTile + board.size);
  } else {
    const preferredOffsets = [baseJump + 2, baseJump + 1, baseJump + 3, baseJump];
    for (const off of preferredOffsets) {
      const candidate = Math.max(2, surpriseTile - off);
      if (candidate < surpriseTile && !usedStarts.has(candidate)) {
        return candidate;
      }
    }
    return Math.max(2, surpriseTile - board.size);
  }
}

export interface NormalizedPoint {
  nx: number;
  ny: number;
}

/**
 * Evaluates a point t in [0, 1] along the cubic Bezier S-curve shared between
 * the SVG snake renderer and token slide animation.
 */
export function getSnakeControlPoints(
  fromNx: number,
  fromNy: number,
  toNx: number,
  toNy: number,
  curveBias = 1
): { c1x: number; c1y: number; c2x: number; c2y: number } {
  const dx = toNx - fromNx;
  const dy = toNy - fromNy;
  const dist = Math.hypot(dx, dy) || 1;
  const px = (-dy / dist) * curveBias;
  const py = (dx / dist) * curveBias;
  const amp = Math.min(0.16, Math.max(0.075, dist * 0.24));
  return {
    c1x: fromNx + dx * 0.32 + px * amp,
    c1y: fromNy + dy * 0.32 + py * amp,
    c2x: fromNx + dx * 0.68 - px * amp,
    c2y: fromNy + dy * 0.68 - py * amp,
  };
}

export function sampleSnakeCurvePoint(
  fromNx: number,
  fromNy: number,
  toNx: number,
  toNy: number,
  t: number,
  curveBias = 1
): NormalizedPoint {
  const u = Math.max(0, Math.min(1, t));
  const inv = 1 - u;
  const { c1x, c1y, c2x, c2y } = getSnakeControlPoints(fromNx, fromNy, toNx, toNy, curveBias);
  return {
    nx:
      inv * inv * inv * fromNx +
      3 * inv * inv * u * c1x +
      3 * inv * u * u * c2x +
      u * u * u * toNx,
    ny:
      inv * inv * inv * fromNy +
      3 * inv * inv * u * c1y +
      3 * inv * u * u * c2y +
      u * u * u * toNy,
  };
}

export function sampleLadderPoint(
  fromNx: number,
  fromNy: number,
  toNx: number,
  toNy: number,
  t: number
): NormalizedPoint {
  const u = Math.max(0, Math.min(1, t));
  return {
    nx: fromNx + (toNx - fromNx) * u,
    ny: fromNy + (toNy - fromNy) * u,
  };
}

export function sampleTileHopPoint(
  fromTile: number,
  toTile: number,
  t: number,
  boardSize = SNAKES_BOARD_SIZE
): NormalizedPoint & { hopLift: number } {
  const u = Math.max(0, Math.min(1, t));
  const a = getTileCoords(fromTile, boardSize);
  const b = getTileCoords(toTile, boardSize);
  const smooth = u * u * (3 - 2 * u);
  return {
    nx: a.nx + (b.nx - a.nx) * smooth,
    ny: a.ny + (b.ny - a.ny) * smooth,
    hopLift: Math.sin(u * Math.PI),
  };
}

