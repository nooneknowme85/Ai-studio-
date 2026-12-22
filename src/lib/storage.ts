import {
  AnswerKey,
  Difficulty,
  PlayerProgress,
  QuestionFormat,
  QuizPack,
  QuizQuestion,
  VideoSolution,
} from '../types/game';

const STORAGE_PACKS_KEY = 'loreblade_custom_packs_v1';
const STORAGE_PROGRESS_KEY = 'loreblade_progress_v1';

const VALID_KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];
const VALID_DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
const VALID_FORMATS: QuestionFormat[] = ['short', 'passage', 'diagram'];

export const DEFAULT_PROGRESS: PlayerProgress = {
  clearedBossIds: [],
  bestScore: 0,
  bestStreak: 0,
  totalVictories: 0,
  rangeBestScore: 0,
  vaultBestScore: 0,
  defuseBestScore: 0,
  forgeBestScore: 0,
  snakesBestScore: 0,
  brewBestScore: 0,
  sliceBestScore: 0,
  dashBestScore: 0,
  siegeBestScore: 0,
  unlockedLevelByMode: {},
  levelStarsByMode: {},
  masteredModes: [],
  questionsClearedByMode: {},
  selectedHeroId: 'kael',
  dailyStreak: 0,
  lastPlayedDate: '',
  dailyCompletedDate: '',
  muted: false,
};

export function sanitizeProgressRecord(raw: unknown): PlayerProgress {
  if (!raw || typeof raw !== 'object') return DEFAULT_PROGRESS;
  const parsed = raw as Record<string, unknown>;
  return {
    clearedBossIds: Array.isArray(parsed.clearedBossIds) ? parsed.clearedBossIds.map(String) : [],
    bestScore: Number.isFinite(Number(parsed.bestScore)) ? Number(parsed.bestScore) : 0,
    bestStreak: Number.isFinite(Number(parsed.bestStreak)) ? Number(parsed.bestStreak) : 0,
    totalVictories: Number.isFinite(Number(parsed.totalVictories)) ? Number(parsed.totalVictories) : 0,
    rangeBestScore: Number.isFinite(Number(parsed.rangeBestScore)) ? Number(parsed.rangeBestScore) : 0,
    vaultBestScore: Number.isFinite(Number(parsed.vaultBestScore)) ? Number(parsed.vaultBestScore) : 0,
    defuseBestScore: Number.isFinite(Number(parsed.defuseBestScore)) ? Number(parsed.defuseBestScore) : 0,
    forgeBestScore: Number.isFinite(Number(parsed.forgeBestScore)) ? Number(parsed.forgeBestScore) : 0,
    snakesBestScore: Number.isFinite(Number(parsed.snakesBestScore)) ? Number(parsed.snakesBestScore) : 0,
    brewBestScore: Number.isFinite(Number(parsed.brewBestScore)) ? Number(parsed.brewBestScore) : 0,
    sliceBestScore: Number.isFinite(Number(parsed.sliceBestScore)) ? Number(parsed.sliceBestScore) : 0,
    dashBestScore: Number.isFinite(Number(parsed.dashBestScore)) ? Number(parsed.dashBestScore) : 0,
    siegeBestScore: Number.isFinite(Number(parsed.siegeBestScore)) ? Number(parsed.siegeBestScore) : 0,
    unlockedLevelByMode:
      parsed.unlockedLevelByMode && typeof parsed.unlockedLevelByMode === 'object'
        ? (parsed.unlockedLevelByMode as PlayerProgress['unlockedLevelByMode'])
        : {},
    levelStarsByMode:
      parsed.levelStarsByMode && typeof parsed.levelStarsByMode === 'object'
        ? (parsed.levelStarsByMode as PlayerProgress['levelStarsByMode'])
        : {},
    masteredModes: Array.isArray(parsed.masteredModes)
      ? (parsed.masteredModes as PlayerProgress['masteredModes'])
      : [],
    questionsClearedByMode:
      parsed.questionsClearedByMode && typeof parsed.questionsClearedByMode === 'object'
        ? (parsed.questionsClearedByMode as PlayerProgress['questionsClearedByMode'])
        : {},
    selectedHeroId: typeof parsed.selectedHeroId === 'string' ? parsed.selectedHeroId : 'kael',
    dailyStreak: Number.isFinite(Number(parsed.dailyStreak)) ? Number(parsed.dailyStreak) : 0,
    lastPlayedDate: typeof parsed.lastPlayedDate === 'string' ? parsed.lastPlayedDate : '',
    dailyCompletedDate:
      typeof parsed.dailyCompletedDate === 'string' ? parsed.dailyCompletedDate : '',
    muted: Boolean(parsed.muted),
  };
}

