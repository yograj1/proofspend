import React from 'react';
import { Receipt, ReportCurrency } from '../types.ts';
import { formatMoney, isBlockingReceipt } from '../lib/ledger.ts';
import { ReceiptStatusBadge } from './StatusBadge.tsx';

interface BlockedGateViewProps {
  receipts: Receipt[];
  targetCurrency: ReportCurrency;
  onInspectReceipt: (id: string) => void;
  onCompareDuplicate: (id: string) => void;
  onBackToWorkspace: () => void;
}

export const BlockedGateView: React.FC<BlockedGateViewProps> = ({
  receipts,
  targetCurrency,
  onInspectReceipt,
  onCompareDuplicate,
  onBackToWorkspace,
}) => {
  const unresolved = receipts.filter((r) => isBlockingReceipt(r));

  return (
    <main className="flex-1 max-w-[880px] w-full mx-auto px-gutter-lg lg:px-page-margin py-gutter-xl flex flex-col gap-gutter-xl">
      {/* Gate Header Banner */}
      <section className="rounded-md border border-warning bg-warning-container/40 p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex items-start gap-gutter-md">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-warning text-on-warning shrink-0">
            <span className="material-symbols-outlined text-headline-md">lock</span>
          </span>
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Cannot finalize report yet — {unresolved.length} item
              {unresolved.length === 1 ? '' : 's'} require resolution
            </h1>
            <p className="text-body-md text-light-on-surface-variant">
              ProofSpend prevents unverified or flagged receipts from silently entering exported
              financial totals. Review, confirm, or exclude each item below to unlock CSV and PDF
              report export.
            </p>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-label-lg text-light-on-surface hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md">arrow_back</span>
            <span>Back to batch workspace</span>
          </button>
        </div>
      </section>

      {/* Unresolved Checklist */}
      <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Unresolved items ({unresolved.length})
          </span>
          <span className="text-body-sm text-light-on-surface-variant">
            Click any item to resolve in the inspector
          </span>
        </div>

        <ul className="divide-y divide-light-outline-variant">
          {unresolved.map((r) => {
            const hasDup = Boolean(
              r.duplicateOfId &&
                r.flags.some(
                  (f) =>
                    f.code === 'EXACT_DUPLICATE' ||
                    f.code === 'LIKELY_DUPLICATE' ||
                    f.code === 'SIMILAR_RECEIPT'
                )
            );
            return (
              <li
                key={r.id}
                className="p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                  <div className="flex items-center gap-gutter-sm flex-wrap">
                    <span className="font-title text-title-md text-light-on-surface">
                      {r.merchant || r.fileName}
                    </span>
                    <ReceiptStatusBadge status={r.status} flags={r.flags} />
                  </div>
                  <span className="text-body-sm text-light-on-surface-variant font-mono">
                    {r.fileName} · {r.date || 'No date'} · {formatMoney(r.total, r.currency)} →{' '}
                    {formatMoney(r.convertedAmount, targetCurrency)}
                  </span>
                  {r.flags.length > 0 && (
                    <span className="text-body-sm text-warning">
                      {r.flags.map((f) => f.title).join(' · ')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-gutter-sm">
                  {hasDup && (
                    <button
                      type="button"
                      data-testid={`gate-compare-${r.id}`}
                      onClick={() => onCompareDuplicate(r.id)}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-primary hover:bg-light-surface-container-low"
                    >
                      <span className="material-symbols-outlined text-title-md">compare</span>
                      <span>Compare duplicate</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid={`gate-inspect-${r.id}`}
                    onClick={() => onInspectReceipt(r.id)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
                  >
                    <span>Inspect &amp; resolve</span>
                    <span className="material-symbols-outlined text-title-md">arrow_forward</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
};
