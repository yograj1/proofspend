import React, { useRef, useState } from 'react';
import {
  FilterTab,
  Receipt,
  ReportCurrency,
  SpendingPolicy,
  UploadErrorBannerItem,
} from '../types.ts';
import {
  formatMoney,
  formatNumber,
  getCurrencyDecimals,
  isBlockingReceipt,
  isResolved,
  sortReceiptsByReviewPriority,
} from '../lib/ledger.ts';
import { ReceiptStatusBadge } from './StatusBadge.tsx';
import { SpendingSummaryPanel } from './SpendingSummaryPanel.tsx';

interface ReceiptLedgerProps {
  receipts: Receipt[];
  selectedReceiptId: string | null;
  filterTab: FilterTab;
  targetCurrency: ReportCurrency;
  maxReceipts: number;
  policies: SpendingPolicy[];
  uploadErrors: UploadErrorBannerItem[];
  onDismissUploadError: (id: string) => void;
  onSelectReceipt: (id: string) => void;
  onFilterChange: (tab: FilterTab) => void;
  onFilesSelected: (files: FileList | File[]) => void;
  onOpenPolicies: () => void;
  onCompareDuplicate: (receiptId: string) => void;
}

export const ReceiptLedger: React.FC<ReceiptLedgerProps> = ({
  receipts,
  selectedReceiptId,
  filterTab,
  targetCurrency,
  maxReceipts,
  policies,
  uploadErrors,
  onDismissUploadError,
  onSelectReceipt,
  onFilterChange,
  onFilesSelected,
  onOpenPolicies,
  onCompareDuplicate,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  const sorted = sortReceiptsByReviewPriority(receipts);

  const counts = {
    all: receipts.length,
    needs_review: receipts.filter((r) => isBlockingReceipt(r)).length,
    auto_accepted: receipts.filter((r) => isResolved(r) && !isBlockingReceipt(r)).length,
    excluded: receipts.filter((r) => r.status === 'excluded').length,
  };

  const filtered = sorted.filter((r) => {
    if (filterTab === 'all') return true;
    if (filterTab === 'needs_review') return isBlockingReceipt(r);
    if (filterTab === 'auto_accepted') return isResolved(r) && !isBlockingReceipt(r);
    if (filterTab === 'excluded') return r.status === 'excluded';
    return true;
  });

  const enabledPoliciesCount = policies.filter((p) => p.enabled).length;

  const getSecondaryFlagText = (r: Receipt): string | null => {
    if (r.status === 'failed') return r.failureReason || 'Extraction failed';
    if (r.status === 'excluded') return null;
    const blocking = r.flags.filter((f) => f.severity === 'blocking');
    const warnings = r.flags.filter((f) => f.severity === 'warning');
    if (blocking.length > 0) return blocking[0].code.replace(/_/g, ' ').toLowerCase();
    if (warnings.length > 1) return `${warnings.length} warnings`;
    if (warnings.length === 1) {
      const code = warnings[0].code;
      if (code === 'EXACT_DUPLICATE') return 'Exact duplicate';
      if (code === 'LIKELY_DUPLICATE') return 'Likely duplicate';
      if (code === 'SIMILAR_RECEIPT') return 'Similar receipt';
      if (code === 'PARTIAL_LEGIBILITY') return 'Partial legibility';
      if (code === 'TOTAL_MISMATCH') return 'Total mismatch';
      if (code === 'AMBIGUOUS_DATE') return 'Ambiguous date';
      if (code === 'POLICY_VIOLATION') return 'Policy warning';
      return code.replace(/_/g, ' ');
    }
    return null;
  };

  const targetDecimals = getCurrencyDecimals(targetCurrency);

  return (
    <section className="flex flex-col gap-gutter-lg" aria-label="Receipt batch ledger">
      {/* Inline Upload Errors */}
      {uploadErrors.length > 0 && (
        <div className="flex flex-col gap-gutter-sm" role="alert">
          {uploadErrors.map((err) => (
            <div
              key={err.id}
              className="rounded-md border border-light-error bg-light-error-container/50 px-gutter-md py-gutter-sm flex items-start justify-between gap-gutter-sm"
            >
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-title-md text-light-error mt-0.5">
                  error
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-label-lg text-light-on-error-container">
                    {err.title}: {err.fileName}
                  </span>
                  <span className="text-body-sm text-light-on-surface">{err.detail}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismissUploadError(err.id)}
                aria-label="Dismiss error"
                className="text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Compact Batch Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onFilesSelected(e.dataTransfer.files);
          }
        }}
        className={`rounded-md border border-dashed px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md transition-colors duration-state-change ${
          isDragging
            ? 'border-light-primary bg-light-surface-variant/40'
            : 'border-light-outline-variant bg-light-surface-container-lowest'
        }`}
      >
        <div className="flex items-center gap-gutter-md">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-low text-light-primary shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              upload_file
            </span>
          </span>
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">
              Add receipts to this batch
            </span>
            <span className="text-body-sm text-light-on-surface-variant">
              Drop JPG, PNG, or PDF files · up to {maxReceipts} files, 10 MB each
            </span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={receipts.length >= maxReceipts}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            add
          </span>
          <span className="font-label text-label-lg">Select files</span>
        </button>
      </div>

      {/* Status Filter Strip + Summary & Policies Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div
          className="flex flex-wrap items-center gap-gutter-xs"
          role="tablist"
          aria-label="Filter receipts by status"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'all'}
            onClick={() => onFilterChange('all')}
            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-state-change ${
              filterTab === 'all'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span>All</span>
            <span className="font-mono text-label-md">{counts.all}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'needs_review'}
            onClick={() => onFilterChange('needs_review')}
            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-state-change ${
              filterTab === 'needs_review'
                ? 'bg-warning text-on-warning'
                : 'bg-warning-container text-on-warning-container hover:opacity-90'
            }`}
          >
            <span>Needs review</span>
            <span className="font-mono text-label-md">{counts.needs_review}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'auto_accepted'}
            onClick={() => onFilterChange('auto_accepted')}
            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-state-change ${
              filterTab === 'auto_accepted'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span>Verified</span>
            <span className="font-mono text-label-md">{counts.auto_accepted}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'excluded'}
            onClick={() => onFilterChange('excluded')}
            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-state-change ${
              filterTab === 'excluded'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span>Excluded</span>
            <span className="font-mono text-label-md">{counts.excluded}</span>
          </button>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setShowSummary((s) => !s)}
            data-testid="toggle-summary-btn"
            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border text-label-md transition-colors duration-state-change ${
              showSummary
                ? 'bg-light-surface-variant border-light-primary text-light-primary'
                : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              bar_chart
            </span>
            <span>Summary</span>
          </button>

          <button
            type="button"
            onClick={onOpenPolicies}
            data-testid="open-policies-btn"
            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border text-label-md transition-colors duration-state-change ${
              enabledPoliciesCount > 0
                ? 'bg-info-container border-info/30 text-on-info-container'
                : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              rule
            </span>
            <span>
              Policies{enabledPoliciesCount > 0 ? ` (${enabledPoliciesCount})` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Spending Summary */}
      {showSummary && (
        <SpendingSummaryPanel receipts={receipts} targetCurrency={targetCurrency} />
      )}

      {/* Desktop Receipt Ledger Table */}
      <div className="hidden md:block w-full overflow-x-auto rounded-md border border-light-outline-variant bg-light-surface-container-lowest">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
              <th
                scope="col"
                className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant"
              >
                Merchant &amp; file
              </th>
              <th
                scope="col"
                className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant"
              >
                Date
              </th>
              <th
                scope="col"
                className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant text-right"
              >
                Original
              </th>
              <th
                scope="col"
                className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant text-right"
              >
                Converted ({targetCurrency})
              </th>
              <th
                scope="col"
                className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface"
              >
                Status &amp; flags
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-light-outline-variant">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-gutter-lg py-gutter-xl text-center text-body-md text-light-on-surface-variant"
                >
                  No receipts match this filter.
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const isSelected = r.id === selectedReceiptId;
                const isExcluded = r.status === 'excluded';
                const secondaryFlag = getSecondaryFlagText(r);
                const hasDup = Boolean(
                  r.duplicateOfId &&
                    r.flags.some(
                      (f) =>
                        f.code === 'EXACT_DUPLICATE' ||
                        f.code === 'LIKELY_DUPLICATE' ||
                        f.code === 'SIMILAR_RECEIPT'
                    )
                );
                const isAmbiguousDate = r.flags.some((f) => f.code === 'AMBIGUOUS_DATE');

                return (
                  <tr
                    key={r.id}
                    data-testid={`receipt-row-${r.id}`}
                    aria-selected={isSelected}
                    onClick={() => onSelectReceipt(r.id)}
                    className={`cursor-pointer transition-colors duration-state-change ${
                      isSelected
                        ? 'bg-light-surface-variant/45 hover:bg-light-surface-variant/60'
                        : isExcluded
                          ? 'bg-light-surface-container-low/50 hover:bg-light-surface-container-low'
                          : 'hover:bg-light-surface-container-low'
                    }`}
                  >
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col">
                        <span
                          className={`text-body-md font-medium ${
                            isExcluded
                              ? 'text-light-on-surface-variant line-through'
                              : 'text-light-on-surface'
                          }`}
                        >
                          {r.merchant || r.fileName}
                        </span>
                        <span className="text-body-sm text-light-on-surface-variant">
                          {isExcluded
                            ? r.excludedReason || 'Excluded'
                            : `${r.fileName} · ${r.category}`}
                        </span>
                      </div>
                    </td>

                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface-variant whitespace-nowrap">
                      {r.date ? `${r.date}${isAmbiguousDate ? '?' : ''}` : '—'}
                    </td>

                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface-variant text-right whitespace-nowrap">
                      {r.total !== null ? formatMoney(r.total, r.currency) : '—'}
                    </td>

                    <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                      {r.convertedAmount !== null && !isExcluded ? (
                        <div className="flex flex-col items-end">
                          <span className="font-mono text-mono-md text-light-on-surface">
                            {formatNumber(r.convertedAmount, targetDecimals)}
                          </span>
                          <span className="text-body-sm text-light-on-surface-variant">
                            {r.fxSource === 'No conversion'
                              ? 'No conversion'
                              : `×${r.fxRate} · ${r.fxRateDate || ''}`}
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-mono-md text-light-on-surface-variant">
                          —
                        </span>
                      )}
                    </td>

                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col items-start gap-gutter-xs">
                        <ReceiptStatusBadge status={r.status} flags={r.flags} />
                        {secondaryFlag && (
                          <span className="text-body-sm text-warning">{secondaryFlag}</span>
                        )}
                        {hasDup && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCompareDuplicate(r.id);
                            }}
                            className="text-label-sm font-medium text-light-primary underline hover:text-light-primary-container"
                          >
                            Compare duplicate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Receipt Card Stack */}
      <div className="flex flex-col gap-gutter-sm md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg text-center text-body-md text-light-on-surface-variant">
            No receipts match this filter.
          </div>
        ) : (
          filtered.map((r) => {
            const isSelected = r.id === selectedReceiptId;
            const isExcluded = r.status === 'excluded';
            const secondaryFlag = getSecondaryFlagText(r);

            return (
              <button
                key={r.id}
                type="button"
                data-testid={`receipt-card-${r.id}`}
                onClick={() => onSelectReceipt(r.id)}
                className={`w-full text-left rounded-md border p-gutter-md flex flex-col gap-gutter-sm transition-colors duration-state-change ${
                  isSelected
                    ? 'border-light-primary bg-light-surface-variant/35'
                    : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                }`}
              >
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`font-medium text-body-md truncate ${
                        isExcluded
                          ? 'text-light-on-surface-variant line-through'
                          : 'text-light-on-surface'
                      }`}
                    >
                      {r.merchant || r.fileName}
                    </span>
                    <span className="text-body-sm text-light-on-surface-variant truncate">
                      {r.fileName} · {r.date || 'No date'} · {r.category}
                    </span>
                  </div>
                  <ReceiptStatusBadge status={r.status} flags={r.flags} />
                </div>

                <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant/60">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {r.total !== null ? formatMoney(r.total, r.currency) : '—'}
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface font-medium">
                    {r.convertedAmount !== null && !isExcluded
                      ? formatMoney(r.convertedAmount, targetCurrency)
                      : '—'}
                  </span>
                </div>

                {secondaryFlag && (
                  <span className="text-body-sm text-warning">{secondaryFlag}</span>
                )}
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};