export function loadProgress(): PlayerProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    return sanitizeProgressRecord(JSON.parse(raw));
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors safely.
  }
}

export function loadCustomPacks(): QuizPack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_PACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) => p && typeof p.id === 'string' && Array.isArray(p.questions) && p.questions.length > 0
    );
  } catch {
    return [];
  }
}

export function saveCustomPacks(packs: QuizPack[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_PACKS_KEY, JSON.stringify(packs));
  } catch {
    // Ignore storage quota errors safely.
  }
}

export const SAMPLE_JSON_TEMPLATE = {
  id: 'sample-biology-chapter',
  name: 'Sample Biology Chapter',
  displayName: 'Sample Biology Chapter',
  description: 'Compatible with chaptered site JSON (chapters/topics/questions or flat questions).',
  chapters: [
    {
      id: 'sample-biology-chapter-ch',
      name: 'Sample Biology Chapter',
      topics: [
        {
          topic: 'Cell Basics',
          questions: [
            {
              id: 'sample-q-1',
              type: 'mcq',
              topic: 'Cell Basics',
              question:
                'Choose the correct option regarding Assertion (A) and Reason (R):\nA: Mycoplasma lack a rigid cell wall.\n\nR: They are the smallest known living cells.',
              options: [
                'Both A and R are true and R is a correct explanation of A.',
                'Both A and R are true but R is not a correct explanation of A.',
                'A is true but R is false.',
                'Both A and R are false.',
              ],
              correct: 1,
              explanation:
                'Mycoplasma lack a cell wall and are the smallest living cells known, though their small size is not the sole reason they lack a wall.',
            },
            {
              id: 'sample-q-2',
              type: 'mcq',
              topic: 'Diagram Questions',
              question: '',
              image_url: 'https://your-site.github.io/images/question-2.png',
              options: ['A', 'B', 'C', 'D'],
              correct: 0,
              explanation: '',
              explanation_image: 'https://your-site.github.io/images/solution-2.png',
            },
          ],
        },
      ],
    },
  ],
};

function cleanExplanation(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .replace(/\[Warning:\s*Image link is broken\/unavailable[^\]]*\]/gi, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned || undefined;
}

function cleanPromptText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isUrlLike(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed;
  }
  return undefined;
}

function parseVideo(raw: unknown): VideoSolution | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Record<string, unknown>;
  const embedUrl = isUrlLike(v.embed_url ?? v.embedUrl);
  const url = isUrlLike(v.url);
  if (!embedUrl && !url) return undefined;
  return {
    embedUrl,
    url,
    title: typeof v.title === 'string' && v.title.trim() ? v.title.trim() : undefined,
    duration: typeof v.duration === 'string' && v.duration.trim() ? v.duration.trim() : undefined,
  };
}

/**
 * Extracts raw question records from any supported schema:
 * 1. Site chaptered schema: { chapters: [{ topics: [{ topic, questions: [...] }] }] }
 * 2. Site sectioned schema: { sections: [{ name, questions: [...] }] }
 * 3. Standard flat pack: { title, questions: [...] }
 * 4. Bare array of questions: [...]
 * Deduplicates by question `id` so files containing both `chapters` and `sections` do not duplicate questions.
 */
