import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  Download,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Home,
  ImagePlus,
  Loader2,
  Menu,
  Pencil,
  Play,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { QuizFolder, QuizPack } from '../types/game';
import {
  formatFolderPath,
  getChildFolders,
  getFolderBreadcrumb,
  getFolderSubtreeIds,
  getPackCountInFolder,
} from '../lib/quizFolders';
import { downloadQuizJson } from '../lib/storage';
import { FolderSaveModal } from './FolderSaveModal';

interface QuizStudioPageProps {
  initialTab?: 'create' | 'library';
  folders: QuizFolder[];
  customPacks: QuizPack[];
  usingIndexedDb: boolean;
  onOpenMenu: () => void;
  onBackToGames: () => void;
  onOpenBackup: () => void;
  onCreateFolder: (
    name: string,
    parentId: string | null
  ) => Promise<{ folder?: QuizFolder; error?: string }>;
  onRenameFolder: (
    folderId: string,
    newName: string
  ) => Promise<{ error?: string }>;
  onMoveFolder: (
    folderId: string,
    targetParentId: string | null
  ) => Promise<{ error?: string }>;
  onDeleteFolder: (
    folderId: string,
    mode: 'move-to-parent' | 'delete-all'
  ) => Promise<void>;
  onSavePack: (pack: QuizPack, folderId: string | null) => Promise<void>;
  onMovePack: (packId: string, folderId: string | null) => Promise<void>;
  onDeletePack: (packId: string) => Promise<void>;
  onPlayPack: (pack: QuizPack) => void;
}

interface TreeNodeProps {
  folder: QuizFolder;
  allFolders: QuizFolder[];
  packs: QuizPack[];
  activeFolderId: string | null;
  expandedIds: Set<string>;
  depth: number;
  onToggleExpand: (id: string) => void;
  onSelect: (id: string) => void;
  onQuickCreateSub: (parentId: string) => void;
}

