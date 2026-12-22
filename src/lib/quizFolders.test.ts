import assert from 'node:assert/strict';
import test from 'node:test';
import { QuizFolder, QuizPack } from '../types/game';
import { DEFAULT_PROGRESS } from './storage';
import {
  buildFullBackupPayload,
  createFolderRecord,
  deleteFolderCascade,
  formatFolderPath,
  getFolderBreadcrumb,
  getPackCountInFolder,
  mergeBackupData,
  moveFolderRecord,
  parseFullBackupPayload,
  wouldCreateFolderCycle,
} from './quizFolders';

function makePack(id: string, title: string, folderId: string | null = null): QuizPack {
  return {
    id,
    title,
    description: `${title} description`,
    source: 'generated',
    folderId,
    createdAt: 1000,
    updatedAt: 1000,
    questions: [
      {
        id: `${id}-q1`,
        format: 'short',
        prompt: 'Sample question?',
        difficulty: 'easy',
        options: [
          { key: 'A', text: 'One' },
          { key: 'B', text: 'Two' },
          { key: 'C', text: 'Three' },
          { key: 'D', text: 'Four' },
        ],
        correctKey: 'A',
      },
    ],
  };
}

test('supports infinite nested folder creation and breadcrumb paths', () => {
  const root = createFolderRecord('Biology', null, [], 100).folder!;
  const sub1 = createFolderRecord('Class 11', root.id, [root], 101).folder!;
  const sub2 = createFolderRecord('Botany', sub1.id, [root, sub1], 102).folder!;
  const sub3 = createFolderRecord('Cell Division', sub2.id, [root, sub1, sub2], 103).folder!;
  const folders = [root, sub1, sub2, sub3];

  assert.equal(getFolderBreadcrumb(folders, sub3.id).length, 4);
  assert.equal(formatFolderPath(folders, sub3.id), 'Biology / Class 11 / Botany / Cell Division');

  const duplicate = createFolderRecord('botany', sub1.id, folders, 104);
  assert.ok(duplicate.error);
});

test('prevents folder cycles when moving folders', () => {
  const a: QuizFolder = { id: 'a', name: 'A', parentId: null, createdAt: 1, updatedAt: 1 };
  const b: QuizFolder = { id: 'b', name: 'B', parentId: 'a', createdAt: 1, updatedAt: 1 };
  const c: QuizFolder = { id: 'c', name: 'C', parentId: 'b', createdAt: 1, updatedAt: 1 };
  const folders = [a, b, c];

  assert.equal(wouldCreateFolderCycle(folders, 'a', 'c'), true);
  assert.equal(wouldCreateFolderCycle(folders, 'a', 'a'), true);
  assert.equal(wouldCreateFolderCycle(folders, 'c', null), false);

  const badMove = moveFolderRecord(folders, 'a', 'c');
  assert.ok(badMove.error);
  const okMove = moveFolderRecord(folders, 'c', null);
  assert.equal(okMove.error, undefined);
  assert.equal(okMove.folders.find((f) => f.id === 'c')?.parentId, null);
});

test('recursive pack counts and folder deletion modes behave cleanly', () => {
  const root: QuizFolder = { id: 'r', name: 'Science', parentId: null, createdAt: 1, updatedAt: 1 };
  const child: QuizFolder = { id: 'ch', name: 'Physics', parentId: 'r', createdAt: 1, updatedAt: 1 };
  const folders = [root, child];
  const packs = [makePack('p1', 'Mix'), makePack('p2', 'Optics', 'ch'), makePack('p3', 'Lab', 'r')];

  assert.equal(getPackCountInFolder(packs, folders, 'r', false), 1);
  assert.equal(getPackCountInFolder(packs, folders, 'r', true), 2);
  assert.equal(getPackCountInFolder(packs, folders, null, true), 3);

  const kept = deleteFolderCascade(folders, packs, 'r', 'move-to-parent');
  assert.equal(kept.folders.find((f) => f.id === 'ch')?.parentId, null);
  assert.equal(kept.packs.find((p) => p.id === 'p3')?.folderId, null);
  assert.equal(kept.removedPackIds.length, 0);

  const wiped = deleteFolderCascade(folders, packs, 'r', 'delete-all');
  assert.equal(wiped.folders.length, 0);
  assert.deepEqual(wiped.packs.map((p) => p.id), ['p1']);
});

test('full backup round-trip sanitizes URLs, breaks cycles, and merges progress', () => {
  const f1: QuizFolder = { id: 'f1', name: 'NEET', parentId: null, createdAt: 1, updatedAt: 1 };
  const f2: QuizFolder = { id: 'f2', name: 'Mock Tests', parentId: 'f1', createdAt: 1, updatedAt: 2 };
  const p1 = makePack('gen-1', 'Mitosis Quiz', 'f2');
  const backup = buildFullBackupPayload(
    { ...DEFAULT_PROGRESS, bestScore: 500, dashBestScore: 250, siegeBestScore: 400 },
    [f1, f2],
    [p1]
  );

  const parsed = parseFullBackupPayload(JSON.stringify(backup));
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.backup?.folders.length, 2);
  assert.equal(parsed.backup?.customPacks.length, 1);
  assert.equal(parsed.backup?.customPacks[0].folderId, 'f2');

  // Cyclic folder + javascript: URL in imageUrl must be neutralized
  const tampered = JSON.stringify({
    format: 'game-cafe-backup',
    version: 1,
    progress: { bestScore: 900 },
    folders: [
      { id: 'x', name: 'X', parentId: 'y' },
      { id: 'y', name: 'Y', parentId: 'x' },
    ],
    customPacks: [
      {
        ...makePack('bad', 'Bad Img', 'x'),
        questions: [
          {
            ...makePack('bad', 'Bad Img', 'x').questions[0],
            imageUrl: 'javascript:alert(1)',
          },
        ],
      },
    ],
  });
  const sanitized = parseFullBackupPayload(tampered);
  assert.equal(sanitized.error, undefined);
  assert.equal(sanitized.backup?.customPacks[0].questions[0].imageUrl, undefined);
  assert.equal(
    sanitized.backup?.folders.some((f) => f.parentId === null),
    true
  );

  const merged = mergeBackupData(
    { progress: { ...DEFAULT_PROGRESS, bestScore: 1200, bestStreak: 4 }, folders: [f1], customPacks: [] },
    parsed.backup!
  );
  assert.equal(merged.progress.bestScore, 1200);
  assert.equal(merged.progress.dashBestScore, 250);
  assert.equal(merged.folders.length, 2);
  assert.equal(merged.customPacks.length, 1);
});