function collectRawQuestions(
  obj: Record<string, unknown>
): Array<{ raw: Record<string, unknown>; inheritedTopic?: string }> {
  const seenIds = new Set<string>();
  const collected: Array<{ raw: Record<string, unknown>; inheritedTopic?: string }> = [];

  const pushQuestion = (entry: unknown, inheritedTopic?: string) => {
    if (!entry || typeof entry !== 'object') return;
    const raw = entry as Record<string, unknown>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (id) {
      if (seenIds.has(id)) return;
      seenIds.add(id);
    }
    collected.push({ raw, inheritedTopic });
  };

  if (Array.isArray(obj.chapters)) {
    for (const ch of obj.chapters) {
      if (!ch || typeof ch !== 'object') continue;
      const chapterObj = ch as Record<string, unknown>;
      if (Array.isArray(chapterObj.topics)) {
        for (const tp of chapterObj.topics) {
          if (!tp || typeof tp !== 'object') continue;
          const topicObj = tp as Record<string, unknown>;
          const topicName =
            typeof topicObj.topic === 'string' && topicObj.topic.trim()
              ? topicObj.topic.trim()
              : typeof topicObj.name === 'string' && topicObj.name.trim()
                ? topicObj.name.trim()
                : undefined;
          if (Array.isArray(topicObj.questions)) {
            for (const q of topicObj.questions) {
              pushQuestion(q, topicName);
            }
          }
        }
      }
      if (Array.isArray(chapterObj.questions)) {
        for (const q of chapterObj.questions) {
          pushQuestion(q, typeof chapterObj.name === 'string' ? chapterObj.name : undefined);
        }
      }
    }
  }

  if (Array.isArray(obj.sections)) {
    for (const sec of obj.sections) {
      if (!sec || typeof sec !== 'object') continue;
      const secObj = sec as Record<string, unknown>;
      const secName =
        typeof secObj.name === 'string' && secObj.name.trim() ? secObj.name.trim() : undefined;
      if (Array.isArray(secObj.questions)) {
        for (const q of secObj.questions) {
          pushQuestion(q, secName);
        }
      }
    }
  }

  if (Array.isArray(obj.questions)) {
    for (const q of obj.questions) {
      pushQuestion(q);
    }
  }

  return collected;
}

function estimateDifficulty(prompt: string, optionCount: number, hasImage: boolean): Difficulty {
  const lower = prompt.toLowerCase();
  if (
    lower.includes('assertion') ||
    lower.includes('consider the following statements') ||
    lower.includes('match list') ||
    lower.includes('incorrectly matched') ||
    prompt.length > 260
  ) {
    return 'hard';
  }
  if (hasImage || prompt.length > 120 || optionCount > 3) return 'medium';
  return 'easy';
}

