import React from 'react';
import { Receipt, ReportCurrency } from '../types.ts';
import { formatMoney } from '../lib/money.ts';
import { ReceiptPreview } from './ReceiptPreview.tsx';
import { ReceiptStatusBadge } from './StatusBadge.tsx';

interface DuplicateModalProps {
  receiptA: Receipt | null;
  receiptB: Receipt | null;
  targetCurrency: ReportCurrency;
  onClose: () => void;
  onKeepAExcludeB: (keepId: string, excludeId: string) => void;
  onKeepBExcludeA: (keepId: string, excludeId: string) => void;
  onKeepBoth: (idA: string, idB: string) => void;
}

export const DuplicateModal: React.FC<DuplicateModalProps> = ({
  receiptA,
  receiptB,
  targetCurrency,
  onClose,
  onKeepAExcludeB,
  onKeepBExcludeA,
  onKeepBoth,
}) => {
  if (!receiptA || !receiptB) return null;

  const dupFlag =
    receiptB.flags.find(
      (f) =>
        f.code === 'EXACT_DUPLICATE' ||
        f.code === 'LIKELY_DUPLICATE' ||
        f.code === 'SIMILAR_RECEIPT'
    ) ||
    receiptA.flags.find(
      (f) =>
        f.code === 'EXACT_DUPLICATE' ||
        f.code === 'LIKELY_DUPLICATE' ||
        f.code === 'SIMILAR_RECEIPT'
    );

  const matchTypeLabel =
    dupFlag?.code === 'EXACT_DUPLICATE'
      ? 'Exact file hash duplicate'
      : dupFlag?.code === 'SIMILAR_RECEIPT'
        ? 'Similar receipt (±1 day)'
        : 'Likely duplicate';

  return (
    <div
      className="fixed inset-0 z-50 bg-light-inverse-surface/45 flex items-center justify-center p-gutter-lg overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Side-by-side duplicate comparison"
    >
      <div className="w-full max-w-[920px] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest flex flex-col overflow-hidden max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col">
            <div className="flex items-center gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Compare duplicate receipts
              </h2>
              <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                {matchTypeLabel}
              </span>
            </div>
            <span className="text-body-sm text-light-on-surface-variant">
              Decide whether to exclude one copy or keep both as distinct expenses.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close duplicate comparison"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        {/* Comparison Grid */}
        <div className="p-gutter-xl overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {[
            { label: 'Receipt A (Existing)', r: receiptA },
            { label: 'Receipt B (Flagged copy)', r: receiptB },
          ].map(({ label, r }) => (
            <div
              key={r.id}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-low/50 p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-title text-title-md text-light-on-surface">{label}</span>
                <ReceiptStatusBadge status={r.status} flags={r.flags} />
              </div>

              <ReceiptPreview receipt={r} heightClass="h-44" />

              <dl className="grid grid-cols-2 gap-y-gutter-sm gap-x-gutter-md text-body-sm">
                <dt className="text-light-on-surface-variant">File</dt>
                <dd className="font-mono text-light-on-surface truncate">{r.fileName}</dd>

                <dt className="text-light-on-surface-variant">Merchant</dt>
                <dd className="font-medium text-light-on-surface">{r.merchant || '—'}</dd>

                <dt className="text-light-on-surface-variant">Date</dt>
                <dd className="font-mono text-light-on-surface">{r.date || '—'}</dd>

                <dt className="text-light-on-surface-variant">Original total</dt>
                <dd className="font-mono text-light-on-surface">
                  {formatMoney(r.total, r.currency)}
                </dd>

                <dt className="text-light-on-surface-variant">Converted ({targetCurrency})</dt>
                <dd className="font-mono text-light-primary font-medium">
                  {formatMoney(r.convertedAmount, targetCurrency)}
                </dd>

                <dt className="text-light-on-surface-variant">File hash</dt>
                <dd className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                  {r.fileHash ? `${r.fileHash.slice(0, 16)}…` : '—'}
                </dd>
              </dl>
            </div>
          ))}
        </div>

        {/* Resolution Actions */}
        <div className="px-gutter-xl py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            data-testid="dup-keep-both-btn"
            onClick={() => onKeepBoth(receiptA.id, receiptB.id)}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface hover:bg-light-surface-container"
          >
            Keep both (not duplicates)
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              data-testid="dup-keep-b-btn"
              onClick={() => onKeepBExcludeA(receiptB.id, receiptA.id)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface hover:bg-light-surface-container"
            >
              Keep B · Exclude A
            </button>

            <button
              type="button"
              data-testid="dup-keep-a-btn"
              onClick={() => onKeepAExcludeB(receiptA.id, receiptB.id)}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
            >
              Keep A · Exclude B
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
