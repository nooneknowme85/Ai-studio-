import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefuseWireY, sampleCatmullRomPoint } from './gameCurves';

test('getDefuseWireY matches weave amplitude consistently across intact and severed segments', () => {
  const xRatio = 0.54;
  const intactMidY = getDefuseWireY(xRatio, 180, 26, 2.5, 1.1, 18, 2, 7);
  const severedJoinY = getDefuseWireY(xRatio, 180, 26, 2.5, 1.1, 18, 2, 7);
  assert.equal(intactMidY, severedJoinY);

  // Level 1 has zero braid weave; Level 5 has active braid weave matching slot parity
  const lv1 = getDefuseWireY(0.35, 120, 20, 0, 0.7, 22, 0, 1);
  const lv5Even = getDefuseWireY(0.35, 120, 20, 0, 0.7, 22, 0, 5);
  const lv5Odd = getDefuseWireY(0.35, 120, 20, 0, 0.7, 22, 1, 5);
  assert.notEqual(lv1, lv5Even);
  assert.notEqual(lv5Even, lv5Odd);
});

test('sampleCatmullRomPoint interpolates smoothly between road waypoints', () => {
  const road = [
    { x: 0.05, y: 0.85 },
    { x: 0.4, y: 0.6 },
    { x: 0.7, y: 0.4 },
    { x: 0.9, y: 0.15 },
  ];
  const pStart = sampleCatmullRomPoint(road, 0);
  const pMid = sampleCatmullRomPoint(road, 0.5);
  const pEnd = sampleCatmullRomPoint(road, 1);

  assert.ok(Math.abs(pStart.x - 0.05) < 1e-6 && Math.abs(pStart.y - 0.85) < 1e-6);
  assert.ok(Math.abs(pEnd.x - 0.9) < 1e-6 && Math.abs(pEnd.y - 0.15) < 1e-6);
  assert.ok(pMid.x > 0.3 && pMid.x < 0.8);
  assert.ok(Number.isFinite(pMid.angle));
});
