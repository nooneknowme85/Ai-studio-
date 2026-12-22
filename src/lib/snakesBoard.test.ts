import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSnakesBoard,
  getTileCoords,
  pickSurpriseTarget,
  sampleLadderPoint,
  sampleSnakeCurvePoint,
  sampleTileHopPoint,
} from './snakesBoard';

test('getTileCoords zigzags rows correctly on 6x6 board', () => {
  const t1 = getTileCoords(1, 6);
  assert.equal(t1.rowFromBottom, 0);
  assert.equal(t1.col, 0);

  const t6 = getTileCoords(6, 6);
  assert.equal(t6.rowFromBottom, 0);
  assert.equal(t6.col, 5);

  const t7 = getTileCoords(7, 6);
  assert.equal(t7.rowFromBottom, 1);
  assert.equal(t7.col, 5);

  const t36 = getTileCoords(36, 6);
  assert.equal(t36.rowFromBottom, 5);
  assert.equal(t36.col, 0);
});

test('generateSnakesBoard builds valid non-overlapping boards for 6x6, 8x8, and 10x10', () => {
  for (const [size, lv] of [
    [6, 1],
    [8, 5],
    [10, 10],
  ] as const) {
    const board = generateSnakesBoard(size, lv);
    assert.equal(board.totalTiles, size * size);
    const seenEndpoints = new Set<number>();
    for (const link of board.links) {
      assert.ok(link.from > 1 && link.from < board.totalTiles);
      assert.ok(link.to > 1 && link.to < board.totalTiles);
      assert.ok(!seenEndpoints.has(link.from));
      assert.ok(!seenEndpoints.has(link.to));
      seenEndpoints.add(link.from);
      seenEndpoints.add(link.to);
      if (link.kind === 'ladder') assert.ok(link.to > link.from);
      else assert.ok(link.to < link.from);
    }
    for (const surprise of board.surprises) {
      assert.ok(!seenEndpoints.has(surprise.tile));
    }
  }
});

test('pickSurpriseTarget stays within board bounds and respects direction', () => {
  const board = generateSnakesBoard(6, 1);
  const sTile = board.surprises[0]?.tile ?? 15;
  const up = pickSurpriseTarget(board, sTile, 'ladder');
  const down = pickSurpriseTarget(board, sTile, 'snake');
  assert.ok(up > sTile && up < board.totalTiles);
  assert.ok(down < sTile && down >= 2);
});

test('sampleSnakeCurvePoint and sampleLadderPoint start and end exactly at endpoints', () => {
  const start = sampleSnakeCurvePoint(0.2, 0.3, 0.7, 0.8, 0);
  const mid = sampleSnakeCurvePoint(0.2, 0.3, 0.7, 0.8, 0.5);
  const end = sampleSnakeCurvePoint(0.2, 0.3, 0.7, 0.8, 1);
  assert.ok(Math.abs(start.nx - 0.2) < 1e-9 && Math.abs(start.ny - 0.3) < 1e-9);
  assert.ok(Math.abs(end.nx - 0.7) < 1e-9 && Math.abs(end.ny - 0.8) < 1e-9);
  assert.ok(mid.nx > 0.2 && mid.nx < 0.7);

  const lMid = sampleLadderPoint(0.1, 0.9, 0.5, 0.3, 0.5);
  assert.ok(Math.abs(lMid.nx - 0.3) < 1e-9 && Math.abs(lMid.ny - 0.6) < 1e-9);

  const hopMid = sampleTileHopPoint(1, 2, 0.5, 6);
  assert.ok(Math.abs(hopMid.hopLift - 1) < 1e-9);
});
