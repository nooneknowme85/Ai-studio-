export const ASSET_PRELOAD_STORAGE_KEY = 'game_cafe_assets_ready_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function shouldShowFirstVisitPreloader(
  storage: StorageLike | null | undefined,
  search = ''
): boolean {
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('autostart') === '1') {
      return false;
    }
  }
  if (!storage) {
    return false;
  }
  try {
    return storage.getItem(ASSET_PRELOAD_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markFirstVisitAssetsReady(
  storage: StorageLike | null | undefined
): void {
  if (!storage) return;
  try {
    storage.setItem(ASSET_PRELOAD_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function computeAssetProgress(completed: number, total: number): number {
  if (total <= 0) return 100;
  const clamped = Math.max(0, Math.min(completed, total));
  return Math.round((clamped / total) * 100);
}

export function getPreloadStageLabel(
  completed: number,
  total: number,
  imageCount: number
): string {
  if (total <= 0 || completed >= total) {
    return 'All assets ready';
  }
  if (completed < imageCount) {
    return 'Downloading game artwork...';
  }
  return 'Caching chapter library...';
}
