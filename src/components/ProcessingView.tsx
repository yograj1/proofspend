import React from 'react';
import { Receipt, ReportCurrency } from '../types.ts';
import { formatMoney } from '../lib/money.ts';
import { isProcessing } from '../lib/ledger.ts';
import { ReceiptStatusBadge } from './StatusBadge.tsx';

interface ProcessingViewProps {
  receipts: Receipt[];
  targetCurrency: ReportCurrency;
  onRetryReceipt: (id: string) => void;
  onRemoveReceipt: (id: string) => void;
  onOpenWorkspace: () => void;
}

export const ProcessingView: React.FC<ProcessingViewProps> = ({
  receipts,
  targetCurrency,
  onRetryReceipt,
  onRemoveReceipt,
  onOpenWorkspace,
}) => {
  const activeCount = receipts.filter((r) => isProcessing(r)).length;
  const completedCount = receipts.length - activeCount;
  const progressPct = receipts.length > 0 ? Math.round((completedCount / receipts.length) * 100) : 0;

  return (
    <main className="flex-1 max-w-[960px] w-full mx-auto px-gutter-lg lg:px-page-margin py-gutter-xl flex flex-col gap-gutter-xl">
      <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {activeCount > 0 ? 'Processing receipt batch' : 'Batch processing complete'}
            </h1>
            <p className="text-body-md text-light-on-surface-variant">
              Each receipt runs independently through two-pass Gemini extraction, deterministic
              validation, and historical Frankfurter FX conversion.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWorkspace}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            <span>{activeCount > 0 ? 'Inspect workspace live' : 'Open review workspace'}</span>
            <span className="material-symbols-outlined text-title-md">arrow_forward</span>
          </button>
        </div>

        {/* Deterministic Progress Bar */}
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between text-label-md">
            <span className="text-light-on-surface-variant">
              Completed <span className="font-mono text-light-on-surface">{completedCount}</span> of{' '}
              <span className="font-mono text-light-on-surface">{receipts.length}</span> files
            </span>
            <span className="font-mono text-light-on-surface">{progressPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
            <div
              className="h-full bg-light-primary transition-all duration-surface-enter"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Per-File Status Queue */}
      <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
          <span className="font-label text-label-md text-light-on-surface-variant">
            File processing pipeline
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            Target: {targetCurrency}
          </span>
        </div>

        <ul className="divide-y divide-light-outline-variant">
          {receipts.map((r) => (
            <li
              key={r.id}
              className="px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
            >
              <div className="flex items-center gap-gutter-md min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {r.mimeType === 'application/pdf' ? 'picture_as_pdf' : 'image'}
                  </span>
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-medium text-body-md text-light-on-surface truncate">
                    {r.merchant && r.merchant !== r.fileName ? `${r.merchant} (${r.fileName})` : r.fileName}
                  </span>
                  <span className="text-body-sm text-light-on-surface-variant">
                    {r.fileSizeLabel}
                    {r.pipelineStageDetail ? ` · ${r.pipelineStageDetail}` : ''}
                    {r.failureReason ? ` · ${r.failureReason}` : ''}
                    {r.convertedAmount !== null
                      ? ` · ${formatMoney(r.total, r.currency)} → ${formatMoney(r.convertedAmount, targetCurrency)}`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-gutter-sm">
                <ReceiptStatusBadge status={r.status} flags={r.flags} />
                {r.status === 'failed' && (
                  <button
                    type="button"
                    onClick={() => onRetryReceipt(r.id)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low text-label-md text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-body-md">refresh</span>
                    <span>Retry</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveReceipt(r.id)}
                  aria-label={`Remove ${r.fileName}`}
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-error"
                >
                  <span className="material-symbols-outlined text-title-md">delete</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
};
