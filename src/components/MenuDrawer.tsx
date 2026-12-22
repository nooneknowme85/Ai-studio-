import { useEffect } from 'react';
import {
  ArrowLeft,
  BookOpen,
  DatabaseBackup,
  FileJson,
  FolderTree,
  Gamepad2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface MenuDrawerProps {
  open: boolean;
  activeView: 'games' | 'studio';
  savedQuizCount: number;
  folderCount: number;
  muted: boolean;
  returnUrl?: string | null;
  onClose: () => void;
  onNavigateGames: () => void;
  onNavigateStudio: (tab?: 'create' | 'library') => void;
  onOpenCatalog: () => void;
  onOpenImport: () => void;
  onOpenBackup: () => void;
  onToggleMute: () => void;
}

export function MenuDrawer({
  open,
  activeView,
  savedQuizCount,
  folderCount,
  muted,
  returnUrl = null,
  onClose,
  onNavigateGames,
  onNavigateStudio,
  onOpenCatalog,
  onOpenImport,
  onOpenBackup,
  onToggleMute,
}: MenuDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Navigation menu"
      className="fixed inset-0 z-50 flex bg-black/72"
      onClick={onClose}
    >
      <nav
        onClick={(e) => e.stopPropagation()}
        className="w-[292px] max-w-[86vw] h-full bg-[#121720] text-[#f3efe6] border-r border-white/12 shadow-2xl flex flex-col animate-modal-rise"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-white/10">
          <div>
            <div className="font-display text-base font-semibold tracking-wider text-[#f0b949]">
              GAME CAFE
            </div>
            <div className="text-[11px] text-[#e8e1d2]/60">
              {savedQuizCount} saved {savedQuizCount === 1 ? 'quiz' : 'quizzes'} · {folderCount}{' '}
              {folderCount === 1 ? 'folder' : 'folders'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#f3efe6]/75 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto dark-scroll p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateGames();
            }}
            className={`w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-colors ${
              activeView === 'games'
                ? 'bg-[#261f11] text-[#ffe59e] border border-[#f0b949]/55'
                : 'text-[#f3efe6]/90 hover:bg-white/8 border border-transparent'
            }`}
          >
            <Gamepad2 className="w-4 h-4 text-[#f0b949] shrink-0" />
            <span>Arcade Home</span>
          </button>

          <button
            type="button"
            data-menu-studio="true"
            onClick={() => {
              onClose();
              onNavigateStudio('create');
            }}
            className={`w-full min-h-[46px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-colors ${
              activeView === 'studio'
                ? 'bg-[#261f11] text-[#ffe59e] border border-[#f0b949]/55'
                : 'text-[#f3efe6]/90 hover:bg-white/8 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Sparkles className="w-4 h-4 text-[#f0b949] shrink-0" />
              <span className="truncate">Quiz Studio</span>
            </span>
            <span className="text-[10.5px] font-mono-num text-[#f0b949]/90 shrink-0">AI</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateStudio('library');
            }}
            className="w-full min-h-[46px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-medium text-[#f3efe6]/90 hover:bg-white/8 transition-colors"
          >
            <span className="flex items-center gap-3 min-w-0">
              <FolderTree className="w-4 h-4 text-[#f0b949] shrink-0" />
              <span className="truncate">My Quiz Folders</span>
            </span>
            <span className="text-[11px] font-mono-num text-[#e8e1d2]/60 shrink-0">
              {savedQuizCount}
            </span>
          </button>

          <div className="my-2 border-t border-white/10" />

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCatalog();
            }}
            className="w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-medium text-[#f3efe6]/90 hover:bg-white/8 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#d99b26] shrink-0" />
            <span>Choose Books &amp; Chapters</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenImport();
            }}
            className="w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-medium text-[#f3efe6]/90 hover:bg-white/8 transition-colors"
          >
            <FileJson className="w-4 h-4 text-[#d99b26] shrink-0" />
            <span>Import Quiz JSON</span>
          </button>

          <button
            type="button"
            data-menu-backup="true"
            onClick={() => {
              onClose();
              onOpenBackup();
            }}
            className="w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-medium text-[#f3efe6]/90 hover:bg-white/8 transition-colors"
          >
            <DatabaseBackup className="w-4 h-4 text-[#5ee0a4] shrink-0" />
            <span>Backup &amp; Restore</span>
          </button>

          <div className="my-2 border-t border-white/10" />

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-medium text-[#f3efe6]/85 hover:bg-white/8 transition-colors"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#e8e1d2]/65 shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#e8e1d2]/85 shrink-0" />
            )}
            <span>{muted ? 'Unmute Sound' : 'Mute Sound'}</span>
          </button>
        </div>

        {returnUrl && (
          <div className="p-3 border-t border-white/10">
            <a
              href={returnUrl}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#19202e] border border-white/14 text-xs font-semibold text-[#f0b949] hover:bg-[#232c3f] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Quizzy</span>
            </a>
          </div>
        )}
      </nav>
    </div>
  );
}
