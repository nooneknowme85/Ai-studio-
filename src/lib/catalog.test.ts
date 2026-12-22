import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogEntries,
  extractPackHierarchy,
  getCatalogSubjects,
  groupCatalogByBook,
  parseCatalogManifest,
  sanitizeExternalUrl,
} from './catalog';
import { QuizPack } from '../types/game';

const SAMPLE_PACKS: QuizPack[] = [
  {
    id: 'pagewise-bio',
    title: 'Biological Classification',
    description: 'Pagewise Question · Biological Classification (Biology)',
    source: 'builtin',
    topics: ['Introduction And Classifications', 'Kingdom Monera'],
    questions: [
      {
        id: 'q1',
        format: 'short',
        prompt: 'Q1',
        options: [
          { key: 'A', text: '1' },
          { key: 'B', text: '2' },
          { key: 'C', text: '3' },
          { key: 'D', text: '4' },
        ],
        correctKey: 'A',
        difficulty: 'easy',
      },
    ],
  },
  {
    id: 'arjuna-living-world',
    title: 'Prarambh Exercise-1 (Topicwise)',
    description: 'Prarambh Exercise-1 (Topicwise) · Chapter 3 - The Living World (Arjuna NEET Botany (Digital Module))',
    source: 'builtin',
    topics: ['Prarambh Exercise-1 (Topicwise)'],
    questions: [
      {
        id: 'q2',
        format: 'short',
        prompt: 'Q2',
        options: [
          { key: 'A', text: '1' },
          { key: 'B', text: '2' },
          { key: 'C', text: '3' },
          { key: 'D', text: '4' },
        ],
        correctKey: 'B',
        difficulty: 'medium',
      },
    ],
  },
];

test('sanitizeExternalUrl accepts safe URLs and rejects unsafe schemes', () => {
  assert.equal(sanitizeExternalUrl('https://quizzy.app/data/ch1.json'), 'https://quizzy.app/data/ch1.json');
  assert.equal(sanitizeExternalUrl('http://localhost:5173/'), 'http://localhost:5173/');
  assert.equal(sanitizeExternalUrl('/assets/chapter.json'), '/assets/chapter.json');
  assert.equal(sanitizeExternalUrl('//evil.com/x.json'), null);
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,hi'), null);
  assert.equal(sanitizeExternalUrl(''), null);
});

test('extractPackHierarchy parses nested Quizzy book descriptions cleanly', () => {
  const bio = extractPackHierarchy(SAMPLE_PACKS[0]);
  assert.equal(bio.subject, 'Biology');
  assert.equal(bio.chapter, 'Biological Classification');
  assert.equal(bio.exercise, 'Pagewise Question');

  const botany = extractPackHierarchy(SAMPLE_PACKS[1]);
  assert.equal(botany.subject, 'Botany');
  assert.equal(botany.book, 'Arjuna NEET Botany (Digital Module)');
  assert.equal(botany.chapter, 'Chapter 3 - The Living World');
  assert.equal(botany.exercise, 'Prarambh Exercise-1 (Topicwise)');
});

test('groupCatalogByBook filters by subject and search query', () => {
  const entries = buildCatalogEntries(SAMPLE_PACKS);
  assert.deepEqual(getCatalogSubjects(entries), ['Biology', 'Botany']);

  const botanyBooks = groupCatalogByBook(entries, 'Botany');
  assert.equal(botanyBooks.length, 1);
  assert.equal(botanyBooks[0].name, 'Arjuna NEET Botany (Digital Module)');
  assert.equal(botanyBooks[0].chapters[0].exercises.length, 1);

  const searched = groupCatalogByBook(entries, 'ALL', 'monera');
  assert.equal(searched.length, 1);
  assert.equal(searched[0].chapters[0].name, 'Biological Classification');
});

test('parseCatalogManifest parses nested books/chapters/exercises schema', () => {
  const manifest = JSON.stringify({
    books: [
      {
        name: 'NCERT Physics Class 11',
        subject: 'Physics',
        chapters: [
          {
            name: 'Chapter 1 - Units and Dimensions',
            exercises: [
              { id: 'ex1', title: 'Exercise 1', url: 'https://quizzy.app/ch1-ex1.json', questionCount: 45 },
              { id: 'bad', title: 'Bad Entry', url: 'javascript:void(0)' },
            ],
          },
        ],
      },
    ],
  });
  const parsed = parseCatalogManifest(manifest);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].subject, 'Physics');
  assert.equal(parsed.entries[0].book, 'NCERT Physics Class 11');
  assert.equal(parsed.entries[0].chapter, 'Chapter 1 - Units and Dimensions');
  assert.equal(parsed.entries[0].questionCount, 45);
});