export function parseAndValidateQuizJson(
  rawText: string,
  options?: { idOverride?: string; source?: QuizPack['source'] }
): { pack?: QuizPack; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    return { error: `Invalid JSON syntax: ${(err as Error).message}` };
  }

  const isArrayInput = Array.isArray(data);
  const obj = (
    isArrayInput ? { title: 'Imported Quiz Pack', questions: data } : data
  ) as Record<string, unknown>;

  if (!obj || typeof obj !== 'object') {
    return { error: 'Expected a JSON object or an array of question objects.' };
  }

  const rawEntries = collectRawQuestions(obj);
  if (rawEntries.length === 0) {
    return {
      error:
        'No questions found. Expected "questions", "chapters[].topics[].questions", or "sections[].questions".',
    };
  }

  const normalized: QuizQuestion[] = [];
  const topicSet = new Set<string>();
  let skippedCount = 0;
  const stamp = Date.now();

  for (let i = 0; i < rawEntries.length; i++) {
    const { raw: q, inheritedTopic } = rawEntries[i];

    const promptText = cleanPromptText(q.prompt ?? q.question ?? '');
    const imageUrl = isUrlLike(q.image_url ?? q.imageUrl ?? q.image);
    const explanationImageUrl = isUrlLike(
      q.explanation_image ?? q.explanationImageUrl ?? q.solution_image
    );

    // Must have either question text OR a question image URL (File 2 uses empty text + full image).
    if (!promptText && !imageUrl) {
      skippedCount++;
      continue;
    }

    const rawOpts = Array.isArray(q.options) ? q.options : [];
    let parsedOpts: Array<{ key: AnswerKey; text: string }>;

    if (rawOpts.length === 0) {
      // Questions whose options are baked into the image or prompt text itself
      parsedOpts = VALID_KEYS.map((key) => ({ key, text: key }));
    } else if (rawOpts.length !== 4) {
      // Gracefully skip malformed questions (e.g., 1-option entry in large chapter dumps)
      skippedCount++;
      continue;
    } else {
      parsedOpts = VALID_KEYS.map((key, idx) => {
        const entry = rawOpts[idx];
        if (typeof entry === 'string') {
          return { key, text: entry.trim() };
        }
        if (entry && typeof entry === 'object' && 'text' in entry) {
          return { key, text: String((entry as { text: unknown }).text ?? '').trim() };
        }
        return { key, text: '' };
      });

      if (parsedOpts.every((opt) => !opt.text)) {
        // Empty placeholder strings — options live in the image or prompt text
        parsedOpts = VALID_KEYS.map((key) => ({ key, text: key }));
      } else if (parsedOpts.some((opt) => !opt.text)) {
        skippedCount++;
        continue;
      }
    }

    // Resolve correct answer from:
    // - numeric `correct` (0-3) or `answerIndex` (0-3)
    // - string `correctKey`, `answer`, or `correct` ("A"-"D")
    let correctKey: AnswerKey | null = null;
    if (typeof q.correct === 'number' && Number.isInteger(q.correct) && q.correct >= 0 && q.correct <= 3) {
      correctKey = VALID_KEYS[q.correct];
    } else if (
      typeof q.answerIndex === 'number' &&
      Number.isInteger(q.answerIndex) &&
      q.answerIndex >= 0 &&
      q.answerIndex <= 3
    ) {
      correctKey = VALID_KEYS[q.answerIndex];
    } else {
      const rawCorrectStr = q.correctKey ?? q.answer ?? q.correct;
      if (
        typeof rawCorrectStr === 'string' &&
        VALID_KEYS.includes(rawCorrectStr.trim().toUpperCase() as AnswerKey)
      ) {
        correctKey = rawCorrectStr.trim().toUpperCase() as AnswerKey;
      }
    }

    if (!correctKey) {
      skippedCount++;
      continue;
    }

    const explicitPassage =
      typeof q.passage === 'string' && q.passage.trim() ? q.passage.trim() : undefined;

    const declaredFormat =
      typeof q.format === 'string' && VALID_FORMATS.includes(q.format as QuestionFormat)
        ? (q.format as QuestionFormat)
        : undefined;

    const format: QuestionFormat =
      declaredFormat ??
      (imageUrl
        ? 'diagram'
        : explicitPassage || promptText.length > 180 || promptText.includes('\n')
          ? 'passage'
          : 'short');

    const topicName =
      typeof q.topic === 'string' && q.topic.trim()
        ? q.topic.trim()
        : inheritedTopic;
    if (topicName) topicSet.add(topicName);

    const difficulty: Difficulty =
      typeof q.difficulty === 'string' && VALID_DIFFICULTIES.includes(q.difficulty as Difficulty)
        ? (q.difficulty as Difficulty)
        : estimateDifficulty(promptText, parsedOpts.length, Boolean(imageUrl));

    normalized.push({
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `imp-${stamp}-${i + 1}`,
      format,
      passage: explicitPassage,
      prompt: promptText,
      topic: topicName,
      imageUrl,
      imageAlt:
        typeof q.imageAlt === 'string' && q.imageAlt.trim()
          ? q.imageAlt.trim()
          : promptText
            ? `Diagram for ${topicName || 'question'}`
            : `Full-image question ${q.originalNumber ?? i + 1}`,
      options: parsedOpts,
      correctKey,
      explanation: cleanExplanation(q.explanation),
      explanationImageUrl,
      video: parseVideo(q.video),
      difficulty,
    });
  }

  if (normalized.length === 0) {
    return {
      error: `Found ${rawEntries.length} entries, but none had a valid question/image, 4 options, and answer key.`,
    };
  }

  const title =
    typeof obj.displayName === 'string' && obj.displayName.trim()
      ? obj.displayName.trim()
      : typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim()
        : typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : 'Imported Quiz Pack';

  const topicList = Array.from(topicSet);
  const description =
    typeof obj.description === 'string' && obj.description.trim()
      ? obj.description.trim()
      : `${normalized.length} questions${topicList.length > 1 ? ` across ${topicList.length} topics` : ''}.`;

  const packId =
    options?.idOverride ??
    (typeof obj.id === 'string' && obj.id.trim()
      ? `pack-${obj.id.trim()}-${stamp}`
      : `pack-imp-${stamp}`);

  const subject =
    typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim() : undefined;
  const book =
    typeof obj.book === 'string' && obj.book.trim() ? obj.book.trim() : undefined;
  const chapter =
    typeof obj.chapter === 'string' && obj.chapter.trim()
      ? obj.chapter.trim()
      : Array.isArray(obj.chapters) &&
          obj.chapters.length === 1 &&
          obj.chapters[0] &&
          typeof (obj.chapters[0] as { name?: unknown }).name === 'string'
        ? String((obj.chapters[0] as { name: string }).name).trim() || undefined
        : undefined;
  const exercise =
    typeof obj.exercise === 'string' && obj.exercise.trim() ? obj.exercise.trim() : undefined;

  return {
    pack: {
      id: packId,
      title,
      description,
      source: options?.source ?? 'imported',
      subject,
      book,
      chapter,
      exercise,
      topics: topicList.length > 0 ? topicList : undefined,
      skippedCount,
      questions: normalized,
    },
  };
}

