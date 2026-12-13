import React, { useState } from 'react';
import { AskQueryAst, AskResult, Receipt, ReportCurrency } from '../types.ts';
import { executeDeterministicQuery, formatMoney } from '../lib/ledger.ts';

interface AskDrawerProps {
  isOpen: boolean;
  receipts: Receipt[];
  targetCurrency: ReportCurrency;
  onClose: () => void;
  onSelectReceiptFromCitation: (receiptId: string) => void;
}

const EXAMPLE_QUESTIONS = [
  'How much did we spend on Travel?',
  'Which merchant received the most money?',
  'Show spending by category',
  'Are there duplicate expenses?',
  'Which receipts have missing tax information?',
  'Which expenses are awaiting verification?',
  'Are any receipts against company policy?',
];

export const AskDrawer: React.FC<AskDrawerProps> = ({
  isOpen,
  receipts,
  targetCurrency,
  onClose,
  onSelectReceiptFromCitation,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [history, setHistory] = useState<AskResult[]>([]);

  if (!isOpen) return null;

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setApiError(null);
    setQuestion(trimmed);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          targetCurrency,
          currentDate: new Date().toISOString().slice(0, 10),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || 'Unable to parse your spending question.');
      }
      const ast = data as AskQueryAst;
      const result = executeDeterministicQuery(trimmed, ast, receipts, targetCurrency);
      setHistory((prev) => [result, ...prev]);
      setQuestion('');
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Failed to contact the spending query service.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-light-inverse-surface/35"
      role="dialog"
      aria-modal="true"
      aria-label="Ask about spending"
    >
      <div className="w-full max-w-[480px] h-full bg-light-surface-container-lowest border-l border-light-outline-variant flex flex-col">
        {/* Drawer Header */}
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Ask about spending
            </h2>
            <span className="text-body-sm text-light-on-surface-variant">
              AI parses intent · Code calculates every total · Cited to receipts
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask about spending drawer"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-lg">
          {/* Example Prompts */}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Example questions
            </span>
            <div className="flex flex-wrap gap-gutter-xs">
              {EXAMPLE_QUESTIONS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  disabled={loading}
                  onClick={() => submitQuestion(ex)}
                  className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-body-sm text-light-on-surface text-left transition-colors duration-state-change disabled:opacity-50"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {/* API Error Banner */}
          {apiError && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container/50 p-gutter-md flex items-start gap-gutter-sm"
            >
              <span className="material-symbols-outlined text-title-md text-light-error mt-0.5">
                error
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-md text-light-on-error-container">
                  Query service error
                </span>
                <span className="text-body-sm text-light-on-surface">{apiError}</span>
              </div>
            </div>
          )}

          {/* Answer History */}
          {history.length === 0 && !loading && (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low/60 p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md text-light-on-surface">
                Grounded deterministic answers only
              </span>
              <p className="text-body-sm text-light-on-surface-variant">
                Every total, average, count, and ranking is calculated directly in code from your
                resolved receipts in {targetCurrency}. Questions about external company policies or
                future forecasts are explicitly declined.
              </p>
            </div>
          )}

          {loading && (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-lg flex items-center gap-gutter-sm text-body-md text-light-on-surface-variant">
              <span className="material-symbols-outlined text-title-md animate-spin text-light-primary">
                progress_activity
              </span>
              <span>Parsing question and querying ledger...</span>
            </div>
          )}

          {history.map((item, idx) => {
            const isRefusal = item.ast.intentType === 'refuse';
            return (
              <article
                key={`${item.question}-${idx}`}
                data-testid={isRefusal ? 'ask-refusal-card' : 'ask-answer-card'}
                className={`rounded-md border p-gutter-lg flex flex-col gap-gutter-md ${
                  isRefusal
                    ? 'border-warning bg-warning-container/35'
                    : 'border-light-outline-variant bg-light-surface-container-lowest'
                }`}
              >
                <span className="text-body-sm text-light-on-surface-variant font-medium">
                  &ldquo;{item.question}&rdquo;
                </span>

                {isRefusal ? (
                  <div className="flex items-start gap-gutter-sm">
                    <span className="material-symbols-outlined text-title-lg text-warning mt-0.5">
                      gpp_maybe
                    </span>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-headline text-title-md text-on-warning-container">
                        {item.displayAnswer}
                      </span>
                      <p className="text-body-sm text-light-on-surface">{item.explanation}</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-headline-md text-light-primary">
                        {item.displayAnswer}
                      </span>
                      {item.explanation && (
                        <p className="text-body-sm text-light-on-surface-variant">
                          {item.explanation}
                        </p>
                      )}
                      <span className="font-mono text-mono-sm text-light-on-surface-variant bg-light-surface-container-low px-gutter-sm py-1 rounded border border-light-outline-variant">
                        {item.ast.interpretedSummary}
                      </span>
                    </div>

                    {item.pendingExcludedCount > 0 && (
                      <div className="text-body-sm text-on-warning-container bg-warning-container/50 px-gutter-sm py-gutter-xs rounded flex items-center gap-gutter-xs">
                        <span className="material-symbols-outlined text-body-md">info</span>
                        <span>
                          {item.pendingExcludedCount} pending receipt
                          {item.pendingExcludedCount === 1 ? '' : 's'} excluded until verified.
                        </span>
                      </div>
                    )}

                    {/* Category Breakdown */}
                    {item.categoryBreakdown && item.categoryBreakdown.length > 0 && (
                      <div className="rounded border border-light-outline-variant divide-y divide-light-outline-variant">
                        {item.categoryBreakdown.map((cb) => (
                          <div
                            key={cb.category}
                            className="px-gutter-md py-gutter-xs flex items-center justify-between text-body-sm"
                          >
                            <span className="text-light-on-surface">
                              {cb.category}{' '}
                              <span className="text-light-on-surface-variant">({cb.count})</span>
                            </span>
                            <span className="font-mono text-light-on-surface">
                              {formatMoney(cb.total, item.unit)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Supporting Receipt Citations */}
                    {item.matchedReceipts.length > 0 && (
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant">
                          Supporting receipts ({item.matchedReceipts.length})
                        </span>
                        <ul className="divide-y divide-light-outline-variant rounded border border-light-outline-variant overflow-hidden">
                          {item.matchedReceipts.map((r) => (
                            <li key={r.id}>
                              <button
                                type="button"
                                data-testid={`ask-citation-${r.id}`}
                                onClick={() => onSelectReceiptFromCitation(r.id)}
                                className="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest hover:bg-light-surface-container-low flex items-center justify-between gap-gutter-sm text-left transition-colors"
                              >
                                <div className="flex flex-col min-w-0">
                                  <span className="text-body-sm font-medium text-light-on-surface truncate">
                                    {r.merchant || r.fileName}
                                  </span>
                                  <span className="text-label-sm text-light-on-surface-variant truncate">
                                    {r.date || 'No date'} · {r.fileName} · {r.category}
                                  </span>
                                </div>
                                <div className="flex items-center gap-gutter-xs shrink-0">
                                  <span className="font-mono text-mono-sm text-light-on-surface">
                                    {formatMoney(
                                      item.ast.useOriginalCurrency ? r.total : r.convertedAmount,
                                      item.ast.useOriginalCurrency ? r.currency : targetCurrency
                                    )}
                                  </span>
                                  <span className="material-symbols-outlined text-body-md text-light-primary">
                                    open_in_new
                                  </span>
                                </div>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>

        {/* Input Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="p-gutter-lg border-t border-light-outline-variant bg-light-surface-container-low flex items-center gap-gutter-sm"
        >
          <input
            type="text"
            data-testid="ask-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about this batch in ${targetCurrency}...`}
            disabled={loading}
            className="flex-1 px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
          />
          <button
            type="submit"
            data-testid="ask-submit-btn"
            disabled={loading || !question.trim()}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-50"
          >
            <span>Ask</span>
            <span className="material-symbols-outlined text-title-md">send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
