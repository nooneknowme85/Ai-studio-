import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileUp,
  Folder,
  X,
} from 'lucide-react';
import { FullBackupPayload, PlayerProgress, QuizFolder, QuizPack } from '../types/game';
import { buildFullBackupPayload, parseFullBackupPayload } from '../lib/quizFolders';
import { downloadJsonFile } from '../lib/storage';

interface BackupRestoreModalProps {
  progress: PlayerProgress;
  folders: QuizFolder[];
  customPacks: QuizPack[];
  usingIndexedDb: boolean;
  onRestore: (payload: FullBackupPayload, mode: 'merge' | 'replace') => Promise<void>;
  onClose: () => void;
}

export function BackupRestoreModal({
  progress,
  folders,
  customPacks,
  usingIndexedDb,
  onRestore,
  onClose,
}: BackupRestoreModalProps) {
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [pendingBackup, setPendingBackup] = useState<FullBackupPayload | null>(null);
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    setError(null);
    const payload = buildFullBackupPayload(progress, folders, customPacks);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(payload, `game-cafe-backup-${dateStamp}.json`);
    setSuccess(
      `Backup exported (${payload.folders.length} folders, ${payload.customPacks.length} quizzes, and progress).`
    );
  };

  const inspectRawBackup = (text: string) => {
    setError(null);
    setSuccess(null);
    setRawText(text);
    if (!text.trim()) {
      setPendingBackup(null);
      return;
    }
    const parsed = parseFullBackupPayload(text);
    if (parsed.error || !parsed.backup) {
      setPendingBackup(null);
      setError(parsed.error || 'Could not validate backup JSON.');
      return;
    }
    setPendingBackup(parsed.backup);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => inspectRawBackup(String(reader.result ?? ''));
    reader.onerror = () => setError('Could not read the backup file.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyRestore = async () => {
    if (!pendingBackup) {
      setError('Upload or paste a valid Game Cafe backup JSON first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onRestore(pendingBackup, restoreMode);
      setSuccess(
        restoreMode === 'merge'
          ? `Merged ${pendingBackup.folders.length} folders, ${pendingBackup.customPacks.length} quizzes, and progress.`
          : `Restored ${pendingBackup.folders.length} folders, ${pendingBackup.customPacks.length} quizzes, and progress.`
      );
      setPendingBackup(null);
      setRawText('');
    } catch {
      setError('Restore failed while saving to browser storage.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Backup and restore"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[#151a24] text-[#f3efe6] border border-white/14 shadow-2xl overflow-hidden animate-modal-rise"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#111620]">
          <div className="flex items-center gap-2.5 min-w-0">
            <DatabaseBackup className="w-4 h-4 text-[#5ee0a4] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#f0b949] truncate">
                Backup &amp; Restore
              </h3>
              <p className="text-xs text-[#e8e1d2]/65 truncate">
                Includes your game progress, all nested folders, and every saved AI quiz
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup and restore"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#f3efe6]/75 hover:bg-white/10 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto dark-scroll p-5 space-y-5">
          {/* Backup Summary + Export */}
          <div className="rounded-xl bg-[#0e131b] border border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#f3efe6]">Export Full Backup</div>
                <div className="text-xs text-[#e8e1d2]/65 mt-0.5 font-mono-num">
                  {folders.length} folders · {customPacks.length} saved quizzes · Best{' '}
                  {progress.bestScore}
                </div>
              </div>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#d99b26] text-[#1a1308] text-xs font-bold hover:bg-[#f0b949] transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup</span>
              </button>
            </div>
            <div className="text-[11px] text-[#e8e1d2]/55">
              Storage engine: {usingIndexedDb ? 'IndexedDB (high capacity)' : 'Browser fallback storage'}
            </div>
          </div>

          {/* Restore Section */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-[#f3efe6]">Restore From Backup</div>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/8">
                <button
                  type="button"
                  onClick={() => setRestoreMode('merge')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    restoreMode === 'merge'
                      ? 'bg-[#f5f0e6] text-[#1a1308]'
                      : 'text-[#e8e1d2]/75 hover:text-white'
                  }`}
                >
                  Merge
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreMode('replace')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    restoreMode === 'replace'
                      ? 'bg-[#c8413d] text-white'
                      : 'text-[#e8e1d2]/75 hover:text-white'
                  }`}
                >
                  Replace
                </button>
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-white/22 bg-white/4 text-xs font-medium text-[#f3efe6] hover:bg-white/8 hover:border-[#f0b949]/60 transition-colors"
            >
              <FileUp className="w-4 h-4 text-[#f0b949]" />
              <span>Choose backup .json file</span>
            </button>

            <textarea
              value={rawText}
              onChange={(e) => inspectRawBackup(e.target.value)}
              rows={4}
              placeholder="Or paste your Game Cafe backup JSON here..."
              className="w-full rounded-xl bg-[#0d1118] border border-white/12 p-3 font-mono text-[11px] leading-relaxed text-[#f3efe6] placeholder:text-[#e8e1d2]/35 focus:outline-none focus:border-[#f0b949]"
            />

            {pendingBackup && (
              <div className="rounded-xl bg-[#16231c] border border-[#5ee0a4]/35 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Folder className="w-4 h-4 text-[#5ee0a4] shrink-0" />
                  <div className="text-xs text-[#d6faea] min-w-0">
                    <div className="font-semibold">Ready to {restoreMode}</div>
                    <div className="text-[11px] opacity-80 font-mono-num truncate">
                      {pendingBackup.folders.length} folders · {pendingBackup.customPacks.length}{' '}
                      quizzes · Best {pendingBackup.progress.bestScore}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleApplyRestore()}
                  className="px-4 py-2 min-h-[38px] rounded-lg bg-[#5ee0a4] text-[#0c1d15] text-xs font-bold hover:bg-[#82ebb9] disabled:opacity-50 transition-colors shrink-0"
                >
                  {busy ? 'Restoring...' : restoreMode === 'merge' ? 'Merge Now' : 'Replace All'}
                </button>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-[#c8413d]/18 border border-[#c8413d]/45 px-3.5 py-2.5 text-xs text-[#ffb8b5]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-start gap-2 rounded-lg bg-[#2e8b63]/20 border border-[#2e8b63]/45 px-3.5 py-2.5 text-xs text-[#8de0ba]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{success}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end px-5 py-3.5 border-t border-white/10 bg-[#111620]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-lg border border-white/14 text-xs font-medium text-[#f3efe6]/85 hover:bg-white/8 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
