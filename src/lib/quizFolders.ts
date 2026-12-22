import {
  FullBackupPayload,
  GameMode,
  PlayerProgress,
  QuizFolder,
  QuizPack,
} from '../types/game';
import { DEFAULT_PROGRESS, sanitizeProgressRecord, sanitizeQuizPackRecord } from './storage';

const MAX_FOLDER_NAME_LEN = 80;
const MAX_TREE_DEPTH = 64;

export function sanitizeFolderName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_FOLDER_NAME_LEN);
}

export function getChildFolders(
  folders: QuizFolder[],
  parentId: string | null
): QuizFolder[] {
  const target = parentId ?? null;
  return folders
    .filter((f) => (f.parentId ?? null) === target)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * Returns the ordered ancestor chain from root down to `folderId`.
 * Guards against corrupted cycles and excessive depth.
 */
export function getFolderBreadcrumb(
  folders: QuizFolder[],
  folderId: string | null | undefined
): QuizFolder[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: QuizFolder[] = [];
  const visited = new Set<string>();
  let currId: string | null | undefined = folderId;

  while (currId && !visited.has(currId) && chain.length < MAX_TREE_DEPTH) {
    visited.add(currId);
    const node = byId.get(currId);
    if (!node) break;
    chain.unshift(node);
    currId = node.parentId;
  }

  return chain;
}

export function formatFolderPath(
  folders: QuizFolder[],
  folderId: string | null | undefined,
  separator = ' / '
): string {
  const crumbs = getFolderBreadcrumb(folders, folderId);
  if (crumbs.length === 0) return 'All Folders (Root)';
  return crumbs.map((c) => c.name).join(separator);
}

/**
 * Collects `folderId` plus all recursive descendant folder IDs safely.
 */
export function getFolderSubtreeIds(
  folders: QuizFolder[],
  folderId: string
): Set<string> {
  const childrenByParent = new Map<string | null, string[]>();
  for (const f of folders) {
    const p = f.parentId ?? null;
    const list = childrenByParent.get(p) ?? [];
    list.push(f.id);
    childrenByParent.set(p, list);
  }

  const result = new Set<string>();
  const stack: string[] = [folderId];
  while (stack.length > 0 && result.size < 10000) {
    const current = stack.pop()!;
    if (result.has(current)) continue;
    result.add(current);
    const kids = childrenByParent.get(current);
    if (kids) {
      for (const kidId of kids) {
        if (!result.has(kidId)) stack.push(kidId);
      }
    }
  }
  return result;
}

export function wouldCreateFolderCycle(
  folders: QuizFolder[],
  folderId: string,
  targetParentId: string | null
): boolean {
  if (!targetParentId) return false;
  if (folderId === targetParentId) return true;
  const subtree = getFolderSubtreeIds(folders, folderId);
  return subtree.has(targetParentId);
}

export function getPackCountInFolder(
  packs: QuizPack[],
  folders: QuizFolder[],
  folderId: string | null,
  recursive = true
): number {
  if (folderId === null) {
    return recursive
      ? packs.length
      : packs.filter((p) => !p.folderId).length;
  }
  if (!recursive) {
    return packs.filter((p) => p.folderId === folderId).length;
  }
  const subtree = getFolderSubtreeIds(folders, folderId);
  return packs.filter((p) => p.folderId && subtree.has(p.folderId)).length;
}

export function createFolderRecord(
  name: string,
  parentId: string | null,
  existingFolders: QuizFolder[] = [],
  now = Date.now()
): { folder?: QuizFolder; error?: string } {
  const cleanName = sanitizeFolderName(name);
  if (!cleanName) {
    return { error: 'Enter a folder name.' };
  }
  const normalizedParent = parentId ?? null;
  if (normalizedParent && !existingFolders.some((f) => f.id === normalizedParent)) {
    return { error: 'Parent folder no longer exists.' };
  }
  const duplicate = existingFolders.some(
    (f) =>
      (f.parentId ?? null) === normalizedParent &&
      f.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) {
    return { error: `A folder named "${cleanName}" already exists here.` };
  }
  const rand = Math.random().toString(36).slice(2, 8);
  return {
    folder: {
      id: `folder-${now}-${rand}`,
      name: cleanName,
      parentId: normalizedParent,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function renameFolderRecord(
  folders: QuizFolder[],
  folderId: string,
  newName: string,
  now = Date.now()
): { folders: QuizFolder[]; error?: string } {
  const cleanName = sanitizeFolderName(newName);
  if (!cleanName) return { folders, error: 'Enter a valid folder name.' };
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { folders, error: 'Folder not found.' };
  const duplicate = folders.some(
    (f) =>
      f.id !== folderId &&
      (f.parentId ?? null) === (target.parentId ?? null) &&
      f.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) {
    return { folders, error: `A folder named "${cleanName}" already exists here.` };
  }
  return {
    folders: folders.map((f) =>
      f.id === folderId ? { ...f, name: cleanName, updatedAt: now } : f
    ),
  };
}

export function moveFolderRecord(
  folders: QuizFolder[],
  folderId: string,
  targetParentId: string | null,
  now = Date.now()
): { folders: QuizFolder[]; error?: string } {
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { folders, error: 'Folder not found.' };
  const normalizedParent = targetParentId ?? null;
  if (normalizedParent && !folders.some((f) => f.id === normalizedParent)) {
    return { folders, error: 'Destination folder not found.' };
  }
  if (wouldCreateFolderCycle(folders, folderId, normalizedParent)) {
    return { folders, error: 'Cannot move a folder inside itself or its subfolder.' };
  }
  return {
    folders: folders.map((f) =>
      f.id === folderId ? { ...f, parentId: normalizedParent, updatedAt: now } : f
    ),
  };
}

export function deleteFolderCascade(
  folders: QuizFolder[],
  packs: QuizPack[],
  folderId: string,
  mode: 'move-to-parent' | 'delete-all' = 'move-to-parent'
): {
  folders: QuizFolder[];
  packs: QuizPack[];
  removedFolderIds: string[];
  removedPackIds: string[];
} {
  const target = folders.find((f) => f.id === folderId);
  if (!target) {
    return { folders, packs, removedFolderIds: [], removedPackIds: [] };
  }

  if (mode === 'move-to-parent') {
    const parentId = target.parentId ?? null;
    return {
      folders: folders
        .filter((f) => f.id !== folderId)
        .map((f) => (f.parentId === folderId ? { ...f, parentId } : f)),
      packs: packs.map((p) => (p.folderId === folderId ? { ...p, folderId: parentId } : p)),
      removedFolderIds: [folderId],
      removedPackIds: [],
    };
  }

  const subtree = getFolderSubtreeIds(folders, folderId);
  const removedPackIds = packs
    .filter((p) => p.folderId && subtree.has(p.folderId))
    .map((p) => p.id);
  const removedPackSet = new Set(removedPackIds);

  return {
    folders: folders.filter((f) => !subtree.has(f.id)),
    packs: packs.filter((p) => !removedPackSet.has(p.id)),
    removedFolderIds: Array.from(subtree),
    removedPackIds,
  };
}

export function buildFullBackupPayload(
  progress: PlayerProgress,
  folders: QuizFolder[],
  customPacks: QuizPack[]
): FullBackupPayload {
  return {
    format: 'game-cafe-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: sanitizeProgressRecord(progress),
    folders: folders.map((f) => ({
      id: f.id,
      name: f.name,
      parentId: f.parentId ?? null,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
    })),
    customPacks: customPacks.filter((p) => p.source !== 'builtin'),
  };
}

export function parseFullBackupPayload(
  rawText: string
): { backup?: FullBackupPayload; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    return { error: `Invalid backup JSON syntax: ${(err as Error).message}` };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'Expected a Game Cafe backup JSON object.' };
  }

  const obj = data as Record<string, unknown>;
  const hasBackupShape =
    obj.format === 'game-cafe-backup' ||
    Array.isArray(obj.folders) ||
    Array.isArray(obj.customPacks);

  if (!hasBackupShape) {
    return {
      error:
        'This file does not look like a Game Cafe full backup. To import a single quiz chapter, use Import JSON.',
    };
  }

  const rawFolders = Array.isArray(obj.folders) ? obj.folders : [];
  const validFolders: QuizFolder[] = [];
  const seenFolderIds = new Set<string>();
  const now = Date.now();

  for (const item of rawFolders) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const id = typeof f.id === 'string' && f.id.trim() ? f.id.trim() : '';
    const name = typeof f.name === 'string' ? sanitizeFolderName(f.name) : '';
    if (!id || !name || seenFolderIds.has(id)) continue;
    seenFolderIds.add(id);
    const parentId =
      typeof f.parentId === 'string' && f.parentId.trim() && f.parentId.trim() !== id
        ? f.parentId.trim()
        : null;
    validFolders.push({
      id,
      name,
      parentId,
      createdAt: Number.isFinite(Number(f.createdAt)) ? Number(f.createdAt) : now,
      updatedAt: Number.isFinite(Number(f.updatedAt)) ? Number(f.updatedAt) : now,
    });
  }

  // Detach dangling parentIds & break any cycles from hand-edited JSON
  const cleanedFolders = validFolders.map((f) => ({
    ...f,
    parentId: f.parentId && seenFolderIds.has(f.parentId) ? f.parentId : null,
  }));
  for (const f of cleanedFolders) {
    if (f.parentId && wouldCreateFolderCycle(cleanedFolders, f.id, f.parentId)) {
      f.parentId = null;
    }
  }

  const rawPacks = Array.isArray(obj.customPacks) ? obj.customPacks : [];
  const validPacks: QuizPack[] = [];
  const seenPackIds = new Set<string>();
  for (const item of rawPacks) {
    const pack = sanitizeQuizPackRecord(item);
    if (!pack || seenPackIds.has(pack.id)) continue;
    seenPackIds.add(pack.id);
    validPacks.push({
      ...pack,
      folderId: pack.folderId && seenFolderIds.has(pack.folderId) ? pack.folderId : null,
    });
  }

  const progress =
    obj.progress && typeof obj.progress === 'object'
      ? sanitizeProgressRecord(obj.progress)
      : DEFAULT_PROGRESS;

  return {
    backup: {
      format: 'game-cafe-backup',
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      progress,
      folders: cleanedFolders,
      customPacks: validPacks,
    },
  };
}

function mergeProgress(base: PlayerProgress, incoming: PlayerProgress): PlayerProgress {
  const clearedBossIds = Array.from(new Set([...base.clearedBossIds, ...incoming.clearedBossIds]));
  const masteredModes = Array.from(
    new Set([...(base.masteredModes ?? []), ...(incoming.masteredModes ?? [])])
  ) as GameMode[];

  const unlockedLevelByMode: Partial<Record<GameMode, number>> = {
    ...(base.unlockedLevelByMode ?? {}),
  };
  for (const [k, v] of Object.entries(incoming.unlockedLevelByMode ?? {})) {
    const mode = k as GameMode;
    unlockedLevelByMode[mode] = Math.max(unlockedLevelByMode[mode] ?? 1, Number(v) || 1);
  }

  const questionsClearedByMode: Partial<Record<GameMode, number>> = {
    ...(base.questionsClearedByMode ?? {}),
  };
  for (const [k, v] of Object.entries(incoming.questionsClearedByMode ?? {})) {
    const mode = k as GameMode;
    questionsClearedByMode[mode] = Math.max(questionsClearedByMode[mode] ?? 0, Number(v) || 0);
  }

  const levelStarsByMode: Partial<Record<GameMode, Record<number, number>>> = {
    ...(base.levelStarsByMode ?? {}),
  };
  for (const [k, mapVal] of Object.entries(incoming.levelStarsByMode ?? {})) {
    const mode = k as GameMode;
    const prevMap = { ...(levelStarsByMode[mode] ?? {}) };
    if (mapVal && typeof mapVal === 'object') {
      for (const [lv, stars] of Object.entries(mapVal)) {
        const lvNum = Number(lv);
        prevMap[lvNum] = Math.max(prevMap[lvNum] ?? 0, Number(stars) || 0);
      }
    }
    levelStarsByMode[mode] = prevMap;
  }

  return {
    clearedBossIds,
    bestScore: Math.max(base.bestScore, incoming.bestScore),
    bestStreak: Math.max(base.bestStreak, incoming.bestStreak),
    totalVictories: Math.max(base.totalVictories, incoming.totalVictories),
    rangeBestScore: Math.max(base.rangeBestScore ?? 0, incoming.rangeBestScore ?? 0),
    vaultBestScore: Math.max(base.vaultBestScore ?? 0, incoming.vaultBestScore ?? 0),
    defuseBestScore: Math.max(base.defuseBestScore ?? 0, incoming.defuseBestScore ?? 0),
    forgeBestScore: Math.max(base.forgeBestScore ?? 0, incoming.forgeBestScore ?? 0),
    snakesBestScore: Math.max(base.snakesBestScore ?? 0, incoming.snakesBestScore ?? 0),
    brewBestScore: Math.max(base.brewBestScore ?? 0, incoming.brewBestScore ?? 0),
    sliceBestScore: Math.max(base.sliceBestScore ?? 0, incoming.sliceBestScore ?? 0),
    dashBestScore: Math.max(base.dashBestScore ?? 0, incoming.dashBestScore ?? 0),
    siegeBestScore: Math.max(base.siegeBestScore ?? 0, incoming.siegeBestScore ?? 0),
    unlockedLevelByMode,
    levelStarsByMode,
    masteredModes,
    questionsClearedByMode,
    selectedHeroId: base.selectedHeroId || incoming.selectedHeroId || 'kael',
    dailyStreak: Math.max(base.dailyStreak ?? 0, incoming.dailyStreak ?? 0),
    lastPlayedDate:
      (base.lastPlayedDate ?? '') >= (incoming.lastPlayedDate ?? '')
        ? base.lastPlayedDate ?? ''
        : incoming.lastPlayedDate ?? '',
    dailyCompletedDate:
      (base.dailyCompletedDate ?? '') >= (incoming.dailyCompletedDate ?? '')
        ? base.dailyCompletedDate ?? ''
        : incoming.dailyCompletedDate ?? '',
    muted: base.muted,
  };
}

export function mergeBackupData(
  current: { progress: PlayerProgress; folders: QuizFolder[]; customPacks: QuizPack[] },
  incoming: FullBackupPayload
): { progress: PlayerProgress; folders: QuizFolder[]; customPacks: QuizPack[] } {
  const folderMap = new Map<string, QuizFolder>();
  for (const f of current.folders) folderMap.set(f.id, f);
  for (const f of incoming.folders) {
    const existing = folderMap.get(f.id);
    if (!existing || f.updatedAt > existing.updatedAt) {
      folderMap.set(f.id, f);
    }
  }
  const mergedFolders = Array.from(folderMap.values());

  const packMap = new Map<string, QuizPack>();
  for (const p of current.customPacks) packMap.set(p.id, p);
  for (const p of incoming.customPacks) {
    const existing = packMap.get(p.id);
    if (!existing || (p.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      packMap.set(p.id, p);
    }
  }

  return {
    progress: mergeProgress(current.progress, incoming.progress),
    folders: mergedFolders,
    customPacks: Array.from(packMap.values()),
  };
}
