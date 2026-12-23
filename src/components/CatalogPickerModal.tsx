import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  FolderOpen,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { CatalogEntry, QuizFolder, QuizPack } from '../types/game';
import {
  buildCatalogEntries,
  extractPackHierarchy,
  getCatalogSubjects,
  groupCatalogByBook,
} from '../lib/catalog';

type PickerStep = 'books' | 'chapters' | 'exercises' | 'topics';

interface CatalogPickerModalProps {
  packs: QuizPack[];
  folders?: QuizFolder[];
  remoteEntries?: CatalogEntry[];
  catalogLoading?: boolean;
  selectedPackId: string;
  selectedTopic: string;
  loadingEntryId?: string | null;
  loadError?: string | null;
  onRetryCatalog?: () => void;
  onSelectPackAndTopic: (packId: string, topic: string) => void;
  onLoadRemoteEntry?: (entry: CatalogEntry) => Promise<QuizPack | null>;
  onOpenImport: () => void;
  onClose: () => void;
}

export function CatalogPickerModal({
  packs,
  folders = [],
  remoteEntries = [],
  catalogLoading = false,
  selectedPackId,
  selectedTopic,
  loadingEntryId = null,
  loadError = null,
  onRetryCatalog,
  onSelectPackAndTopic,
  onLoadRemoteEntry,
  onOpenImport,
  onClose,
}: CatalogPickerModalProps) {
  const entries = useMemo(
    () => buildCatalogEntries(packs, remoteEntries, folders),
    [packs, remoteEntries, folders]
  );
  const subjects = useMemo(() => getCatalogSubjects(entries), [entries]);

  const initialPack = packs.find((p) => p.id === selectedPackId) ?? packs[0] ?? null;
  const initialHierarchy = initialPack ? extractPackHierarchy(initialPack, folders) : null;
  const initialEntryId = initialPack ? `pack:${initialPack.id}` : entries[0]?.id ?? '';

  const [step, setStep] = useState<PickerStep>('books');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeBookName, setActiveBookName] = useState<string>(initialHierarchy?.book ?? '');
  const [activeChapterName, setActiveChapterName] = useState<string>(
    initialHierarchy?.chapter ?? ''
  );
  const [activeExerciseId, setActiveExerciseId] = useState<string>(initialEntryId);
  const [draftEntryId, setDraftEntryId] = useState<string>(initialEntryId);
  const [draftTopic, setDraftTopic] = useState<string>(selectedTopic || 'ALL');
  const [resolvedPacks, setResolvedPacks] = useState<Record<string, QuizPack>>({});
  const [pendingEntryId, setPendingEntryId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Full unsearched book tree (used for drilling down cleanly inside activeBook/activeChapter)
  const allBookGroups = useMemo(
    () => groupCatalogByBook(entries, 'ALL', ''),
    [entries]
  );

  // Filtered book list for Step 1
  const filteredBooks = useMemo(
    () => groupCatalogByBook(entries, subjectFilter, searchQuery),
    [entries, subjectFilter, searchQuery]
  );

  const activeBook = useMemo(
    () => allBookGroups.find((b) => b.name === activeBookName) ?? null,
    [allBookGroups, activeBookName]
  );

  const activeChapter = useMemo(
    () => activeBook?.chapters.find((c) => c.name === activeChapterName) ?? null,
    [activeBook, activeChapterName]
  );

  const activeExercise = useMemo(
    () => entries.find((e) => e.id === activeExerciseId) ?? null,
    [entries, activeExerciseId]
  );

  const draftEntry = useMemo(
    () => entries.find((e) => e.id === draftEntryId) ?? null,
    [entries, draftEntryId]
  );

  const getPackForEntry = (entry: CatalogEntry | null): QuizPack | null => {
    if (!entry) return null;
    if (resolvedPacks[entry.id]) return resolvedPacks[entry.id];
    if (entry.packId) {
      return packs.find((p) => p.id === entry.packId) ?? null;
    }
    return null;
  };

  const activePack = getPackForEntry(activeExercise);
  const draftPack = getPackForEntry(draftEntry);

  // Step 2: Chapters filtered by current-level search query
  const filteredChapters = useMemo(() => {
    if (!activeBook) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeBook.chapters;
    return activeBook.chapters.filter(
      (ch) =>
        ch.name.toLowerCase().includes(q) ||
        ch.exercises.some(
          (ex) =>
            ex.exercise.toLowerCase().includes(q) ||
            (ex.topics ?? []).some((t) => t.toLowerCase().includes(q))
        )
    );
  }, [activeBook, searchQuery]);

  // Step 3: Exercises filtered by current-level search query
  const filteredExercises = useMemo(() => {
    if (!activeChapter) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeChapter.exercises;
    return activeChapter.exercises.filter(
      (ex) =>
        ex.exercise.toLowerCase().includes(q) ||
        (ex.topics ?? []).some((t) => t.toLowerCase().includes(q))
    );
  }, [activeChapter, searchQuery]);

  // Step 4: Topics + counts for the selected exercise
  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!activePack) return counts;
    for (const q of activePack.questions) {
      if (q.topic) counts[q.topic] = (counts[q.topic] ?? 0) + 1;
    }
    return counts;
  }, [activePack]);

  const rawTopics = useMemo(() => {
    if (activePack?.topics && activePack.topics.length > 0) {
      return activePack.topics;
    }
    if (activeExercise?.topics && activeExercise.topics.length > 0) {
      return activeExercise.topics;
    }
    return Object.keys(topicCounts);
  }, [activePack, activeExercise, topicCounts]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawTopics;
    return rawTopics.filter((t) => t.toLowerCase().includes(q));
  }, [rawTopics, searchQuery]);

  const showAllTopicsRow = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return 'all topics'.includes(q);
  }, [searchQuery]);

  // Escape key closes modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const goToStep = (next: PickerStep) => {
    setLocalError(null);
    setSearchQuery('');
    setStep(next);
  };

  const handleBack = () => {
    if (step === 'topics') goToStep('exercises');
    else if (step === 'exercises') goToStep('chapters');
    else if (step === 'chapters') goToStep('books');
  };

  const ensureEntryLoaded = async (entry: CatalogEntry): Promise<QuizPack | null> => {
    const existing = getPackForEntry(entry);
    if (existing) return existing;
    if (entry.source === 'remote' && onLoadRemoteEntry) {
      setPendingEntryId(entry.id);
      try {
        const loaded = await onLoadRemoteEntry(entry);
        if (!loaded) {
          setLocalError(
            'Could not load this chapter JSON. Check the link or try importing manually.'
          );
          return null;
        }
        setResolvedPacks((prev) => ({ ...prev, [entry.id]: loaded }));
        return loaded;
      } finally {
        setPendingEntryId(null);
      }
    }
    return null;
  };

  const handleOpenBook = (bookName: string) => {
    setActiveBookName(bookName);
    setActiveChapterName('');
    goToStep('chapters');
  };

  const handleOpenChapter = (chapterName: string) => {
    setActiveChapterName(chapterName);
    goToStep('exercises');
  };

  const handleOpenExercise = async (entry: CatalogEntry) => {
    setLocalError(null);
    setActiveExerciseId(entry.id);
    setDraftEntryId(entry.id);
    setDraftTopic((prev) => (draftEntryId === entry.id ? prev : 'ALL'));

    const loaded = await ensureEntryLoaded(entry);
    if (!loaded && entry.source === 'remote') {
      return;
    }

    setSearchQuery('');
    setStep('topics');
  };

  const handleQuickStartExercise = async (entry: CatalogEntry) => {
    setLocalError(null);
    const loaded = await ensureEntryLoaded(entry);
    const targetPackId = loaded?.id ?? entry.packId;
    if (!targetPackId) return;
    const topicToUse = draftEntryId === entry.id ? draftTopic : 'ALL';
    onSelectPackAndTopic(targetPackId, topicToUse);
    onClose();
  };

  const handleConfirm = async () => {
    if (!draftEntry) return;
    setLocalError(null);

    const loaded = await ensureEntryLoaded(draftEntry);
    const targetPackId = loaded?.id ?? draftEntry.packId;
    if (!targetPackId) return;

    const validTopics = loaded?.topics ?? draftPack?.topics ?? [];
    const nextTopic =
      draftTopic !== 'ALL' && (validTopics.length === 0 || validTopics.includes(draftTopic))
        ? draftTopic
        : 'ALL';

    onSelectPackAndTopic(targetPackId, nextTopic);
    onClose();
  };

  const isBusy = Boolean(loadingEntryId || pendingEntryId);
  const shownError = localError || loadError;

  const searchPlaceholder =
    step === 'books'
      ? 'Search books or subjects...'
      : step === 'chapters'
        ? `Search chapters in ${activeBook?.name ?? 'book'}...`
        : step === 'exercises'
          ? `Search exercises in ${activeChapter?.name ?? 'chapter'}...`
          : 'Search topics...';

  const stepMeta =
    step === 'books'
      ? 'Step 1 of 4 · Books'
      : step === 'chapters'
        ? 'Step 2 of 4 · Chapters'
        : step === 'exercises'
          ? 'Step 3 of 4 · Exercises'
          : 'Step 4 of 4 · Topics';

  const totalQuestionsForActive =
    activePack?.questions.length ?? activeExercise?.questionCount ?? 0;
  const totalQuestionsForDraft =
    draftPack?.questions.length ?? draftEntry?.questionCount ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose Book & Topic"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[92vh] sm:h-[84vh] sm:max-h-[760px] flex flex-col rounded-2xl bg-[#0e1116] text-[#f3efe6] border border-white/14 shadow-2xl overflow-hidden animate-modal-rise"
      >
        {/* Header: Title, Close & Search */}
        <div className="shrink-0 bg-[#111620] border-b border-white/10 px-4 sm:px-5 pt-4 pb-3.5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#f0b949] truncate">
                Choose Book &amp; Topic
              </h3>
              <p className="text-[11.5px] text-[#e8e1d2]/60 mt-0.5 truncate">{stepMeta}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close picker"
              className="w-9 h-9 -mr-1 -mt-0.5 flex items-center justify-center rounded-xl text-[#f3efe6]/75 hover:bg-white/10 hover:text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#f0b949]"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#e8e1d2]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full h-11 sm:h-10 pl-9.5 pr-9 rounded-xl bg-[#0a0d12] border border-white/12 text-sm text-[#f3efe6] placeholder:text-[#e8e1d2]/40 focus:outline-none focus:border-[#d99b26] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-[#e8e1d2]/55 hover:text-white hover:bg-white/10 absolute right-2 top-1/2 -translate-y-1/2 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Subject Filter Chips (Step 1 only) */}
          {step === 'books' && subjects.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter by subject"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar -mx-1 px-1"
            >
              {['ALL', ...subjects].map((subj) => {
                const active = subjectFilter === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSubjectFilter(subj)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                      active
                        ? 'bg-[#d99b26] border-[#d99b26] text-[#1a1308] font-semibold'
                        : 'bg-[#151a24] border-white/10 text-[#e8e1d2]/80 hover:bg-[#1e2634] hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {subj === 'ALL' ? 'All' : subj}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Breadcrumb / Back Bar (shown only when drilled down past Step 1) */}
        {step !== 'books' && (
          <div className="shrink-0 flex items-center gap-2 px-4 sm:px-5 py-2.5 bg-[#121721] border-b border-white/10">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg bg-white/6 border border-white/10 text-xs font-semibold text-[#f0b949] hover:bg-white/12 transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            {/* Mobile: clean active label (never triple-truncated) */}
            <div className="sm:hidden text-xs font-semibold text-[#f3efe6] truncate min-w-0">
              {step === 'chapters'
                ? activeBook?.name
                : step === 'exercises'
                  ? activeChapter?.name
                  : activeExercise?.exercise}
            </div>

            {/* Desktop/Tablet: full clickable breadcrumb path */}
            <nav
              aria-label="Breadcrumb"
              className="hidden sm:flex items-center gap-1 text-[11.5px] text-[#e8e1d2]/60 min-w-0 overflow-x-auto no-scrollbar whitespace-nowrap"
            >
              <button
                type="button"
                onClick={() => goToStep('books')}
                className="hover:text-[#f0b949] transition-colors shrink-0"
              >
                Books
              </button>
              {activeBook && (
                <>
                  <ChevronRight className="w-3 h-3 text-[#e8e1d2]/35 shrink-0" />
                  <button
                    type="button"
                    onClick={() => goToStep('chapters')}
                    className={`truncate max-w-[160px] transition-colors ${
                      step === 'chapters'
                        ? 'text-[#f3efe6] font-semibold'
                        : 'hover:text-[#f0b949]'
                    }`}
                  >
                    {activeBook.name}
                  </button>
                </>
              )}
              {activeChapter && (step === 'exercises' || step === 'topics') && (
                <>
                  <ChevronRight className="w-3 h-3 text-[#e8e1d2]/35 shrink-0" />
                  <button
                    type="button"
                    onClick={() => goToStep('exercises')}
                    className={`truncate max-w-[160px] transition-colors ${
                      step === 'exercises'
                        ? 'text-[#f3efe6] font-semibold'
                        : 'hover:text-[#f0b949]'
                    }`}
                  >
                    {activeChapter.name}
                  </button>
                </>
              )}
              {activeExercise && step === 'topics' && (
                <>
                  <ChevronRight className="w-3 h-3 text-[#e8e1d2]/35 shrink-0" />
                  <span className="truncate max-w-[160px] text-[#f3efe6] font-semibold">
                    {activeExercise.exercise}
                  </span>
                </>
              )}
            </nav>
          </div>
        )}

        {/* Scrollable Single-View Drill-Down Body */}
        <div className="flex-1 overflow-y-auto dark-scroll px-3.5 sm:px-5 py-3.5 space-y-2">
          {catalogLoading && (step === 'books' || filteredBooks.length === 0) && (
            <div
              role="status"
              aria-live="polite"
              className="mb-2 rounded-xl border border-[#d99b26]/35 bg-[#1b160d] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#ffe59e]"
            >
              <Loader2 className="w-4 h-4 animate-spin text-[#f0b949] shrink-0" />
              <span>Loading Quizzy catalog books...</span>
            </div>
          )}

          {shownError && !catalogLoading && (
            <div className="mb-2 rounded-xl border border-[#e0584f]/50 bg-[#2a1416]/90 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-[#ffd7d5]">
              <span className="leading-snug">{shownError}</span>
              {onRetryCatalog && loadError && !localError && (
                <button
                  type="button"
                  onClick={onRetryCatalog}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#d99b26] text-[#1a1308] font-semibold hover:bg-[#f0b949] transition-colors shrink-0 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* STEP 1: BOOKS */}
          {step === 'books' &&
            (filteredBooks.length === 0 ? (
              catalogLoading ? (
                <div className="rounded-xl border border-white/10 bg-[#111620] py-14 px-4 text-center space-y-3">
                  <Loader2 className="w-7 h-7 text-[#f0b949] animate-spin mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#f3efe6]">
                      Loading Quizzy catalog...
                    </p>
                    <p className="text-xs text-[#e8e1d2]/60">
                      Fetching all available books, chapters, and exercises.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/15 py-12 px-4 text-center space-y-3">
                  <BookOpen className="w-7 h-7 text-[#e8e1d2]/35 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#f3efe6]">No matching books found</p>
                    <p className="text-xs text-[#e8e1d2]/60">
                      Try clearing your search, switching to All subjects, or importing a JSON pack.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSubjectFilter('ALL');
                      }}
                      className="px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 text-xs font-medium text-[#f3efe6] hover:bg-white/16 transition-colors"
                    >
                      Reset filters
                    </button>
                    {onRetryCatalog && (
                      <button
                        type="button"
                        onClick={onRetryCatalog}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#d99b26] text-[#1a1308] text-xs font-semibold hover:bg-[#f0b949] transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry catalog</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-2">
                {filteredBooks.map((book) => {
                  const exerciseCount = book.chapters.reduce(
                    (sum, ch) => sum + ch.exercises.length,
                    0
                  );
                  const isCurrentBook = initialHierarchy?.book === book.name;
                  return (
                    <button
                      key={book.name}
                      type="button"
                      onClick={() => handleOpenBook(book.name)}
                      className={`group w-full min-h-[64px] text-left rounded-xl border px-3.5 sm:px-4 py-3 transition-colors flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-[#f0b949] ${
                        isCurrentBook
                          ? 'bg-[#1c170e] border-[#d99b26]/65 hover:border-[#f0b949]'
                          : 'bg-[#151a24] border-white/10 hover:bg-[#1c2331] hover:border-white/24'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                          isCurrentBook
                            ? 'bg-[#2a2110] border-[#d99b26]/50 text-[#f0b949]'
                            : 'bg-[#0e1116] border-white/10 text-[#d99b26]'
                        }`}
                      >
                        <BookOpen className="w-4.5 h-4.5" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-[#f3efe6] truncate">
                            {book.name}
                          </span>
                          {isCurrentBook && (
                            <span className="text-[10px] font-semibold text-[#f0b949] shrink-0">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#e8e1d2]/60 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{book.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {book.chapters.length}{' '}
                            {book.chapters.length === 1 ? 'chapter' : 'chapters'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {exerciseCount} {exerciseCount === 1 ? 'exercise' : 'exercises'}
                          </span>
                          {book.totalQuestions > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num text-[#f0b949]/90">
                                {book.totalQuestions}Q
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <ChevronRight className="w-4.5 h-4.5 text-[#e8e1d2]/40 group-hover:text-[#f0b949] transition-colors shrink-0" />
                    </button>
                  );
                })}
              </div>
            ))}

          {/* STEP 2: CHAPTERS */}
          {step === 'chapters' &&
            (filteredChapters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 py-12 px-4 text-center space-y-2">
                <FolderOpen className="w-7 h-7 text-[#e8e1d2]/35 mx-auto" />
                <p className="text-sm font-medium text-[#f3efe6]">No matching chapters found</p>
                <p className="text-xs text-[#e8e1d2]/60">Try a different search term.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredChapters.map((ch) => {
                  const isCurrentChapter =
                    initialHierarchy?.book === activeBook?.name &&
                    initialHierarchy?.chapter === ch.name;
                  return (
                    <button
                      key={ch.name}
                      type="button"
                      onClick={() => handleOpenChapter(ch.name)}
                      className={`group w-full min-h-[60px] text-left rounded-xl border px-3.5 sm:px-4 py-3 transition-colors flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-[#f0b949] ${
                        isCurrentChapter
                          ? 'bg-[#1c170e] border-[#d99b26]/65 hover:border-[#f0b949]'
                          : 'bg-[#151a24] border-white/10 hover:bg-[#1c2331] hover:border-white/24'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                          isCurrentChapter
                            ? 'bg-[#2a2110] border-[#d99b26]/50 text-[#f0b949]'
                            : 'bg-[#0e1116] border-white/10 text-[#f0b949]/85'
                        }`}
                      >
                        <FolderOpen className="w-4.5 h-4.5" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-[#f3efe6] leading-snug truncate">
                          {ch.name}
                        </div>
                        <div className="text-xs text-[#e8e1d2]/60 mt-0.5 font-mono-num">
                          {ch.exercises.length}{' '}
                          {ch.exercises.length === 1 ? 'exercise' : 'exercises'}
                          {ch.totalQuestions > 0 ? ` · ${ch.totalQuestions}Q` : ''}
                        </div>
                      </div>

                      <ChevronRight className="w-4.5 h-4.5 text-[#e8e1d2]/40 group-hover:text-[#f0b949] transition-colors shrink-0" />
                    </button>
                  );
                })}
              </div>
            ))}

          {/* STEP 3: EXERCISES */}
          {step === 'exercises' &&
            (filteredExercises.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 py-12 px-4 text-center space-y-2">
                <Layers className="w-7 h-7 text-[#e8e1d2]/35 mx-auto" />
                <p className="text-sm font-medium text-[#f3efe6]">No matching exercises found</p>
                <p className="text-xs text-[#e8e1d2]/60">Try a different search term.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredExercises.map((ex) => {
                  const isSelected = draftEntryId === ex.id;
                  const isLoadingThis =
                    loadingEntryId === ex.id || pendingEntryId === ex.id;
                  const resolved = getPackForEntry(ex);
                  const qCount = resolved?.questions.length ?? ex.questionCount;
                  const tCount = resolved?.topics?.length ?? ex.topics?.length ?? 0;

                  return (
                    <div
                      key={ex.id}
                      className={`group rounded-xl border transition-colors flex items-stretch overflow-hidden ${
                        isSelected
                          ? 'bg-[#1c170e] border-[#d99b26]/75'
                          : 'bg-[#151a24] border-white/10 hover:bg-[#1c2331] hover:border-white/24'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleOpenExercise(ex)}
                        className="flex-1 min-w-0 min-h-[64px] text-left px-3.5 sm:px-4 py-3 flex items-center gap-3 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#f0b949]"
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? 'bg-[#2a2110] border-[#d99b26]/55 text-[#f0b949]'
                              : 'bg-[#0e1116] border-white/10 text-[#f0b949]/85'
                          }`}
                        >
                          {isLoadingThis ? (
                            <Loader2 className="w-4.5 h-4.5 animate-spin text-[#f0b949]" />
                          ) : (
                            <Layers className="w-4.5 h-4.5" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-[#f3efe6] leading-snug truncate">
                            {ex.exercise}
                          </div>
                          <div className="text-xs text-[#e8e1d2]/60 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span>
                              {resolved || ex.source === 'loaded'
                                ? 'Ready to play'
                                : 'Loads from Quizzy'}
                            </span>
                            {qCount ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num text-[#f0b949]/90">{qCount}Q</span>
                              </>
                            ) : null}
                            {tCount > 1 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num">{tCount} topics</span>
                              </>
                            )}
                          </div>
                        </div>

                        <ChevronRight className="w-4.5 h-4.5 text-[#e8e1d2]/40 group-hover:text-[#f0b949] transition-colors shrink-0" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStartExercise(ex)}
                        title={`Start ${ex.exercise}`}
                        aria-label={`Start ${ex.exercise}`}
                        className="px-3 sm:px-3.5 border-l border-white/10 flex items-center justify-center gap-1 text-xs font-semibold text-[#f0b949] hover:bg-[#d99b26] hover:text-[#1a1308] disabled:opacity-45 transition-colors shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span className="hidden sm:inline">Start</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}

          {/* STEP 4: TOPICS */}
          {step === 'topics' && (
            <div className="space-y-2">
              {showAllTopicsRow && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeExercise) setDraftEntryId(activeExercise.id);
                    setDraftTopic('ALL');
                  }}
                  className={`w-full min-h-[58px] text-left rounded-xl border px-3.5 sm:px-4 py-3 transition-colors flex items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-[#f0b949] ${
                    draftEntryId === activeExercise?.id && draftTopic === 'ALL'
                      ? 'bg-[#261e0f] border-[#d99b26] text-[#fff4d4]'
                      : 'bg-[#151a24] border-white/10 text-[#f3efe6] hover:bg-[#1c2331] hover:border-white/24'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        draftEntryId === activeExercise?.id && draftTopic === 'ALL'
                          ? 'bg-[#d99b26] border-[#d99b26] text-[#1a1308]'
                          : 'bg-[#0e1116] border-white/10 text-[#f0b949]'
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">All Topics</div>
                      <div className="text-xs text-[#e8e1d2]/60 mt-0.5 truncate">
                        Mix every question in this exercise
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {totalQuestionsForActive > 0 && (
                      <span className="text-xs font-mono-num text-[#f0b949]">
                        {totalQuestionsForActive}Q
                      </span>
                    )}
                    {draftEntryId === activeExercise?.id && draftTopic === 'ALL' && (
                      <Check className="w-4 h-4 text-[#f0b949]" />
                    )}
                  </div>
                </button>
              )}

              {filteredTopics.map((topic) => {
                const isSelected =
                  draftEntryId === activeExercise?.id && draftTopic === topic;
                const count = topicCounts[topic];
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      if (activeExercise) setDraftEntryId(activeExercise.id);
                      setDraftTopic(topic);
                    }}
                    className={`w-full min-h-[54px] text-left rounded-xl border px-3.5 sm:px-4 py-2.5 transition-colors flex items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-[#f0b949] ${
                      isSelected
                        ? 'bg-[#261e0f] border-[#d99b26] text-[#fff4d4]'
                        : 'bg-[#151a24] border-white/10 text-[#f3efe6] hover:bg-[#1c2331] hover:border-white/24'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-[#d99b26] border-[#d99b26] text-[#1a1308]'
                            : 'bg-[#0e1116] border-white/10 text-[#e8e1d2]/60'
                        }`}
                      >
                        <Tag className="w-4 h-4" />
                      </div>
                      <span className="text-sm font-medium leading-snug break-words min-w-0">
                        {topic}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {count ? (
                        <span className="text-xs font-mono-num text-[#e8e1d2]/75">
                          {count}Q
                        </span>
                      ) : null}
                      {isSelected && <Check className="w-4 h-4 text-[#f0b949]" />}
                    </div>
                  </button>
                );
              })}

              {!showAllTopicsRow && filteredTopics.length === 0 && (
                <div className="rounded-xl border border-dashed border-white/15 py-10 px-4 text-center space-y-1.5">
                  <p className="text-sm font-medium text-[#f3efe6]">No matching topics found</p>
                  <p className="text-xs text-[#e8e1d2]/60">Clear the search to view all topics.</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Footer Bar */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#111620] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center justify-between sm:justify-start gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImport();
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#e8e1d2]/80 hover:text-[#f0b949] transition-colors shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>

            {draftEntry && (
              <div className="text-right sm:text-left min-w-0 truncate">
                <div className="text-xs font-semibold text-[#f3efe6] truncate">
                  {draftEntry.chapter}
                  {draftTopic !== 'ALL' ? ` · ${draftTopic}` : ' · All Topics'}
                </div>
                {totalQuestionsForDraft > 0 && (
                  <div className="text-[11px] font-mono-num text-[#e8e1d2]/55">
                    {draftTopic !== 'ALL' &&
                    draftPack?.questions.filter((q) => q.topic === draftTopic).length
                      ? `${draftPack.questions.filter((q) => q.topic === draftTopic).length}Q selected`
                      : `${totalQuestionsForDraft}Q total`}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!draftEntry || isBusy}
            onClick={() => void handleConfirm()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#d99b26] text-[#1a1308] text-xs sm:text-sm font-bold hover:bg-[#f0b949] active:scale-[0.985] disabled:opacity-45 transition-all whitespace-nowrap shrink-0 shadow-[0_6px_18px_rgba(217,155,38,0.22)]"
          >
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {draftEntry?.source === 'remote' && !draftPack
                ? 'Load Selected'
                : 'Confirm & Play'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