function FolderTreeNode({
  folder,
  allFolders,
  packs,
  activeFolderId,
  expandedIds,
  depth,
  onToggleExpand,
  onSelect,
  onQuickCreateSub,
}: TreeNodeProps) {
  const children = getChildFolders(allFolders, folder.id);
  const hasChildren = children.length > 0;
  const expanded = expandedIds.has(folder.id);
  const active = activeFolderId === folder.id;
  const count = getPackCountInFolder(packs, allFolders, folder.id, true);

  return (
    <div>
      <div
        className={`group flex items-center gap-1 rounded-lg pr-1.5 transition-colors ${
          active
            ? 'bg-[#261f11] text-[#ffe59e]'
            : 'text-[#e8e1d2]/82 hover:bg-white/6 hover:text-white'
        }`}
        style={{ paddingLeft: `${Math.min(depth * 14, 112) + 6}px` }}
      >
        <button
          type="button"
          onClick={() => hasChildren && onToggleExpand(folder.id)}
          aria-label={hasChildren ? (expanded ? 'Collapse folder' : 'Expand folder') : undefined}
          className={`w-5 h-8 flex items-center justify-center shrink-0 ${
            hasChildren ? 'text-[#e8e1d2]/60 hover:text-[#f0b949]' : 'opacity-0 pointer-events-none'
          }`}
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => onSelect(folder.id)}
          className="flex-1 min-w-0 h-8 flex items-center gap-2 text-left text-xs"
        >
          {active || expanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-[#f0b949] shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-[#f0b949]/80 shrink-0" />
          )}
          <span className="truncate font-medium">{folder.name}</span>
          <span className="ml-auto font-mono-num text-[10.5px] opacity-60 shrink-0">
            {count}
          </span>
        </button>

        <button
          type="button"
          title={`New subfolder inside ${folder.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onQuickCreateSub(folder.id);
          }}
          className="w-6 h-6 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 focus:opacity-100 text-[#e8e1d2]/60 hover:bg-white/10 hover:text-[#f0b949] transition-all shrink-0"
        >
          <FolderPlus className="w-3 h-3" />
        </button>
      </div>

      {hasChildren && expanded && (
        <div>
          {children.map((child) => (
            <FolderTreeNode
              key={child.id}
              folder={child}
              allFolders={allFolders}
              packs={packs}
              activeFolderId={activeFolderId}
              expandedIds={expandedIds}
              depth={depth + 1}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
              onQuickCreateSub={onQuickCreateSub}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function QuizStudioPage({
  initialTab = 'create',
  folders,
  customPacks,
  usingIndexedDb,
  onOpenMenu,
  onBackToGames,
  onOpenBackup,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onSavePack,
  onMovePack,
  onDeletePack,
  onPlayPack,
}: QuizStudioPageProps) {
  const [activeTab, setActiveTab] = useState<'create' | 'library'>(initialTab);

  // Create Quiz (AI) state
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed');
  const [style, setStyle] = useState<'mixed' | 'passage' | 'concise'>('mixed');
  const [destinationFolderId, setDestinationFolderId] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [generatedPack, setGeneratedPack] = useState<QuizPack | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  // Library / Folder Explorer state
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [newSubOpen, setNewSubOpen] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [folderActionError, setFolderActionError] = useState<string | null>(null);

  // Modals inside Studio
  const [folderPickerMode, setFolderPickerMode] = useState<
    | null
    | { kind: 'destination' }
    | { kind: 'move-pack'; pack: QuizPack }
    | { kind: 'move-folder'; folder: QuizFolder }
  >(null);
  const [renamingFolder, setRenamingFolder] = useState<QuizFolder | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deletingFolder, setDeletingFolder] = useState<QuizFolder | null>(null);
  const [deletingPack, setDeletingPack] = useState<QuizPack | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAncestors = (folderId: string | null) => {
    if (!folderId) return;
    const crumbs = getFolderBreadcrumb(folders, folderId);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const c of crumbs) next.add(c.id);
      return next;
    });
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setGenError('Please choose an image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result ?? ''));
      setImageName(file.name);
      setGenError(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerate = async () => {
    setGenError(null);
    if (!topic.trim() && !description.trim() && !imageDataUrl) {
      setGenError('Enter a topic, add a description, or upload a diagram image first.');
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          description,
          count,
          difficulty,
          style,
          imageDataUrl: imageDataUrl ?? undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to generate quiz.');
      }
      const now = Date.now();
      const pack: QuizPack = {
        ...(data as QuizPack),
        folderId: destinationFolderId,
        createdAt: now,
        updatedAt: now,
      };
      setGeneratedPack(pack);
    } catch (err) {
      setGenError((err as Error).message || 'Unable to generate quiz right now.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveGenerated = async (andPlay: boolean) => {
    if (!generatedPack) return;
    const savedPack: QuizPack = {
      ...generatedPack,
      folderId: destinationFolderId,
      updatedAt: Date.now(),
    };
    await onSavePack(savedPack, destinationFolderId);
    if (andPlay) {
      onPlayPack(savedPack);
      return;
    }
    showToast(`Saved "${savedPack.title}" to ${formatFolderPath(folders, destinationFolderId)}.`);
    setActiveFolderId(destinationFolderId);
    expandAncestors(destinationFolderId);
    setGeneratedPack(null);
    setTopic('');
    setDescription('');
    setImageDataUrl(null);
    setImageName(null);
    setActiveTab('library');
  };

  const handleCreateSubInLibrary = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFolderActionError(null);
    const res = await onCreateFolder(newSubName, activeFolderId);
    if (res.error || !res.folder) {
      setFolderActionError(res.error || 'Could not create folder.');
      return;
    }
    setNewSubName('');
    setNewSubOpen(false);
    expandAncestors(res.folder.id);
    showToast(`Created folder "${res.folder.name}".`);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFolder) return;
    const res = await onRenameFolder(renamingFolder.id, renameDraft);
    if (res.error) {
      setFolderActionError(res.error);
      return;
    }
    setRenamingFolder(null);
    setRenameDraft('');
    showToast('Folder renamed.');
  };

  const rootFolders = useMemo(() => getChildFolders(folders, null), [folders]);
  const breadcrumbs = useMemo(
    () => getFolderBreadcrumb(folders, activeFolderId),
    [folders, activeFolderId]
  );

  const visibleSubfolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return folders.filter((f) => f.name.toLowerCase().includes(q));
    }
    return getChildFolders(folders, activeFolderId);
  }, [folders, activeFolderId, searchQuery]);

  const visiblePacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = customPacks.filter((p) => {
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.topics ?? []).some((t) => t.toLowerCase().includes(q))
        );
      }
      if (activeFolderId === null) {
        return !p.folderId;
      }
      return p.folderId === activeFolderId;
    });
    return list.sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
  }, [customPacks, activeFolderId, searchQuery]);

  const destinationLabel = formatFolderPath(folders, destinationFolderId);

  return (
    <main className="w-full h-full flex flex-col bg-[#0e1116] text-[#f3efe6] overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 w-full border-b border-white/10 bg-[#121720]/95 px-3.5 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#18202e] border border-white/14 text-[#f3efe6] hover:bg-[#222d40] transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onBackToGames}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#18202e] border border-white/12 text-xs font-medium text-[#e8e1d2]/90 hover:bg-[#222d40] hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Games</span>
          </button>

          <div className="min-w-0 pl-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#f0b949] shrink-0" />
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#f0b949] truncate">
                Quiz Studio
              </h1>
            </div>
            <p className="text-[11px] text-[#e8e1d2]/60 truncate">
              {customPacks.length} saved {customPacks.length === 1 ? 'quiz' : 'quizzes'} ·{' '}
              {folders.length} {folders.length === 1 ? 'folder' : 'folders'} ·{' '}
              {usingIndexedDb ? 'IndexedDB' : 'Local storage'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenBackup}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-[#16231c] border border-[#5ee0a4]/35 text-xs font-medium text-[#8de0ba] hover:bg-[#1e3127] transition-colors shrink-0 whitespace-nowrap"
        >
          <DatabaseBackup className="w-4 h-4" />
          <span className="hidden sm:inline">Backup &amp; Restore</span>
        </button>
      </header>

      {/* Mode Tabs */}
      <div className="shrink-0 border-b border-white/10 bg-[#10141c] px-3.5 sm:px-6 py-2 flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Quiz Studio sections" className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/6">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            onClick={() => setActiveTab('create')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'create'
                ? 'bg-[#d99b26] text-[#1a1308]'
                : 'text-[#e8e1d2]/80 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Create with AI</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'library'}
            onClick={() => setActiveTab('library')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'library'
                ? 'bg-[#d99b26] text-[#1a1308]'
                : 'text-[#e8e1d2]/80 hover:text-white'
            }`}
          >
            <Folder className="w-3.5 h-3.5" />
            <span>My Folders ({customPacks.length})</span>
          </button>
        </div>

        {toastMsg && (
          <div className="hidden md:inline-flex items-center gap-1.5 text-xs text-[#8de0ba] truncate">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{toastMsg}</span>
          </div>
        )}
      </div>

      {/* Mobile toast banner */}
      {toastMsg && (
        <div className="md:hidden shrink-0 px-3.5 py-2 bg-[#16231c] border-b border-[#5ee0a4]/30 flex items-center gap-2 text-xs text-[#8de0ba]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {/* Workspace Content */}
      {activeTab === 'create' ? (
        <div className="flex-1 overflow-y-auto dark-scroll">
          <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
            {!generatedPack ? (
              <div className="rounded-2xl bg-[#151a24] border border-white/12 p-4 sm:p-6 space-y-5 shadow-xl">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#f7f1e3]">
                    Create a Custom AI Quiz
                  </h2>
                  <p className="text-xs sm:text-sm text-[#e8e1d2]/68 mt-1">
                    Enter your topic and description, choose a folder (with unlimited subfolders), and generate a ready-to-play quiz saved in your browser.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="studio-topic" className="block text-xs font-medium text-[#f3efe6]/90">
                      Topic
                    </label>
                    <input
                      id="studio-topic"
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="e.g. Mitosis and Meiosis, Newton's Laws, Indian Polity"
                      className="w-full h-11 rounded-xl bg-[#0d1118] border border-white/14 px-3.5 text-sm text-[#f3efe6] placeholder:text-[#e8e1d2]/35 focus:outline-none focus:border-[#f0b949]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="studio-description" className="block text-xs font-medium text-[#f3efe6]/90">
                      Description / Notes
                    </label>
                    <textarea
                      id="studio-description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={4}
                      placeholder="Describe what to focus on, exam level (e.g. NEET / JEE), or paste study notes and key facts..."
                      className="w-full rounded-xl bg-[#0d1118] border border-white/14 p-3.5 text-sm leading-relaxed text-[#f3efe6] placeholder:text-[#e8e1d2]/35 focus:outline-none focus:border-[#f0b949]"
                    />
                  </div>

                  {/* Save Destination (Bookmark-Style Folder Picker) */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#f3efe6]/90">
                      Save to Folder
                    </span>
                    <button
                      type="button"
                      id="studio-folder-picker-btn"
                      onClick={() => setFolderPickerMode({ kind: 'destination' })}
                      className="w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0d1118] border border-white/14 hover:border-[#f0b949]/65 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Bookmark className="w-4 h-4 text-[#f0b949] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-[#f3efe6] truncate">
                            {destinationLabel}
                          </div>
                          <div className="text-[11px] text-[#e8e1d2]/55">
                            Tap to pick or create nested subfolders
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#e8e1d2]/50 shrink-0" />
                    </button>
                  </div>

                  {/* Controls Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="studio-count" className="block text-xs text-[#e8e1d2]/75">
                        Questions
                      </label>
                      <select
                        id="studio-count"
                        value={count}
                        onChange={(e) => setCount(Number(e.target.value))}
                        className="w-full h-10 rounded-xl bg-[#0d1118] border border-white/14 px-3 text-xs text-[#f3efe6] focus:outline-none focus:border-[#f0b949]"
                      >
                        <option value={4}>4 questions</option>
                        <option value={5}>5 questions</option>
                        <option value={7}>7 questions</option>
                        <option value={10}>10 questions</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="studio-diff" className="block text-xs text-[#e8e1d2]/75">
                        Difficulty
                      </label>
                      <select
                        id="studio-diff"
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                        className="w-full h-10 rounded-xl bg-[#0d1118] border border-white/14 px-3 text-xs text-[#f3efe6] focus:outline-none focus:border-[#f0b949]"
                      >
                        <option value="mixed">Mixed</option>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="studio-style" className="block text-xs text-[#e8e1d2]/75">
                        Question Style
                      </label>
                      <select
                        id="studio-style"
                        value={style}
                        onChange={(e) => setStyle(e.target.value as typeof style)}
                        className="w-full h-10 rounded-xl bg-[#0d1118] border border-white/14 px-3 text-xs text-[#f3efe6] focus:outline-none focus:border-[#f0b949]"
                      >
                        <option value="mixed">Mixed formats</option>
                        <option value="passage">Long passages</option>
                        <option value="concise">Concise direct</option>
                      </select>
                    </div>
                  </div>

                  {/* Optional diagram upload */}
                  <div className="space-y-1.5">
                    <span className="block text-xs text-[#e8e1d2]/75">
                      Optional diagram image
                    </span>
                    <input
                      ref={imgInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImagePick}
                      className="hidden"
                    />
                    {imageDataUrl ? (
                      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#0d1118] border border-white/14">
                        <img
                          src={imageDataUrl}
                          alt="Uploaded diagram preview"
                          className="w-16 h-12 rounded-lg object-cover bg-white/5 shrink-0"
                        />
                        <span className="text-xs text-[#f3efe6]/85 truncate flex-1">{imageName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setImageDataUrl(null);
                            setImageName(null);
                          }}
                          aria-label="Remove uploaded image"
                          className="p-2 rounded-lg text-[#f27e7a] hover:bg-[#c8413d]/20 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => imgInputRef.current?.click()}
                        className="flex items-center gap-2 min-h-[42px] px-3.5 py-2 rounded-xl border border-dashed border-white/22 text-xs text-[#e8e1d2]/82 hover:bg-white/6 hover:border-[#f0b949]/65 transition-colors"
                      >
                        <ImagePlus className="w-4 h-4 text-[#f0b949]" />
                        <span>Upload diagram (PNG, JPG, WebP · max 4 MB)</span>
                      </button>
                    )}
                  </div>

                  {genError && (
                    <div className="flex items-start gap-2 rounded-xl bg-[#c8413d]/18 border border-[#c8413d]/45 px-3.5 py-2.5 text-xs text-[#ffb8b5]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{genError}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-[11px] text-[#e8e1d2]/55">
                    Powered by your app&apos;s server-side AI configuration in Settings &gt; Secrets.
                  </span>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerate()}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#d99b26] text-[#1a1308] text-sm font-bold hover:bg-[#f0b949] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Crafting quiz...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Generate Quiz</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#151a24] border border-white/12 p-4 sm:p-6 space-y-5 shadow-xl">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-semibold text-[#f0b949]">
                      {generatedPack.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#e8e1d2]/72 mt-1">
                      {generatedPack.description}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-[#5ee0a4] shrink-0">
                    {generatedPack.questions.length} Qs
                  </span>
                </div>

                {/* Confirm / Change Destination Folder */}
                <button
                  type="button"
                  onClick={() => setFolderPickerMode({ kind: 'destination' })}
                  className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#0d1118] border border-white/12 hover:border-[#f0b949]/60 text-xs transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Bookmark className="w-3.5 h-3.5 text-[#f0b949] shrink-0" />
                    <span className="truncate">
                      Folder: <strong className="text-[#ffe59e]">{destinationLabel}</strong>
                    </span>
                  </span>
                  <span className="text-[#f0b949] font-medium shrink-0">Change</span>
                </button>

                <div className="space-y-3 max-h-[380px] overflow-y-auto dark-scroll pr-1">
                  {generatedPack.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#0d1118] border border-white/10 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#e8e1d2]/55">
                        <span>
                          Q{idx + 1} · {q.format} · {q.difficulty}
                        </span>
                        <span className="font-mono-num text-[#5ee0a4]">Answer: {q.correctKey}</span>
                      </div>
                      <p className="text-sm text-[#f3efe6] leading-snug">{q.prompt}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setGeneratedPack(null)}
                    className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium text-[#e8e1d2]/75 hover:bg-white/8 hover:text-white transition-colors"
                  >
                    Generate Another
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadQuizJson(
                          generatedPack,
                          `${generatedPack.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
                        )
                      }
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-white/16 text-xs font-medium text-[#f3efe6] hover:bg-white/8 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveGenerated(false)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl border border-[#f0b949]/55 bg-[#261f11] text-xs font-semibold text-[#ffe59e] hover:bg-[#332917] transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save to Folder</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveGenerated(true)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Save &amp; Play</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* My Folders & Quizzes (Bookmark-Style Infinite Nested Explorer) */
        <div className="flex-1 min-h-0 flex">
          {/* Desktop Left Tree Sidebar */}
          <aside className="hidden lg:flex w-[272px] shrink-0 flex-col border-r border-white/10 bg-[#11151d]">
            <div className="p-3 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#e8e1d2]/85">Folder Tree</span>
              <button
                type="button"
                onClick={() => {
                  setActiveFolderId(null);
                  setNewSubOpen(true);
                  setFolderActionError(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#f0b949] hover:bg-white/8 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Root Folder</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto dark-scroll p-2 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setActiveFolderId(null);
                  setSearchQuery('');
                }}
                className={`w-full h-9 flex items-center gap-2 px-2.5 rounded-lg text-xs transition-colors ${
                  activeFolderId === null
                    ? 'bg-[#261f11] text-[#ffe59e] font-semibold'
                    : 'text-[#e8e1d2]/85 hover:bg-white/6'
                }`}
              >
                <Home className="w-3.5 h-3.5 text-[#f0b949] shrink-0" />
                <span className="truncate">All Folders (Root)</span>
                <span className="ml-auto font-mono-num text-[10.5px] opacity-65">
                  {customPacks.length}
                </span>
              </button>

              {rootFolders.map((folder) => (
                <FolderTreeNode
                  key={folder.id}
                  folder={folder}
                  allFolders={folders}
                  packs={customPacks}
                  activeFolderId={activeFolderId}
                  expandedIds={expandedIds}
                  depth={0}
                  onToggleExpand={toggleExpand}
                  onSelect={(id) => {
                    setActiveFolderId(id);
                    setSearchQuery('');
                    expandAncestors(id);
                  }}
                  onQuickCreateSub={(parentId) => {
                    setActiveFolderId(parentId);
                    expandAncestors(parentId);
                    setNewSubOpen(true);
                    setFolderActionError(null);
                  }}
                />
              ))}

              {rootFolders.length === 0 && (
                <div className="px-3 py-6 text-center text-[11px] text-[#e8e1d2]/45">
                  No folders yet. Create your first folder to organize AI quizzes.
                </div>
              )}
            </div>
          </aside>

          {/* Main Folder Explorer Pane */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Breadcrumbs + Actions */}
            <div className="shrink-0 px-3.5 sm:px-6 py-3 border-b border-white/10 bg-[#121721] space-y-2.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolderId(null);
                    setSearchQuery('');
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md shrink-0 transition-colors ${
                    activeFolderId === null
                      ? 'bg-[#261f11] text-[#ffe59e] font-semibold'
                      : 'text-[#e8e1d2]/75 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>All Folders</span>
                </button>
                {breadcrumbs.map((crumb) => (
                  <div key={crumb.id} className="flex items-center gap-1 shrink-0">
                    <ChevronRight className="w-3.5 h-3.5 text-[#e8e1d2]/35" />
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolderId(crumb.id);
                        setSearchQuery('');
                      }}
                      className={`px-2 py-1 rounded-md max-w-[160px] truncate transition-colors ${
                        crumb.id === activeFolderId
                          ? 'bg-[#261f11] text-[#ffe59e] font-semibold'
                          : 'text-[#e8e1d2]/75 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative w-full sm:flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#e8e1d2]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search folders or saved quizzes..."
                    className="w-full h-10 pl-8 pr-3 rounded-xl bg-[#0d1118] border border-white/12 text-xs text-[#f3efe6] placeholder:text-[#e8e1d2]/40 focus:outline-none focus:border-[#f0b949]"
                  />
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    id="studio-new-subfolder-btn"
                    onClick={() => {
                      setNewSubOpen((v) => !v);
                      setFolderActionError(null);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1b2434] border border-[#f0b949]/40 text-xs font-semibold text-[#ffe59e] hover:bg-[#253147] transition-colors whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>New Subfolder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDestinationFolderId(activeFolderId);
                      setActiveTab('create');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>New Quiz Here</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Inline Create Subfolder */}
            {newSubOpen && (
              <form
                onSubmit={(e) => void handleCreateSubInLibrary(e)}
                className="shrink-0 px-3.5 sm:px-6 py-3 bg-[#18202e] border-b border-white/10 space-y-2"
              >
                <div className="text-[11px] text-[#e8e1d2]/72">
                  Create subfolder inside:{' '}
                  <strong className="text-[#ffe59e]">{formatFolderPath(folders, activeFolderId)}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    placeholder="Enter folder name..."
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#0d1118] border border-white/16 text-xs sm:text-sm text-[#f3efe6] placeholder:text-[#e8e1d2]/38 focus:outline-none focus:border-[#f0b949]"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors shrink-0"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewSubOpen(false);
                      setNewSubName('');
                      setFolderActionError(null);
                    }}
                    className="h-10 px-3 rounded-xl border border-white/14 text-xs text-[#e8e1d2]/80 hover:bg-white/8 shrink-0"
                  >
                    Cancel
                  </button>
                </div>
                {folderActionError && (
                  <p className="text-xs text-[#ffb8b5]">{folderActionError}</p>
                )}
              </form>
            )}

            {/* Folder & Quiz Cards */}
            <div className="flex-1 overflow-y-auto dark-scroll p-3.5 sm:p-6 space-y-6">
              {/* Subfolders section */}
              {visibleSubfolders.length > 0 && (
                <section className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#e8e1d2]/68 uppercase tracking-wider">
                    Subfolders ({visibleSubfolders.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {visibleSubfolders.map((folder) => {
                      const subCount = getChildFolders(folders, folder.id).length;
                      const quizCount = getPackCountInFolder(customPacks, folders, folder.id, true);
                      return (
                        <div
                          key={folder.id}
                          className="rounded-xl bg-[#151a24] border border-white/12 hover:border-[#f0b949]/50 transition-colors p-3 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveFolderId(folder.id);
                              setSearchQuery('');
                              expandAncestors(folder.id);
                            }}
                            className="flex-1 min-w-0 flex items-center gap-3 text-left"
                          >
                            <Folder className="w-5 h-5 text-[#f0b949] fill-[#f0b949]/20 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#f3efe6] truncate">
                                {folder.name}
                              </div>
                              <div className="text-[11px] text-[#e8e1d2]/58 font-mono-num truncate">
                                {subCount} {subCount === 1 ? 'subfolder' : 'subfolders'} · {quizCount}{' '}
                                {quizCount === 1 ? 'quiz' : 'quizzes'}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Rename ${folder.name}`}
                              title="Rename folder"
                              onClick={() => {
                                setRenamingFolder(folder);
                                setRenameDraft(folder.name);
                                setFolderActionError(null);
                              }}
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-[#e8e1d2]/60 hover:bg-white/10 hover:text-white transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${folder.name}`}
                              title="Move folder"
                              onClick={() => setFolderPickerMode({ kind: 'move-folder', folder })}
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-[#e8e1d2]/60 hover:bg-white/10 hover:text-[#f0b949] transition-colors"
                            >
                              <FolderInput className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${folder.name}`}
                              title="Delete folder"
                              onClick={() => setDeletingFolder(folder)}
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-[#f27e7a]/80 hover:bg-[#c8413d]/20 hover:text-[#ff9c98] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Saved Quizzes section */}
              <section className="space-y-2.5">
                <div className="text-xs font-semibold text-[#e8e1d2]/68 uppercase tracking-wider">
                  Saved Quizzes ({visiblePacks.length})
                </div>

                {visiblePacks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/14 py-10 px-4 text-center space-y-3">
                    <Sparkles className="w-6 h-6 text-[#f0b949]/60 mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#f3efe6]">
                        {searchQuery
                          ? 'No matching quizzes found'
                          : activeFolderId
                            ? 'This folder has no quizzes yet'
                            : 'No quizzes saved at root yet'}
                      </p>
                      <p className="text-xs text-[#e8e1d2]/58">
                        Create an AI quiz directly inside this folder or move an existing one here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDestinationFolderId(activeFolderId);
                        setActiveTab('create');
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Create Quiz Here</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visiblePacks.map((pack) => (
                      <div
                        key={pack.id}
                        className="rounded-xl bg-[#151a24] border border-white/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <h3 className="text-sm font-semibold text-[#f3efe6] truncate">
                              {pack.title}
                            </h3>
                            <span className="text-[10.5px] font-mono-num text-[#f0b949] shrink-0">
                              {pack.questions.length}Q
                            </span>
                          </div>
                          {pack.description && (
                            <p className="text-xs text-[#e8e1d2]/65 line-clamp-2">
                              {pack.description}
                            </p>
                          )}
                          <div className="text-[11px] text-[#e8e1d2]/50 truncate">
                            {pack.source === 'generated' ? 'AI Studio' : 'Imported'}
                            {searchQuery ? ` · ${formatFolderPath(folders, pack.folderId)}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlayPack(pack)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Play</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFolderPickerMode({ kind: 'move-pack', pack })}
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-white/14 text-xs font-medium text-[#f3efe6]/85 hover:bg-white/8 transition-colors"
                          >
                            <FolderInput className="w-3.5 h-3.5" />
                            <span>Move</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Export ${pack.title}`}
                            onClick={() =>
                              downloadQuizJson(
                                pack,
                                `${pack.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
                              )
                            }
                            className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/14 text-[#e8e1d2]/80 hover:bg-white/8 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${pack.title}`}
                            onClick={() => setDeletingPack(pack)}
                            className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/14 text-[#f27e7a] hover:bg-[#c8413d]/20 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Bookmark-style Save / Move Folder Modal */}
      {folderPickerMode && (
        <FolderSaveModal
          title={
            folderPickerMode.kind === 'destination'
              ? 'Save Quiz to Folder'
              : folderPickerMode.kind === 'move-pack'
                ? `Move "${folderPickerMode.pack.title}"`
                : `Move Folder "${folderPickerMode.folder.name}"`
          }
          confirmLabel={
            folderPickerMode.kind === 'destination' ? 'Save Here' : 'Move Here'
          }
          folders={folders}
          packs={customPacks}
          initialFolderId={
            folderPickerMode.kind === 'destination'
              ? destinationFolderId
              : folderPickerMode.kind === 'move-pack'
                ? folderPickerMode.pack.folderId ?? null
                : folderPickerMode.folder.parentId ?? null
          }
          blockedFolderId={
            folderPickerMode.kind === 'move-folder' ? folderPickerMode.folder.id : null
          }
          onCreateFolder={onCreateFolder}
          onConfirm={(targetFolderId) => {
            if (folderPickerMode.kind === 'destination') {
              setDestinationFolderId(targetFolderId);
              setFolderPickerMode(null);
            } else if (folderPickerMode.kind === 'move-pack') {
              void onMovePack(folderPickerMode.pack.id, targetFolderId).then(() => {
                showToast(`Moved to ${formatFolderPath(folders, targetFolderId)}.`);
              });
              setFolderPickerMode(null);
            } else {
              void onMoveFolder(folderPickerMode.folder.id, targetFolderId).then((res) => {
                if (res.error) setFolderActionError(res.error);
                else showToast(`Moved "${folderPickerMode.folder.name}".`);
              });
              setFolderPickerMode(null);
            }
          }}
          onClose={() => setFolderPickerMode(null)}
        />
      )}

      {/* Rename Folder Modal */}
      {renamingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRenamingFolder(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleRenameSubmit(e)}
            className="w-full max-w-sm rounded-2xl bg-[#151a24] border border-white/14 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#f0b949]">
                Rename Folder
              </h3>
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#e8e1d2]/70 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#0d1118] border border-white/16 text-sm text-[#f3efe6] focus:outline-none focus:border-[#f0b949]"
            />
            {folderActionError && (
              <p className="text-xs text-[#ffb8b5]">{folderActionError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="px-4 py-2 rounded-lg border border-white/14 text-xs text-[#e8e1d2]/80 hover:bg-white/8"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949]"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Folder Modal */}
      {deletingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setDeletingFolder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#151a24] border border-white/14 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-base font-semibold text-[#f0b949]">
              Delete &ldquo;{deletingFolder.name}&rdquo;?
            </h3>
            <p className="text-xs text-[#e8e1d2]/75 leading-relaxed">
              This folder contains{' '}
              <strong>{Math.max(0, getFolderSubtreeIds(folders, deletingFolder.id).size - 1)}</strong>{' '}
              subfolders and{' '}
              <strong>{getPackCountInFolder(customPacks, folders, deletingFolder.id, true)}</strong>{' '}
              saved quizzes. Choose whether to keep them safely or delete everything inside.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const targetId = deletingFolder.id;
                  const parentId = deletingFolder.parentId ?? null;
                  void onDeleteFolder(targetId, 'move-to-parent').then(() => {
                    if (activeFolderId === targetId) setActiveFolderId(parentId);
                    showToast('Folder removed; contents moved to parent.');
                  });
                  setDeletingFolder(null);
                }}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#261f11] border border-[#f0b949]/50 text-xs font-semibold text-[#ffe59e] hover:bg-[#332917]"
              >
                Keep Quizzes &amp; Move to Parent Folder
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = deletingFolder.id;
                  const parentId = deletingFolder.parentId ?? null;
                  void onDeleteFolder(targetId, 'delete-all').then(() => {
                    if (activeFolderId && getFolderSubtreeIds(folders, targetId).has(activeFolderId)) {
                      setActiveFolderId(parentId);
                    }
                    showToast('Folder and all contents deleted.');
                  });
                  setDeletingFolder(null);
                }}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#c8413d]/25 border border-[#c8413d]/55 text-xs font-semibold text-[#ffb8b5] hover:bg-[#c8413d]/40"
              >
                Delete Folder &amp; Everything Inside
              </button>
              <button
                type="button"
                onClick={() => setDeletingFolder(null)}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl text-xs text-[#e8e1d2]/75 hover:bg-white/8"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Quiz Modal */}
      {deletingPack && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setDeletingPack(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#151a24] border border-white/14 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-base font-semibold text-[#f0b949]">
              Delete Quiz?
            </h3>
            <p className="text-xs text-[#e8e1d2]/75 leading-relaxed">
              Remove <strong className="text-white">{deletingPack.title}</strong> ({deletingPack.questions.length} questions) from IndexedDB?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingPack(null)}
                className="px-4 py-2 rounded-lg border border-white/14 text-xs text-[#e8e1d2]/80 hover:bg-white/8"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deletingPack.id;
                  void onDeletePack(id).then(() => showToast('Quiz deleted.'));
                  setDeletingPack(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#c8413d] text-white text-xs font-bold hover:bg-[#e0524e]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
