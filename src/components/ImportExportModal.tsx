import { useRef, useState } from 'react';
import { Download, FileUp, Trash2, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { QuizPack } from '../types/game';
import {
  downloadQuizJson,
  parseAndValidateQuizJson,
  SAMPLE_JSON_TEMPLATE,
} from '../lib/storage';

interface ImportExportModalProps {
  packs: QuizPack[];
  onImportPack: (pack: QuizPack) => void;
  onDeletePack: (packId: string) => void;
  onSelectPack: (packId: string) => void;
  onClose: () => void;
}

export function ImportExportModal({
  packs,
  onImportPack,
  onDeletePack,
  onSelectPack,
  onClose,
}: ImportExportModalProps) {
  const [rawJson, setRawJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeTab, setActiveTab] = useState<'import' | 'library'>('import');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const readJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setRawJson(content);
      setError(null);
      setSuccessMsg(null);
    };
    reader.onerror = () => {
      setError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleValidateAndImport = (textToParse: string) => {
    setError(null);
    setSuccessMsg(null);
    if (!textToParse.trim()) {
      setError('Paste a quiz JSON object or upload a .json file first.');
      return;
    }
    const result = parseAndValidateQuizJson(textToParse);
    if (result.error || !result.pack) {
      setError(result.error || 'Could not validate JSON.');
      return;
    }
    onImportPack(result.pack);
    onSelectPack(result.pack.id);
    const topicCount = result.pack.topics?.length ?? 0;
    const skipped = result.pack.skippedCount ?? 0;
    const topicPart = topicCount > 1 ? ` across ${topicCount} topics` : '';
    const skippedPart =
      skipped > 0
        ? ` (${skipped} incomplete ${skipped === 1 ? 'question' : 'questions'} skipped)`
        : '';
    setSuccessMsg(
      `Imported "${result.pack.title}" — ${result.pack.questions.length} questions${topicPart}${skippedPart}.`
    );
    setRawJson('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readJsonFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setError('Please drop a .json quiz file.');
      return;
    }
    readJsonFile(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import and export quiz JSON"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#161b24] text-[#f3efe6] border border-white/12 shadow-2xl overflow-hidden animate-modal-rise"
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h3 className="font-display text-lg font-semibold tracking-wide text-[#f0b949]">
              Quiz Pack Library
            </h3>
            <p className="text-xs text-[#f3efe6]/65 mt-0.5">
              Supports chaptered site JSON, sectioned packs, and flat question arrays.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close library"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#f3efe6]/70 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Control */}
        <div className="px-6 pt-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/8">
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'import'
                  ? 'bg-[#f5f0e6] text-[#1e1b17]'
                  : 'text-[#f3efe6]/75 hover:text-white'
              }`}
            >
              Import JSON
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'library'
                  ? 'bg-[#f5f0e6] text-[#1e1b17]'
                  : 'text-[#f3efe6]/75 hover:text-white'
              }`}
            >
              Saved Packs ({packs.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto dark-scroll px-6 py-4 space-y-4">
          {activeTab === 'import' ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 bg-white/6 text-xs font-medium text-[#f3efe6] hover:bg-white/12 transition-colors whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Upload .json file</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRawJson(JSON.stringify(SAMPLE_JSON_TEMPLATE, null, 2));
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#f3efe6]/85 hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Load sample template
                </button>

                <button
                  type="button"
                  onClick={() => downloadQuizJson(SAMPLE_JSON_TEMPLATE, 'game-cafe-sample-pack.json')}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f0b949] hover:underline whitespace-nowrap ml-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download template</span>
                </button>
              </div>

              <div
                className="space-y-1.5"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                <label htmlFor="quiz-json-input" className="block text-xs text-[#f3efe6]/70">
                  Paste or drop a <code className="font-mono text-[#f0b949]">.json</code> file (supports{' '}
                  <code className="font-mono text-[#f0b949]">chapters[].topics[].questions</code>,{' '}
                  <code className="font-mono text-[#f0b949]">image_url</code>,{' '}
                  <code className="font-mono text-[#f0b949]">explanation_image</code>, and numeric{' '}
                  <code className="font-mono text-[#f0b949]">correct</code> 0–3)
                </label>
                <textarea
                  id="quiz-json-input"
                  value={rawJson}
                  onChange={(e) => {
                    setRawJson(e.target.value);
                    setError(null);
                  }}
                  placeholder='{ "chapters": [{ "topics": [{ "topic": "...", "questions": [...] }] }] }'
                  rows={10}
                  className={`w-full rounded-xl bg-[#0e1218] border p-3.5 font-mono text-xs leading-relaxed text-[#f3efe6] placeholder:text-[#f3efe6]/30 focus:outline-none transition-colors ${
                    isDragging
                      ? 'border-[#f0b949] bg-[#161c26]'
                      : 'border-white/12 focus:border-[#d99b26]'
                  }`}
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-[#c8413d]/18 border border-[#c8413d]/45 px-3.5 py-2.5 text-xs text-[#ffb8b5]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-start gap-2 rounded-lg bg-[#2e8b63]/20 border border-[#2e8b63]/45 px-3.5 py-2.5 text-xs text-[#8de0ba]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}
            </>
          ) : (
            <div className="divide-y divide-white/10">
              {packs.map((pack) => (
                <div key={pack.id} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#f3efe6] truncate">{pack.title}</div>
                    <div className="text-xs text-[#f3efe6]/60 mt-0.5 tabular-nums">
                      {pack.questions.length} questions
                      {(pack.topics?.length ?? 0) > 1 ? ` · ${pack.topics!.length} topics` : ''} ·{' '}
                      {pack.source === 'builtin'
                        ? 'Built-in'
                        : pack.source === 'generated'
                          ? 'Generated'
                          : 'Imported'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        downloadQuizJson(
                          pack,
                          `${pack.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
                        )
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-[#f3efe6] hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export JSON</span>
                    </button>
                    {pack.source !== 'builtin' && (
                      <button
                        type="button"
                        onClick={() => onDeletePack(pack.id)}
                        aria-label={`Delete ${pack.title}`}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-white/12 text-[#f27e7a] hover:bg-[#c8413d]/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[#f3efe6]/75 hover:text-white transition-colors"
          >
            Close
          </button>
          {activeTab === 'import' && (
            <button
              type="button"
              onClick={() => handleValidateAndImport(rawJson)}
              className="px-4 py-2 rounded-lg bg-[#d99b26] text-[#1a1409] text-xs font-semibold hover:bg-[#f0b949] transition-colors whitespace-nowrap"
            >
              Validate &amp; Save Pack
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
