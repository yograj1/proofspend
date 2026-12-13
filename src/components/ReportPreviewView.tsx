import React from 'react';
import { Receipt, ReportCurrency } from '../types.ts';
import {
  computeBatchSummary,
  formatMoney,
  formatNumber,
  isBlockingReceipt,
  isResolved,
} from '../lib/ledger.ts';

interface ReportPreviewViewProps {
  batchName: string;
  receipts: Receipt[];
  targetCurrency: ReportCurrency;
  onBatchNameChange: (name: string) => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onBackToWorkspace: () => void;
}

export const ReportPreviewView: React.FC<ReportPreviewViewProps> = ({
  batchName,
  receipts,
  targetCurrency,
  onBatchNameChange,
  onExportCsv,
  onExportPdf,
  onBackToWorkspace,
}) => {
  const summary = computeBatchSummary(receipts, targetCurrency);
  const included = receipts.filter((r) => isResolved(r) && !isBlockingReceipt(r));
  const excluded = receipts.filter((r) => r.status === 'excluded');

  return (
    <main className="flex-1 max-w-[1120px] w-full mx-auto px-gutter-lg lg:px-page-margin py-gutter-xl flex flex-col gap-gutter-xl">
      {/* Verified Header & Export Actions */}
      <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl flex flex-wrap items-start justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm flex-1 min-w-[260px]">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-md">
              <span className="material-symbols-outlined text-body-sm">verified</span>
              <span>Verified &amp; reconciled</span>
            </span>
            <span className="text-body-sm text-light-on-surface-variant">
              Period: {summary.reportingPeriod}
            </span>
          </div>

          <label className="flex flex-col gap-1 max-w-[460px]">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Report batch name
            </span>
            <input
              type="text"
              value={batchName}
              onChange={(e) => onBatchNameChange(e.target.value)}
              className="font-headline text-headline-md text-light-on-surface bg-light-surface-container-low border border-light-outline-variant rounded px-gutter-md py-gutter-xs focus:outline-none focus:border-light-primary"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md">arrow_back</span>
            <span>Back to workspace</span>
          </button>

          <button
            type="button"
            data-testid="export-csv-btn"
            onClick={onExportCsv}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-primary bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-variant/40 font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-title-md">table_view</span>
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            data-testid="export-pdf-btn"
            onClick={onExportPdf}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-title-md">picture_as_pdf</span>
            <span>Download PDF report</span>
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Verified grand total
          </span>
          <span
            data-testid="report-grand-total"
            className="font-mono text-headline-md text-light-primary"
          >
            {formatMoney(summary.confirmedTotal, targetCurrency)}
          </span>
        </div>

        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Included receipts
          </span>
          <span className="font-mono text-headline-md text-light-on-surface">
            {summary.resolvedCount}
          </span>
        </div>

        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Excluded items
          </span>
          <span className="font-mono text-headline-md text-light-on-surface-variant">
            {summary.excludedCount}
          </span>
        </div>

        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Source currencies
          </span>
          <span className="font-mono text-headline-md text-light-on-surface">
            {summary.originalByCurrency.length}
          </span>
        </div>
      </section>

      {/* Original Currency Groups & Category Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
          <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant">
            <h2 className="font-title text-title-md text-light-on-surface">
              Original totals grouped by currency
            </h2>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant text-label-sm text-light-on-surface-variant">
                <th className="px-gutter-lg py-gutter-sm">Currency</th>
                <th className="px-gutter-lg py-gutter-sm text-right">Receipts</th>
                <th className="px-gutter-lg py-gutter-sm text-right">Original sum</th>
                <th className="px-gutter-lg py-gutter-sm text-right">Converted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant text-body-sm">
              {summary.originalByCurrency.map((grp) => (
                <tr key={grp.currency}>
                  <td className="px-gutter-lg py-gutter-sm font-mono font-medium">{grp.currency}</td>
                  <td className="px-gutter-lg py-gutter-sm font-mono text-right">{grp.count}</td>
                  <td className="px-gutter-lg py-gutter-sm font-mono text-right">
                    {formatMoney(grp.originalTotal, grp.currency)}
                  </td>
                  <td className="px-gutter-lg py-gutter-sm font-mono text-right text-light-primary">
                    {formatMoney(grp.convertedTotal, targetCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
          <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant">
            <h2 className="font-title text-title-md text-light-on-surface">
              Category breakdown ({targetCurrency})
            </h2>
          </div>
          <div className="p-gutter-lg flex flex-col gap-gutter-sm">
            {summary.categories.map((cat) => (
              <div key={cat.category} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-body-sm">
                  <span className="font-medium text-light-on-surface">
                    {cat.category}{' '}
                    <span className="font-normal text-light-on-surface-variant">({cat.count})</span>
                  </span>
                  <span className="font-mono text-light-on-surface">
                    {formatMoney(cat.total, targetCurrency)} · {formatNumber(cat.percentage, 1)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                  <div
                    className="h-full bg-light-primary rounded-full"
                    style={{ width: `${Math.max(2, cat.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Itemized Verified Ledger */}
      <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface">
            Verified receipts &amp; FX provenance ({included.length})
          </h2>
          <span className="text-body-sm text-light-on-surface-variant">
            Identical calculations exported to CSV and PDF
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant text-label-md text-light-on-surface-variant bg-light-surface-container-low/50">
                <th className="px-gutter-md py-gutter-sm">Date</th>
                <th className="px-gutter-md py-gutter-sm">Merchant &amp; file</th>
                <th className="px-gutter-md py-gutter-sm">Category</th>
                <th className="px-gutter-md py-gutter-sm text-right">Original</th>
                <th className="px-gutter-md py-gutter-sm">FX rate &amp; source</th>
                <th className="px-gutter-md py-gutter-sm text-right">
                  Converted ({targetCurrency})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant text-body-sm">
              {included.map((r) => (
                <tr key={r.id}>
                  <td className="px-gutter-md py-gutter-sm font-mono whitespace-nowrap">
                    {r.date}
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <div className="flex flex-col">
                      <span className="font-medium text-light-on-surface">{r.merchant}</span>
                      <span className="text-label-sm text-light-on-surface-variant">
                        {r.fileName} ·{' '}
                        {r.status === 'corrected' ? 'User confirmed' : 'Auto-accepted'}
                      </span>
                    </div>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">{r.category}</td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-right whitespace-nowrap">
                    {formatMoney(r.total, r.currency)}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap">
                    {r.fxSource === 'No conversion'
                      ? 'No conversion'
                      : `×${r.fxRate} · ${r.fxSource} (${r.fxRateDate})`}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-right font-medium whitespace-nowrap">
                    {formatMoney(r.convertedAmount, targetCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Excluded Audit List */}
      {excluded.length > 0 && (
        <section className="rounded-md border border-light-outline-variant bg-light-surface-container-low/60 p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-md text-light-on-surface">
            Excluded from totals ({excluded.length})
          </h3>
          <ul className="flex flex-col gap-1 text-body-sm text-light-on-surface-variant">
            {excluded.map((ex) => (
              <li key={ex.id}>
                <span className="font-mono text-light-on-surface">{ex.fileName}</span> —{' '}
                {ex.excludedReason || 'Excluded by reviewer'}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
};