export function sanitizeQuizPackRecord(raw: unknown): QuizPack | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  if (!id || !Array.isArray(obj.questions) || obj.questions.length === 0) return null;

  const normalized: QuizQuestion[] = [];
  const topicSet = new Set<string>();
  for (let i = 0; i < obj.questions.length; i++) {
    const q = obj.questions[i] as Record<string, unknown> | null;
    if (!q || typeof q !== 'object') continue;
    const prompt = cleanPromptText(q.prompt ?? q.question ?? '');
    const imageUrl = isUrlLike(q.imageUrl ?? q.image_url);
    if (!prompt && !imageUrl) continue;
    const optsRaw = Array.isArray(q.options) ? q.options : [];
    if (optsRaw.length !== 4) continue;
    const options = VALID_KEYS.map((key, idx) => {
      const entry = optsRaw[idx];
      const text =
        typeof entry === 'string'
          ? entry.trim()
          : entry && typeof entry === 'object' && 'text' in entry
            ? String((entry as { text?: unknown }).text ?? '').trim()
            : '';
      return { key, text: text || key };
    });
    const correctKey =
      typeof q.correctKey === 'string' && VALID_KEYS.includes(q.correctKey as AnswerKey)
        ? (q.correctKey as AnswerKey)
        : typeof q.correct === 'number' && q.correct >= 0 && q.correct <= 3
          ? VALID_KEYS[q.correct]
          : null;
    if (!correctKey) continue;
    const topic = typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim() : undefined;
    if (topic) topicSet.add(topic);
    const difficulty: Difficulty =
      typeof q.difficulty === 'string' && VALID_DIFFICULTIES.includes(q.difficulty as Difficulty)
        ? (q.difficulty as Difficulty)
        : estimateDifficulty(prompt, 4, Boolean(imageUrl));
    const format: QuestionFormat =
      typeof q.format === 'string' && VALID_FORMATS.includes(q.format as QuestionFormat)
        ? (q.format as QuestionFormat)
        : imageUrl
          ? 'diagram'
          : 'short';

    normalized.push({
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `${id}-q-${i + 1}`,
      format,
      passage: typeof q.passage === 'string' && q.passage.trim() ? q.passage.trim() : undefined,
      prompt,
      topic,
      imageUrl,
      imageAlt: typeof q.imageAlt === 'string' ? q.imageAlt : undefined,
      options,
      correctKey,
      explanation: cleanExplanation(q.explanation),
      explanationImageUrl: isUrlLike(q.explanationImageUrl ?? q.explanation_image),
      video: parseVideo(q.video),
      difficulty,
    });
  }

  if (normalized.length === 0) return null;
  const source: QuizPack['source'] =
    obj.source === 'generated' ? 'generated' : obj.source === 'builtin' ? 'builtin' : 'imported';
  const topics = Array.from(topicSet);
  const now = Date.now();

  return {
    id,
    title: String(obj.title ?? obj.displayName ?? obj.name ?? 'Saved Quiz').trim() || 'Saved Quiz',
    description: String(obj.description ?? '').trim(),
    source,
    subject: typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim() : undefined,
    book: typeof obj.book === 'string' && obj.book.trim() ? obj.book.trim() : undefined,
    chapter: typeof obj.chapter === 'string' && obj.chapter.trim() ? obj.chapter.trim() : undefined,
    exercise: typeof obj.exercise === 'string' && obj.exercise.trim() ? obj.exercise.trim() : undefined,
    folderId: typeof obj.folderId === 'string' && obj.folderId.trim() ? obj.folderId.trim() : null,
    createdAt: Number.isFinite(Number(obj.createdAt)) ? Number(obj.createdAt) : now,
    updatedAt: Number.isFinite(Number(obj.updatedAt)) ? Number(obj.updatedAt) : now,
    topics: topics.length > 0 ? topics : undefined,
    questions: normalized,
  };
}

