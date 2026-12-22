import { CatalogEntry, QuizFolder, QuizPack } from '../types/game';
import { formatFolderPath } from './quizFolders';

/**
 * Validates external URLs for ?packUrl=, ?catalogUrl=, and ?returnUrl=.
 * Permits https://, http://, and same-origin root-relative paths starting with "/".
 * Rejects javascript:, data:, vbscript:, and protocol-relative "//" URLs.
 */
export function sanitizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const SUBJECT_RULES: Array<{ subject: string; pattern: RegExp }> = [
  { subject: 'Botany', pattern: /\bbotan(?:y|ical)\b/i },
  { subject: 'Zoology', pattern: /\bzoolog(?:y|ical)\b/i },
  { subject: 'Biology', pattern: /\bbiology\b|\bbiological\b|\bplant kingdom\b|\banimal kingdom\b|\bliving world\b|\bcell\b/i },
  { subject: 'Physics', pattern: /\bphysics\b|\bmechanics\b|\belectrostatics\b|\boptics\b|\bkinematics\b/i },
  { subject: 'Chemistry', pattern: /\bchemistry\b|\borganic\b|\binorganic\b|\bthermodynamics\b|\bmole concept\b/i },
  { subject: 'Mathematics', pattern: /\bmath(?:s|ematics)?\b|\bcalculus\b|\balgebra\b|\btrigonometry\b|\bmatrices\b/i },
];

export function inferSubject(...texts: Array<string | undefined>): string {
  const combined = texts.filter(Boolean).join(' ');
  for (const rule of SUBJECT_RULES) {
    if (rule.pattern.test(combined)) {
      return rule.subject;
    }
  }
  return 'General';
}

export interface ParsedHierarchy {
  subject: string;
  book: string;
  chapter: string;
  exercise: string;
}

/**
 * Extracts Subject / Book / Chapter / Exercise metadata from a QuizPack.
 * Supports explicit fields as well as Quizzy's description convention:
 *   "<Exercise> · <Chapter> (<Book>)"
 * e.g. "Prarambh Exercise-1 (Topicwise) · Chapter 3 - The Living World (Arjuna NEET Botany (Digital Module))"
 */
export function extractPackHierarchy(pack: QuizPack, folders: QuizFolder[] = []): ParsedHierarchy {
  const explicitSubject = pack.subject?.trim();
  const explicitBook = pack.book?.trim();
  const explicitChapter = pack.chapter?.trim();
  const explicitExercise = pack.exercise?.trim();

  // Studio / folder-saved quizzes group neatly under their nested folder path
  if (pack.folderId && folders.length > 0 && !explicitBook) {
    return {
      subject: explicitSubject || 'Quiz Studio',
      book: formatFolderPath(folders, pack.folderId),
      chapter: explicitChapter || pack.title || 'Saved Quiz',
      exercise: explicitExercise || pack.title || 'Practice',
    };
  }

  let parsedExercise = '';
  let parsedChapter = '';
  let parsedBook = '';

  const desc = pack.description?.trim() ?? '';
  if (desc.includes('·')) {
    const [leftRaw, rightRaw] = desc.split('·').map((s) => s.trim());
    parsedExercise = leftRaw || '';
    if (rightRaw) {
      // Match trailing "(Book Name)" allowing nested parens like "Arjuna NEET Botany (Digital Module)"
      const openIdx = rightRaw.indexOf('(');
      if (openIdx > 0 && rightRaw.endsWith(')')) {
        parsedChapter = rightRaw.slice(0, openIdx).trim();
        parsedBook = rightRaw.slice(openIdx + 1, -1).trim();
      } else {
        parsedChapter = rightRaw;
      }
    }
  }

  const chapter = explicitChapter || parsedChapter || pack.title || 'General Chapter';
  const exercise = explicitExercise || parsedExercise || pack.title || 'Full Practice';
  const isSubjectOnlyBook = parsedBook && SUBJECT_RULES.some((r) => r.subject.toLowerCase() === parsedBook.toLowerCase());
  const book =
    explicitBook ||
    (parsedBook && !isSubjectOnlyBook ? parsedBook : parsedExercise || '') ||
    (pack.source === 'generated' ? 'Quiz Studio' : pack.source === 'imported' ? 'Imported Packs' : 'Core Question Bank');

  const subject =
    explicitSubject ||
    (pack.source === 'generated'
      ? 'Quiz Studio'
      : inferSubject(isSubjectOnlyBook ? parsedBook : undefined, book, chapter, pack.title, desc));

  return { subject, book, chapter, exercise };
}

export function buildCatalogEntries(
  packs: QuizPack[],
  remoteEntries: CatalogEntry[] = [],
  folders: QuizFolder[] = []
): CatalogEntry[] {
  const entries: CatalogEntry[] = packs.map((pack) => {
    const meta = extractPackHierarchy(pack, folders);
    return {
      id: `pack:${pack.id}`,
      packId: pack.id,
      title: pack.title,
      description: pack.description,
      subject: meta.subject,
      book: meta.book,
      chapter: meta.chapter,
      exercise: meta.exercise,
      questionCount: pack.questions.length,
      topics: pack.topics,
      source: 'loaded',
    };
  });

  const loadedIds = new Set(packs.map((p) => p.id));
  const loadedUrls = new Set(
    remoteEntries
      .filter((r) => r.packId && loadedIds.has(r.packId))
      .map((r) => r.url)
      .filter(Boolean)
  );

  for (const r of remoteEntries) {
    if (r.packId && loadedIds.has(r.packId)) continue;
    if (r.url && loadedUrls.has(r.url)) continue;
    entries.push({ ...r, source: 'remote' });
  }

  return entries;
}

