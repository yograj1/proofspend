import React from 'react';
import { ReportCurrency } from '../types.ts';
import { formatMoney } from '../lib/money.ts';

interface ExportSuccessViewProps {
  lastExport: {
    format: 'CSV' | 'PDF';
    fileName: string;
    sizeLabel: string;
    exportedAtUtc: string;
  };
  batchName: string;
  confirmedTotal: number;
  targetCurrency: ReportCurrency;
  includedCount: number;
  excludedCount: number;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onBackToWorkspace: () => void;
  onStartNewBatch: () => void;
}

export const ExportSuccessView: React.FC<ExportSuccessViewProps> = ({
  lastExport,
  batchName,
  confirmedTotal,
  targetCurrency,
  includedCount,
  excludedCount,
  onExportCsv,
  onExportPdf,
  onBackToWorkspace,
  onStartNewBatch,
}) => {
  return (
    <main className="flex-1 max-w-[720px] w-full mx-auto px-gutter-lg lg:px-page-margin py-section flex flex-col gap-gutter-xl">
      <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-section flex flex-col items-center text-center gap-gutter-lg">
        <span className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-verified-container text-on-verified-container">
          <span className="material-symbols-outlined text-headline-lg">check_circle</span>
        </span>

        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Verified {lastExport.format} report downloaded
          </h1>
          <p className="text-body-md text-light-on-surface-variant">
            Your reconciled expense report for <strong className="text-light-on-surface">{batchName}</strong> has been generated locally with deterministic calculations and FX provenance.
          </p>
        </div>

        {/* Downloaded File Summary Card */}
        <div className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-lg text-left grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface-variant">File name</span>
            <span className="font-mono text-mono-sm text-light-on-surface break-all">
              {lastExport.fileName}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Verified grand total
            </span>
            <span className="font-mono text-title-md text-light-primary">
              {formatMoney(confirmedTotal, targetCurrency)}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Included / Excluded
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface">
              {includedCount} verified · {excludedCount} excluded
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Export size &amp; timestamp
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface">
              {lastExport.sizeLabel} · {lastExport.exportedAtUtc.replace('T', ' ').slice(0, 19)} UTC
            </span>
          </div>
        </div>

        {/* Re-download Other Format */}
        <div className="flex flex-wrap items-center justify-center gap-gutter-md w-full">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low text-label-lg text-light-on-surface"
          >
            <span className="material-symbols-outlined text-title-md text-light-primary">
              table_view
            </span>
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low text-label-lg text-light-on-surface"
          >
            <span className="material-symbols-outlined text-title-md text-light-primary">
              picture_as_pdf
            </span>
            <span>Download PDF</span>
          </button>
        </div>

        <div className="pt-gutter-md border-t border-light-outline-variant w-full flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded text-label-lg text-light-on-surface-variant hover:text-light-on-surface"
          >
            <span className="material-symbols-outlined text-title-md">arrow_back</span>
            <span>Return to batch workspace</span>
          </button>

          <button
            type="button"
            onClick={onStartNewBatch}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-title-md">add</span>
            <span>Start a new batch</span>
          </button>
        </div>
      </section>
    </main>
  );
};
