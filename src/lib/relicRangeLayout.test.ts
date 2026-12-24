import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVerticalAimDir,
  isVerticalRangeLayout,
  traceVerticalBallPopPath,
} from './relicRangeLayout.ts';

test('isVerticalRangeLayout detects phones and portrait stages cleanly', () => {
  assert.equal(isVerticalRangeLayout(390, 264), true);
  assert.equal(isVerticalRangeLayout(420, 480), true);
  assert.equal(isVerticalRangeLayout(600, 700), true);
  assert.equal(isVerticalRangeLayout(820, 900), false);
  assert.equal(isVerticalRangeLayout(820, 640), false);
  assert.equal(isVerticalRangeLayout(1024, 720), false);
});

test('computeVerticalAimDir supports both slingshot pull-down and direct upward aim', () => {
  // Pull down-left -> launches up-right
  const pull = computeVerticalAimDir(140, 240, 195, 195);
  assert.equal(pull.isSlingshotPull, true);
  assert.ok(pull.dirX > 0.5);
  assert.ok(pull.dirY < -0.5);

  // Aim above-left -> launches up-left toward finger
  const direct = computeVerticalAimDir(120, 100, 195, 195);
  assert.equal(direct.isSlingshotPull, false);
  assert.ok(direct.dirX < -0.5);
  assert.ok(direct.dirY < -0.5);

  // Extreme flat sideways input still clamps upward
  const flat = computeVerticalAimDir(390, 194, 195, 195);
  assert.ok(flat.dirY <= -0.23);
  assert.ok(Math.abs(Math.hypot(flat.dirX, flat.dirY) - 1) < 1e-6);
});

test('traceVerticalBallPopPath ricochets cleanly off side walls', () => {
  const path = traceVerticalBallPopPath(
    {
      width: 390,
      height: 300,
      leftWall: 6,
      rightWall: 384,
      topBound: 20,
      groundY: 270,
      anchorX: 195,
      anchorY: 225,
      orbR: 12,
    },
    195,
    225,
    560,
    -380,
    0,
    0.02,
    50
  );
  assert.ok(path.length > 5);
  assert.equal(path.some((p) => p.bounced), true);
  assert.ok(path.every((p) => p.x >= 18 && p.x <= 372));
});
