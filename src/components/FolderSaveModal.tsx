import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronRight,
  Folder,
  FolderPlus,
  Home,
  Search,
  X,
} from 'lucide-react';
import { QuizFolder, QuizPack } from '../types/game';
import {
  formatFolderPath,
  getChildFolders,
  getFolderBreadcrumb,
  getPackCountInFolder,
  wouldCreateFolderCycle,
} from '../lib/quizFolders';

interface FolderSaveModalProps {
  title?: string;
  confirmLabel?: string;
  folders: QuizFolder[];
  packs: QuizPack[];
  initialFolderId?: string | null;
  /** Prevent selecting a folder or its subtree (used when moving a folder). */
  blockedFolderId?: string | null;
  onCreateFolder: (name: string, parentId: string | null) => Promise<{ folder?: QuizFolder; error?: string }>;
  onConfirm: (folderId: string | null) => void;
  onClose: () => void;
}

export function FolderSaveModal({
  title = 'Save to Folder',
  confirmLabel = 'Save Here',
  folders,
  packs,
  initialFolderId = null,
  blockedFolderId = null,
  onCreateFolder,
  onConfirm,
  onClose,
}: FolderSaveModalProps) {
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(initialFolderId ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [creatingSub, setCreatingSub] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savingFolder, setSavingFolder] = useState(false);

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

  const breadcrumbs = useMemo(
    () => getFolderBreadcrumb(folders, currentFolderId),
    [folders, currentFolderId]
  );

  const visibleFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? folders.filter((f) => f.name.toLowerCase().includes(q))
      : getChildFolders(folders, currentFolderId);

    return list.filter((f) => {
      if (!blockedFolderId) return true;
      return !wouldCreateFolderCycle(folders, blockedFolderId, f.id);
    });
  }, [folders, currentFolderId, searchQuery, blockedFolderId]);

  const handleCreate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setError('Enter a folder name.');
      return;
    }
    setSavingFolder(true);
    const res = await onCreateFolder(trimmed, currentFolderId);
    setSavingFolder(false);
    if (res.error || !res.folder) {
      setError(res.error || 'Could not create folder.');
      return;
    }
    setNewFolderName('');
    setCreatingSub(false);
    setSearchQuery('');
    // Drill right into the newly created subfolder just like bookmark saving!
    setCurrentFolderId(res.folder.id);
  };

  const currentPathLabel = formatFolderPath(folders, currentFolderId);
  const isCurrentBlocked = Boolean(
    blockedFolderId && currentFolderId && wouldCreateFolderCycle(folders, blockedFolderId, currentFolderId)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/78 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-[#151a24] text-[#f3efe6] border border-white/14 shadow-2xl overflow-hidden animate-modal-rise"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#111620]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bookmark className="w-4 h-4 text-[#f0b949] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-[#f0b949] truncate">
                {title}
              </h3>
              <p className="text-[11px] text-[#e8e1d2]/62 truncate">
                Create unlimited subfolders and choose where to save
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close folder picker"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#f3efe6]/75 hover:bg-white/10 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Breadcrumb bar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-white/10 bg-[#121721] space-y-2.5">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs">
            <button
              type="button"
              onClick={() => {
                setCurrentFolderId(null);
                setSearchQuery('');
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md shrink-0 transition-colors ${
                currentFolderId === null
                  ? 'bg-[#261f11] text-[#ffe59e] font-semibold'
                  : 'text-[#e8e1d2]/75 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>All Folders</span>
            </button>
            {breadcrumbs.map((crumb) => {
              const active = crumb.id === currentFolderId;
              return (
                <div key={crumb.id} className="flex items-center gap-1 shrink-0">
                  <ChevronRight className="w-3.5 h-3.5 text-[#e8e1d2]/35" />
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(crumb.id);
                      setSearchQuery('');
                    }}
                    className={`px-2 py-1 rounded-md max-w-[160px] truncate transition-colors ${
                      active
                        ? 'bg-[#261f11] text-[#ffe59e] font-semibold'
                        : 'text-[#e8e1d2]/75 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#e8e1d2]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find folder..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#0d1118] border border-white/12 text-xs text-[#f3efe6] placeholder:text-[#e8e1d2]/40 focus:outline-none focus:border-[#f0b949]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatingSub((v) => !v);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#1d2534] border border-[#f0b949]/40 text-xs font-medium text-[#ffe59e] hover:bg-[#273145] transition-colors shrink-0 whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Subfolder</span>
            </button>
          </div>
        </div>

        {/* Inline Create Subfolder Form */}
        {creatingSub && (
          <form
            onSubmit={handleCreate}
            className="px-4 sm:px-5 py-3 bg-[#19202e] border-b border-white/10 space-y-2"
          >
            <div className="text-[11px] text-[#e8e1d2]/72 truncate">
              Creating inside: <span className="text-[#ffe59e] font-medium">{currentPathLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Botany, Revision, Unit 2)"
                className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-[#0d1118] border border-white/16 text-xs text-[#f3efe6] placeholder:text-[#e8e1d2]/40 focus:outline-none focus:border-[#f0b949]"
              />
              <button
                type="submit"
                disabled={savingFolder}
                className="h-10 px-4 rounded-lg bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] disabled:opacity-50 transition-colors shrink-0"
              >
                Create
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="mx-4 sm:mx-5 mt-3 flex items-start gap-2 rounded-lg bg-[#c8413d]/18 border border-[#c8413d]/45 px-3 py-2 text-xs text-[#ffb8b5]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Subfolders list */}
        <div className="flex-1 overflow-y-auto dark-scroll p-3 sm:p-4 space-y-1.5 min-h-[180px]">
          {visibleFolders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/12 py-8 px-4 text-center space-y-2">
              <Folder className="w-6 h-6 text-[#e8e1d2]/30 mx-auto" />
              <p className="text-xs text-[#e8e1d2]/65">
                {searchQuery
                  ? 'No folders match your search.'
                  : 'No subfolders here yet. Save directly in this folder or tap New Subfolder.'}
              </p>
            </div>
          ) : (
            visibleFolders.map((folder) => {
              const directKids = getChildFolders(folders, folder.id).length;
              const quizCount = getPackCountInFolder(packs, folders, folder.id, true);
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    setCurrentFolderId(folder.id);
                    setSearchQuery('');
                  }}
                  className="w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#10151f] border border-white/10 hover:bg-[#19202e] hover:border-[#f0b949]/45 transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Folder className="w-4 h-4 text-[#f0b949] fill-[#f0b949]/20 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-medium text-[#f3efe6] truncate">
                        {folder.name}
                      </div>
                      <div className="text-[11px] text-[#e8e1d2]/55 font-mono-num truncate">
                        {searchQuery ? `${formatFolderPath(folders, folder.parentId)} · ` : ''}
                        {directKids} {directKids === 1 ? 'subfolder' : 'subfolders'} · {quizCount}{' '}
                        {quizCount === 1 ? 'quiz' : 'quizzes'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#e8e1d2]/45 shrink-0" />
                </button>
              );
            })
          )}
        </div>

        {/* Footer confirm */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#111620] space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-[#e8e1d2]/75 min-w-0">
            <Check className="w-3.5 h-3.5 text-[#5ee0a4] shrink-0" />
            <span className="truncate">
              Destination: <strong className="text-[#ffe59e]">{currentPathLabel}</strong>
            </span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[42px] rounded-lg border border-white/14 text-xs font-medium text-[#f3efe6]/85 hover:bg-white/8 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isCurrentBlocked}
              onClick={() => onConfirm(currentFolderId)}
              className="px-5 py-2 min-h-[42px] rounded-lg bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