/**
 * Parses an optional remote catalog manifest JSON (from ?catalogUrl=...).
 * Supports:
 * - { books: [{ name, subject?, chapters: [{ name, exercises: [{ id?, title?, name?, url, questionCount?, topics? }] }] }] }
 * - { items: [...] } or { packs: [...] } or bare array [...]
 */
export function parseCatalogManifest(rawText: string): { entries: CatalogEntry[]; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    return { entries: [], error: `Invalid catalog JSON: ${(err as Error).message}` };
  }

  const entries: CatalogEntry[] = [];
  const pushEntry = (raw: Record<string, unknown>, defaults?: Partial<CatalogEntry>) => {
    const url = sanitizeExternalUrl(String(raw.url ?? raw.packUrl ?? raw.jsonUrl ?? ''));
    if (!url) return;
    const title = String(raw.title ?? raw.displayName ?? raw.name ?? raw.exercise ?? 'Exercise').trim();
    const book = String(raw.book ?? defaults?.book ?? 'Question Cafe').trim();
    const chapter = String(raw.chapter ?? defaults?.chapter ?? title).trim();
    const exercise = String(raw.exercise ?? raw.name ?? title).trim();
    const subject = String(
      raw.subject ?? defaults?.subject ?? inferSubject(book, chapter, exercise, title)
    ).trim();
    const id = String(raw.id ?? `remote-${entries.length + 1}-${exercise.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
    const qCountNum = Number(raw.questionCount ?? raw.count ?? 0);
    const topics = Array.isArray(raw.topics) ? raw.topics.map(String).filter(Boolean) : undefined;
    entries.push({
      id,
      packId: typeof raw.packId === 'string' ? raw.packId : id,
      title,
      description: typeof raw.description === 'string' ? raw.description : `${exercise} · ${chapter} (${book})`,
      subject,
      book,
      chapter,
      exercise,
      url,
      questionCount: Number.isFinite(qCountNum) && qCountNum > 0 ? qCountNum : undefined,
      topics,
      source: 'remote',
    });
  };

  if (Array.isArray(data)) {
    for (const item of data) {
      if (item && typeof item === 'object') pushEntry(item as Record<string, unknown>);
    }
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.books)) {
      for (const b of obj.books) {
        if (!b || typeof b !== 'object') continue;
        const bookObj = b as Record<string, unknown>;
        const bookName = String(bookObj.name ?? bookObj.title ?? 'Question Bank').trim();
        const bookSubject = typeof bookObj.subject === 'string' ? bookObj.subject.trim() : undefined;
        if (Array.isArray(bookObj.chapters)) {
          for (const ch of bookObj.chapters) {
            if (!ch || typeof ch !== 'object') continue;
            const chObj = ch as Record<string, unknown>;
            const chName = String(chObj.name ?? chObj.title ?? 'Chapter').trim();
            if (Array.isArray(chObj.exercises)) {
              for (const ex of chObj.exercises) {
                if (!ex || typeof ex !== 'object') continue;
                pushEntry(ex as Record<string, unknown>, {
                  book: bookName,
                  subject: bookSubject ?? inferSubject(bookName, chName),
                  chapter: chName,
                });
              }
            } else if (chObj.url) {
              pushEntry(chObj, {
                book: bookName,
                subject: bookSubject ?? inferSubject(bookName, chName),
                chapter: chName,
              });
            }
          }
        }
      }
    }
    const flatList = obj.items ?? obj.packs ?? obj.entries;
    if (Array.isArray(flatList)) {
      for (const item of flatList) {
        if (item && typeof item === 'object') pushEntry(item as Record<string, unknown>);
      }
    }
  } else {
    return { entries: [], error: 'Catalog JSON must be an object or array.' };
  }

  if (entries.length === 0) {
    return { entries: [], error: 'No valid chapter/exercise entries with URLs found in catalog.' };
  }
  return { entries };
}

export interface BookGroup {
  name: string;
  subject: string;
  chapters: Array<{
    name: string;
    exercises: CatalogEntry[];
    totalQuestions: number;
  }>;
  totalQuestions: number;
}

export function groupCatalogByBook(
  entries: CatalogEntry[],
  subjectFilter = 'ALL',
  searchQuery = ''
): BookGroup[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (subjectFilter !== 'ALL' && entry.subject !== subjectFilter) return false;
    if (!q) return true;
    return (
      entry.book.toLowerCase().includes(q) ||
      entry.chapter.toLowerCase().includes(q) ||
      entry.exercise.toLowerCase().includes(q) ||
      entry.subject.toLowerCase().includes(q) ||
      (entry.topics ?? []).some((t) => t.toLowerCase().includes(q))
    );
  });

  const bookMap = new Map<string, { subject: string; chapters: Map<string, CatalogEntry[]> }>();
  for (const entry of filtered) {
    const existingBook = bookMap.get(entry.book) ?? {
      subject: entry.subject,
      chapters: new Map<string, CatalogEntry[]>(),
    };
    const chList = existingBook.chapters.get(entry.chapter) ?? [];
    chList.push(entry);
    existingBook.chapters.set(entry.chapter, chList);
    bookMap.set(entry.book, existingBook);
  }

  return Array.from(bookMap.entries()).map(([name, info]) => {
    const chapters = Array.from(info.chapters.entries()).map(([chName, exercises]) => ({
      name: chName,
      exercises,
      totalQuestions: exercises.reduce((sum, e) => sum + (e.questionCount ?? 0), 0),
    }));
    return {
      name,
      subject: info.subject,
      chapters,
      totalQuestions: chapters.reduce((sum, c) => sum + c.totalQuestions, 0),
    };
  });
}

export function getCatalogSubjects(entries: CatalogEntry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    if (e.subject) set.add(e.subject);
  }
  return Array.from(set).sort();
}
