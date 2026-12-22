import { QuizFolder, QuizPack } from '../types/game';
import { loadCustomPacks, saveCustomPacks } from './storage';

const DB_NAME = 'game_cafe_db';
const DB_VERSION = 1;
const STORE_FOLDERS = 'folders';
const STORE_QUIZZES = 'quizzes';
const STORE_META = 'meta';
const META_MIGRATED_KEY = 'localStorage_migrated_v1';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
          db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_QUIZZES)) {
          db.createObjectStore(STORE_QUIZZES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export interface StudioDbSnapshot {
  folders: QuizFolder[];
  customPacks: QuizPack[];
  usingIndexedDb: boolean;
}

export async function loadStudioFromDb(): Promise<StudioDbSnapshot> {
  const db = await openDb();
  if (!db) {
    return {
      folders: [],
      customPacks: loadCustomPacks(),
      usingIndexedDb: false,
    };
  }

  try {
    const tx = db.transaction([STORE_FOLDERS, STORE_QUIZZES, STORE_META], 'readonly');
    const [folders, quizzes, migratedFlag] = await Promise.all([
      reqToPromise(tx.objectStore(STORE_FOLDERS).getAll() as IDBRequest<QuizFolder[]>),
      reqToPromise(tx.objectStore(STORE_QUIZZES).getAll() as IDBRequest<QuizPack[]>),
      reqToPromise(
        tx.objectStore(STORE_META).get(META_MIGRATED_KEY) as IDBRequest<{ key: string; value: boolean } | undefined>
      ),
    ]);

    const sortedPacks = (quizzes ?? []).sort(
      (a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0)
    );

    if (!migratedFlag?.value) {
      const legacyPacks = loadCustomPacks();
      const existingIds = new Set(sortedPacks.map((p) => p.id));
      const toMigrate = legacyPacks.filter((p) => !existingIds.has(p.id));

      const wtx = db.transaction([STORE_QUIZZES, STORE_META], 'readwrite');
      const quizStore = wtx.objectStore(STORE_QUIZZES);
      const now = Date.now();
      for (const p of toMigrate) {
        const normalized: QuizPack = {
          ...p,
          folderId: p.folderId ?? null,
          createdAt: p.createdAt ?? now,
          updatedAt: p.updatedAt ?? now,
        };
        quizStore.put(normalized);
        sortedPacks.push(normalized);
      }
      wtx.objectStore(STORE_META).put({ key: META_MIGRATED_KEY, value: true });
      await txComplete(wtx);
    }

    return {
      folders: folders ?? [],
      customPacks: sortedPacks,
      usingIndexedDb: true,
    };
  } catch {
    return {
      folders: [],
      customPacks: loadCustomPacks(),
      usingIndexedDb: false,
    };
  }
}

export async function saveFolderToDb(folder: QuizFolder): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    tx.objectStore(STORE_FOLDERS).put(folder);
    await txComplete(tx);
    return true;
  } catch {
    return false;
  }
}

export async function saveFoldersToDb(folders: QuizFolder[]): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    const store = tx.objectStore(STORE_FOLDERS);
    for (const f of folders) store.put(f);
    await txComplete(tx);
    return true;
  } catch {
    return false;
  }
}

export async function deleteFoldersFromDb(folderIds: string[]): Promise<boolean> {
  if (folderIds.length === 0) return true;
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    const store = tx.objectStore(STORE_FOLDERS);
    for (const id of folderIds) store.delete(id);
    await txComplete(tx);
    return true;
  } catch {
    return false;
  }
}

export async function saveQuizToDb(pack: QuizPack): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_QUIZZES, 'readwrite');
    tx.objectStore(STORE_QUIZZES).put(pack);
    await txComplete(tx);
    return true;
  } catch {
    return false;
  }
}

export async function saveQuizzesToDb(packs: QuizPack[]): Promise<boolean> {
  const db = await openDb();
  if (!db) {
    saveCustomPacks(packs);
    return false;
  }
  try {
    const tx = db.transaction(STORE_QUIZZES, 'readwrite');
    const store = tx.objectStore(STORE_QUIZZES);
    for (const p of packs) store.put(p);
    await txComplete(tx);
    return true;
  } catch {
    saveCustomPacks(packs);
    return false;
  }
}

export async function deleteQuizzesFromDb(packIds: string[]): Promise<boolean> {
  if (packIds.length === 0) return true;
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_QUIZZES, 'readwrite');
    const store = tx.objectStore(STORE_QUIZZES);
    for (const id of packIds) store.delete(id);
    await txComplete(tx);
    return true;
  } catch {
    return false;
  }
}

export async function replaceStudioInDb(
  folders: QuizFolder[],
  customPacks: QuizPack[]
): Promise<boolean> {
  const db = await openDb();
  if (!db) {
    saveCustomPacks(customPacks);
    return false;
  }
  try {
    const tx = db.transaction([STORE_FOLDERS, STORE_QUIZZES, STORE_META], 'readwrite');
    const folderStore = tx.objectStore(STORE_FOLDERS);
    const quizStore = tx.objectStore(STORE_QUIZZES);
    folderStore.clear();
    quizStore.clear();
    for (const f of folders) folderStore.put(f);
    for (const p of customPacks) quizStore.put(p);
    tx.objectStore(STORE_META).put({ key: META_MIGRATED_KEY, value: true });
    await txComplete(tx);
    return true;
  } catch {
    saveCustomPacks(customPacks);
    return false;
  }
}
