import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  FolderOpen,
  Layers,
  Loader2,
  Search,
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

interface CatalogPickerModalProps {
  packs: QuizPack[];
  folders?: QuizFolder[];
  remoteEntries?: CatalogEntry[];
  selectedPackId: string;
  selectedTopic: string;
  loadingEntryId?: string | null;
  loadError?: string | null;
  onSelectPackAndTopic: (packId: string, topic: string) => void;
  onLoadRemoteEntry?: (entry: CatalogEntry) => Promise<QuizPack | null>;
  onOpenImport: () => void;
  onClose: () => void;
}

export function CatalogPickerModal({
  packs,
  folders = [],
  remoteEntries = [],
  selectedPackId,
  selectedTopic,
  loadingEntryId = null,
  loadError = null,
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

  const initialPack = packs.find((p) => p.id === selectedPackId) ?? packs[0];
  const initialHierarchy = initialPack ? extractPackHierarchy(initialPack, folders) : null;

  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeBookName, setActiveBookName] = useState<string>(initialHierarchy?.book ?? '');
  const [activeChapterName, setActiveChapterName] = useState<string>(initialHierarchy?.chapter ?? '');
  const [draftEntryId, setDraftEntryId] = useState<string>(
    initialPack ? `pack:${initialPack.id}` : entries[0]?.id ?? ''
  );
  const [draftTopic, setDraftTopic] = useState<string>(selectedTopic || 'ALL');
  const [localError, setLocalError] = useState<string | null>(null);

  const bookGroups = useMemo(
    () => groupCatalogByBook(entries, subjectFilter, searchQuery),
    [entries, subjectFilter, searchQuery]
  );

  // Keep active book/chapter aligned when filtering changes
  useEffect(() => {
    if (bookGroups.length === 0) return;
    const matchBook = bookGroups.find((b) => b.name === activeBookName) ?? bookGroups[0];
    if (matchBook.name !== activeBookName) {
      setActiveBookName(matchBook.name);
      const firstCh = matchBook.chapters[0];
      if (firstCh) {
        setActiveChapterName(firstCh.name);
        const firstEx = firstCh.exercises[0];
        if (firstEx) {
          setDraftEntryId(firstEx.id);
          setDraftTopic('ALL');
        }
      }
      return;
    }
    const matchChapter =
      matchBook.chapters.find((c) => c.name === activeChapterName) ?? matchBook.chapters[0];
    if (matchChapter && matchChapter.name !== activeChapterName) {
      setActiveChapterName(matchChapter.name);
      const firstEx = matchChapter.exercises[0];
      if (firstEx) {
        setDraftEntryId(firstEx.id);
        setDraftTopic('ALL');
      }
    }
  }, [bookGroups, activeBookName, activeChapterName]);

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

  const currentBook = bookGroups.find((b) => b.name === activeBookName) ?? bookGroups[0] ?? null;
  const currentChapter =
    currentBook?.chapters.find((c) => c.name === activeChapterName) ??
    currentBook?.chapters[0] ??
    null;
  const currentEntry =
    entries.find((e) => e.id === draftEntryId) ?? currentChapter?.exercises[0] ?? null;

  const currentPack = useMemo(
    () => (currentEntry?.packId ? packs.find((p) => p.id === currentEntry.packId) ?? null : null),
    [currentEntry, packs]
  );

  const availableTopics = useMemo(() => {
    if (currentPack?.topics && currentPack.topics.length > 1) {
      return currentPack.topics;
    }
    if (currentEntry?.topics && currentEntry.topics.length > 1) {
      return currentEntry.topics;
    }
    return [];
  }, [currentPack, currentEntry]);

  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!currentPack) return counts;
    for (const q of currentPack.questions) {
      if (q.topic) counts[q.topic] = (counts[q.topic] ?? 0) + 1;
    }
    return counts;
  }, [currentPack]);

  const handleConfirm = async () => {
    if (!currentEntry) return;
    setLocalError(null);

    if (currentEntry.source === 'remote' && !currentPack && onLoadRemoteEntry) {
      const loaded = await onLoadRemoteEntry(currentEntry);
      if (!loaded) {
        setLocalError('Could not load this chapter JSON. Check the link or try importing manually.');
        return;
      }
      const nextTopic =
        loaded.topics && loaded.topics.includes(draftTopic) ? draftTopic : 'ALL';
      onSelectPackAndTopic(loaded.id, nextTopic);
      onClose();
      return;
    }

    if (currentEntry.packId) {
      const nextTopic =
        availableTopics.length > 1 && availableTopics.includes(draftTopic) ? draftTopic : 'ALL';
      onSelectPackAndTopic(currentEntry.packId, nextTopic);
      onClose();
    }
  };

  const isBusy = Boolean(loadingEntryId);
  const shownError = localError || loadError;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose subject, book, chapter, exercise, and topic"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-2xl bg-[#151a24] text-[#f3efe6] border border-white/14 shadow-2xl overflow-hidden animate-modal-rise"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 bg-[#111620]">
          <div className="min-w-0">
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#f0b949] truncate">
              Choose Question Source
            </h3>
            <p className="text-xs text-[#e8e1d2]/68 mt-0.5 truncate">
              Subject · Book · Chapter · Exercise
              {availableTopics.length > 1 ? ' · Topic' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close question source picker"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#f3efe6]/75 hover:bg-white/10 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Subject Segmented Bar + Search */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-[#121721] space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#e8e1d2]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search books, chapters, exercises, or topics..."
              aria-label="Search books, chapters, exercises, or topics"
              className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg bg-[#0d1118] border border-white/12 text-xs sm:text-sm text-[#f3efe6] placeholder:text-[#e8e1d2]/40 focus:outline-none focus:border-[#f0b949]"
            />
          </div>

          {subjects.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter by subject"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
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
                    className={`px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#d99b26] text-[#1a1308] font-semibold'
                        : 'bg-white/6 text-[#e8e1d2]/80 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {subj === 'ALL' ? 'All Subjects' : subj}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cascading Picker Body: Book -> Chapter -> Exercise */}
        <div className="flex-1 overflow-y-auto dark-scroll p-4 sm:p-5 space-y-4">
          {shownError && (
            <div className="rounded-lg border border-[#e0584f]/50 bg-[#2a1416]/90 px-3.5 py-2.5 text-xs text-[#ffd7d5]">
              {shownError}
            </div>
          )}

          {bookGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 py-10 px-4 text-center space-y-2.5">
              <p className="text-sm font-medium text-[#f3efe6]">No matching books or chapters found</p>
              <p className="text-xs text-[#e8e1d2]/60">
                Try clearing your search, choosing All Subjects, or importing a JSON chapter pack.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSubjectFilter('ALL');
                }}
                className="px-3.5 py-2 rounded-lg bg-white/10 text-xs font-medium text-[#f3efe6] hover:bg-white/16 transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Step 1: Books */}
              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#e8e1d2]/68 px-0.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#f3efe6]">
                    <BookOpen className="w-3.5 h-3.5 text-[#f0b949]" />
                    <span>1. Book</span>
                  </span>
                  <span className="font-mono-num">{bookGroups.length}</span>
                </div>

                <div className="space-y-1.5 max-h-[190px] lg:max-h-[300px] overflow-y-auto dark-scroll pr-1">
                  {bookGroups.map((book) => {
                    const active = currentBook?.name === book.name;
                    return (
                      <button
                        key={book.name}
                        type="button"
                        onClick={() => {
                          setActiveBookName(book.name);
                          const firstCh = book.chapters[0];
                          setActiveChapterName(firstCh?.name ?? '');
                          const firstEx = firstCh?.exercises[0];
                          setDraftEntryId(firstEx?.id ?? '');
                          setDraftTopic('ALL');
                        }}
                        className={`w-full min-h-[44px] text-left rounded-xl border px-3 py-2.5 transition-colors flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-[#261f11] border-[#f0b949] text-[#fff4d4]'
                            : 'bg-[#10151f] border-white/10 text-[#f3efe6]/88 hover:bg-[#19202e] hover:border-white/25'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-[13px] font-semibold leading-snug truncate">
                            {book.name}
                          </div>
                          <div className="text-[11px] text-[#e8e1d2]/60 mt-0.5 truncate">
                            {book.subject} · {book.chapters.length}{' '}
                            {book.chapters.length === 1 ? 'chapter' : 'chapters'}
                            {book.totalQuestions > 0 ? ` · ${book.totalQuestions}Q` : ''}
                          </div>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#f0b949]' : 'text-[#e8e1d2]/35'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2 & 3: Chapter -> Exercise */}
              <div className="lg:col-span-8 space-y-4">
                {currentBook && (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#e8e1d2]/68 px-0.5">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#f3efe6]">
                          <FolderOpen className="w-3.5 h-3.5 text-[#f0b949]" />
                          <span>2. Chapter</span>
                        </span>
                        <span className="font-mono-num">{currentBook.chapters.length}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[160px] lg:max-h-[170px] overflow-y-auto dark-scroll pr-1">
                        {currentBook.chapters.map((ch) => {
                          const active = currentChapter?.name === ch.name;
                          return (
                            <button
                              key={ch.name}
                              type="button"
                              onClick={() => {
                                setActiveChapterName(ch.name);
                                const firstEx = ch.exercises[0];
                                setDraftEntryId(firstEx?.id ?? '');
                                setDraftTopic('ALL');
                              }}
                              className={`min-h-[44px] text-left rounded-xl border px-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                                active
                                  ? 'bg-[#261f11] border-[#f0b949] text-[#fff4d4]'
                                  : 'bg-[#10151f] border-white/10 text-[#f3efe6]/88 hover:bg-[#19202e] hover:border-white/25'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{ch.name}</div>
                                <div className="text-[11px] text-[#e8e1d2]/60 font-mono-num">
                                  {ch.exercises.length}{' '}
                                  {ch.exercises.length === 1 ? 'exercise' : 'exercises'}
                                  {ch.totalQuestions > 0 ? ` · ${ch.totalQuestions}Q` : ''}
                                </div>
                              </div>
                              {active && <Check className="w-3.5 h-3.5 text-[#f0b949] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {currentChapter && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#e8e1d2]/68 px-0.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#f3efe6]">
                            <Layers className="w-3.5 h-3.5 text-[#f0b949]" />
                            <span>3. Exercise</span>
                          </span>
                          <span className="font-mono-num">{currentChapter.exercises.length}</span>
                        </div>

                        <div className="space-y-1.5">
                          {currentChapter.exercises.map((ex) => {
                            const active = currentEntry?.id === ex.id;
                            const isLoadingThis = loadingEntryId === ex.id;
                            return (
                              <button
                                key={ex.id}
                                type="button"
                                onClick={() => {
                                  setDraftEntryId(ex.id);
                                  setDraftTopic('ALL');
                                }}
                                className={`w-full min-h-[44px] text-left rounded-xl border px-3 py-2.5 transition-colors flex items-center justify-between gap-2 ${
                                  active
                                    ? 'bg-[#261f11] border-[#f0b949] text-[#fff4d4]'
                                    : 'bg-[#10151f] border-white/10 text-[#f3efe6]/88 hover:bg-[#19202e] hover:border-white/25'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-[13px] font-semibold truncate">
                                    {ex.exercise}
                                  </div>
                                  <div className="text-[11px] text-[#e8e1d2]/60 mt-0.5 truncate">
                                    {ex.source === 'remote' ? 'Loads from Quizzy' : 'Ready to play'}
                                    {ex.questionCount ? ` · ${ex.questionCount}Q` : ''}
                                    {ex.topics && ex.topics.length > 1
                                      ? ` · ${ex.topics.length} topics`
                                      : ''}
                                  </div>
                                </div>
                                {isLoadingThis ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-[#f0b949] shrink-0" />
                                ) : active ? (
                                  <Check className="w-4 h-4 text-[#f0b949] shrink-0" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Topic (only rendered when multiple topics exist) */}
          {availableTopics.length > 1 && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#e8e1d2]/68 px-0.5">
                <span className="font-semibold text-[#f3efe6]">4. Topic (optional)</span>
                <span className="font-mono-num">{availableTopics.length} topics</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto dark-scroll pr-1">
                <button
                  type="button"
                  onClick={() => setDraftTopic('ALL')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                    draftTopic === 'ALL'
                      ? 'bg-[#d99b26] border-[#d99b26] text-[#1a1308] font-semibold'
                      : 'bg-[#10151f] border-white/12 text-[#e8e1d2]/85 hover:border-white/30'
                  }`}
                >
                  All topics
                  {currentPack ? ` · ${currentPack.questions.length}Q` : ''}
                </button>
                {availableTopics.map((topic) => {
                  const active = draftTopic === topic;
                  const count = topicCounts[topic];
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setDraftTopic(topic)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs transition-colors text-left ${
                        active
                          ? 'bg-[#d99b26] border-[#d99b26] text-[#1a1308] font-semibold'
                          : 'bg-[#10151f] border-white/12 text-[#e8e1d2]/85 hover:border-white/30'
                      }`}
                    >
                      {topic}
                      {count ? ` · ${count}Q` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-white/10 bg-[#111620] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center justify-between sm:justify-start gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImport();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e8e1d2]/80 hover:text-[#f0b949] transition-colors shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>
            {currentEntry && (
              <span className="text-xs text-[#e8e1d2]/65 truncate">
                {currentEntry.chapter}
                {draftTopic !== 'ALL' ? ` · ${draftTopic}` : ''}
                {currentEntry.questionCount ? ` · ${currentEntry.questionCount}Q` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[40px] rounded-lg border border-white/14 text-xs font-medium text-[#f3efe6]/85 hover:bg-white/8 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!currentEntry || isBusy}
              onClick={() => void handleConfirm()}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 min-h-[40px] rounded-lg bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{currentEntry?.source === 'remote' ? 'Load & Select' : 'Use Selected'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
