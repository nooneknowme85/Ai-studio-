import { useEffect, useState } from 'react';
import { Loader2, Sparkles, X, AlertCircle } from 'lucide-react';
import { DeepExplanation, QuizQuestion } from '../types/game';

interface ExplainModalProps {
  question: QuizQuestion;
  loading: boolean;
  error: string | null;
  explanation: DeepExplanation | null;
  onRetry: () => void;
  onClose: () => void;
}

export function ExplainModal({
  question,
  loading,
  error,
  explanation,
  onRetry,
  onClose,
}: ExplainModalProps) {
  const [slowWait, setSlowWait] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlowWait(false);
      return;
    }
    const id = window.setTimeout(() => setSlowWait(true), 2500);
    return () => window.clearTimeout(id);
  }, [loading]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Deep explanation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl bg-[#f5f0e6] text-[#1e1b17] border border-[#d5c8b0] shadow-2xl overflow-hidden animate-modal-rise"
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#dfd4be] bg-[#efe8da]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#c48715]" />
            <h3 className="font-display text-lg font-semibold tracking-wide text-[#1e1b17]">
              Deep Explanation
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#5b5346] hover:bg-[#e1d6c1] hover:text-[#1e1b17] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto vellum-scroll p-6 space-y-5">
          <div className="text-sm text-[#5b5346] leading-relaxed border-b border-[#e4dac6] pb-3">
            <span className="font-semibold text-[#1e1b17]">Question:</span> {question.prompt}
          </div>

          {loading && (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
              <Loader2 className="w-7 h-7 text-[#c48715] animate-spin" />
              <p className="text-sm font-medium text-[#1e1b17]">
                {slowWait
                  ? 'Loading resources, please wait — your internet is slow'
                  : 'Thinking through every step...'}
              </p>
              <p className="text-xs text-[#6a6152] max-w-sm">
                Breaking down the correct reasoning and why the closest distractor misses the mark.
              </p>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl bg-[#faeae9] border border-[#c8413d]/45 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-[#6d1f1d] text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="px-3.5 py-2 rounded-lg bg-[#1e1b17] text-[#f5f0e6] text-xs font-semibold hover:bg-[#342e26] transition-colors"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && explanation && (
            <div className="space-y-5">
              <div>
                <h4 className="text-xs font-semibold text-[#5b5346] mb-1.5">Summary</h4>
                <p className="text-[15px] leading-[1.6] text-[#1e1b17] font-medium">
                  {explanation.summary}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#5b5346] mb-2">Step-by-step reasoning</h4>
                <ol className="space-y-2.5">
                  {explanation.stepByStep.map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-[14.5px] leading-[1.58] text-[#2a251f]">
                      <span className="font-mono-num text-xs font-bold text-[#c48715] mt-1 shrink-0">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl bg-[#ece4d4] border border-[#d8cbb2] p-4">
                <h4 className="text-xs font-semibold text-[#5b5346] mb-1">Watch out for this distractor</h4>
                <p className="text-[14px] leading-[1.58] text-[#2a251f]">{explanation.distractorNote}</p>
              </div>

              <div className="rounded-xl bg-[#e7f2ec] border border-[#2e8b63]/35 p-4">
                <h4 className="text-xs font-semibold text-[#1d5e42] mb-1">Rule of thumb</h4>
                <p className="text-[14px] leading-[1.58] text-[#154531] font-medium">
                  {explanation.memoryAnchor}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end px-6 py-3.5 border-t border-[#dfd4be] bg-[#efe8da]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#1e1b17] text-[#f5f0e6] text-xs font-semibold hover:bg-[#332e27] transition-colors"
          >
            Back to battle
          </button>
        </div>
      </div>
    </div>
  );
}