export function exportPackToJson(pack: QuizPack): string {
  // Export in the user's native chapters/topics/questions schema so it drops right into their site!
  const grouped = new Map<string, QuizQuestion[]>();
  for (const q of pack.questions) {
    const key = q.topic || 'General';
    const list = grouped.get(key) ?? [];
    list.push(q);
    grouped.set(key, list);
  }

  const cleanPayload = {
    id: pack.id,
    name: pack.title,
    displayName: pack.title,
    description: pack.description,
    ...(pack.subject ? { subject: pack.subject } : {}),
    ...(pack.book ? { book: pack.book } : {}),
    ...(pack.chapter ? { chapter: pack.chapter } : {}),
    ...(pack.exercise ? { exercise: pack.exercise } : {}),
    marking: { correct: 4, incorrect: -1 },
    chapters: [
      {
        id: `${pack.id}-ch`,
        name: pack.title,
        topics: Array.from(grouped.entries()).map(([topicName, qs]) => ({
          topic: topicName,
          questions: qs.map((q, idx) => ({
            id: q.id,
            type: 'mcq',
            originalOrder: idx + 1,
            topic: topicName,
            ...(q.passage ? { passage: q.passage } : {}),
            question: q.prompt,
            ...(q.imageUrl ? { image_url: q.imageUrl } : {}),
            options: q.options.map((o) => o.text),
            correct: VALID_KEYS.indexOf(q.correctKey),
            ...(q.explanation ? { explanation: q.explanation } : {}),
            ...(q.explanationImageUrl ? { explanation_image: q.explanationImageUrl } : {}),
          })),
        })),
      },
    ],
  };
  return JSON.stringify(cleanPayload, null, 2);
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const text = JSON.stringify(data, null, 2);
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadQuizJson(
  pack: QuizPack | typeof SAMPLE_JSON_TEMPLATE,
  filename: string
): void {
  const text =
    'questions' in pack && 'id' in pack
      ? exportPackToJson(pack as QuizPack)
      : JSON.stringify(pack, null, 2);
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
