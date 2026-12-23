import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_PRELOAD_STORAGE_KEY,
  computeAssetProgress,
  getPreloadStageLabel,
  markFirstVisitAssetsReady,
  shouldShowFirstVisitPreloader,
} from './assetPreloader.ts';

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

test('shouldShowFirstVisitPreloader returns true only on first visit', () => {
  const fresh = makeStorage();
  assert.equal(shouldShowFirstVisitPreloader(fresh, ''), true);

  markFirstVisitAssetsReady(fresh);
  assert.equal(fresh.getItem(ASSET_PRELOAD_STORAGE_KEY), '1');
  assert.equal(shouldShowFirstVisitPreloader(fresh, ''), false);
});

test('shouldShowFirstVisitPreloader skips when autostart=1 or storage unavailable', () => {
  const fresh = makeStorage();
  assert.equal(shouldShowFirstVisitPreloader(fresh, '?autostart=1'), false);
  assert.equal(shouldShowFirstVisitPreloader(null, ''), false);
});

test('computeAssetProgress clamps cleanly between 0 and 100', () => {
  assert.equal(computeAssetProgress(0, 15), 0);
  assert.equal(computeAssetProgress(8, 16), 50);
  assert.equal(computeAssetProgress(20, 15), 100);
  assert.equal(computeAssetProgress(0, 0), 100);
});

test('getPreloadStageLabel transitions from artwork to chapters to ready', () => {
  assert.equal(getPreloadStageLabel(0, 15, 13), 'Downloading game artwork...');
  assert.equal(getPreloadStageLabel(12, 15, 13), 'Downloading game artwork...');
  assert.equal(getPreloadStageLabel(13, 15, 13), 'Caching chapter library...');
  assert.equal(getPreloadStageLabel(15, 15, 13), 'All assets ready');
});
