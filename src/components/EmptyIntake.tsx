import React, { useRef, useState } from 'react';
import { UploadErrorBannerItem } from '../types.ts';

interface EmptyIntakeProps {
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleBatch: () => void;
  uploadErrors: UploadErrorBannerItem[];
  onDismissUploadError: (id: string) => void;
}

export const EmptyIntake: React.FC<EmptyIntakeProps> = ({
  onFilesSelected,
  onLoadSampleBatch,
  uploadErrors,
  onDismissUploadError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <main className="flex-1 max-w-[960px] w-full mx-auto px-gutter-lg lg:px-page-margin py-section flex flex-col gap-gutter-xl">
      {/* Validation Error Banners */}
      {uploadErrors.length > 0 && (
        <div className="flex flex-col gap-gutter-sm" role="alert">
          {uploadErrors.map((err) => (
            <div
              key={err.id}
              className="rounded-md border border-light-error bg-light-error-container/50 px-gutter-lg py-gutter-md flex items-start justify-between gap-gutter-md"
            >
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-title-lg text-light-error mt-0.5">
                  error
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-light-on-error-container">
                    {err.title} — {err.fileName}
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

      {/* Hero Header */}
      <section className="flex flex-col gap-gutter-sm">
        <span className="font-label text-label-md uppercase tracking-wider text-light-primary">
          Multicurrency Expense Reconciliation
        </span>
        <h1 className="font-headline text-headline-lg sm:text-[28px] sm:leading-[34px] text-light-on-surface">
          Turn scattered receipts into verified, reconciled expense reports.
        </h1>
        <p className="text-body-md text-light-on-surface-variant max-w-[68ch]">
          Upload paper receipt photos, digital invoices, or screenshots in any language or currency.
          ProofSpend extracts fields with two-pass AI verification, converts currencies using
          historical Frankfurter ECB exchange rates, checks arithmetic and duplicates in code, and
          keeps you in control before export.
        </p>
      </section>

      {/* Primary Dropzone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-lg border-2 border-dashed p-section flex flex-col items-center justify-center text-center gap-gutter-lg transition-colors duration-state-change ${
          isDragging
            ? 'border-light-primary bg-light-surface-variant/40'
            : 'border-light-outline-variant bg-light-surface-container-lowest'
        }`}
      >
        <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-light-surface-container-low text-light-primary border border-light-outline-variant">
          <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
            upload_file
          </span>
        </span>

        <div className="flex flex-col gap-gutter-xs max-w-[48ch]">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Drop receipt photos or PDF invoices here
          </h2>
          <p className="text-body-md text-light-on-surface-variant">
            Accepts JPG, JPEG, PNG, and PDF · Up to 20 receipts per batch · 10 MB max per file
          </p>
        </div>

        <input
          ref={inputRef}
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

        <div className="flex flex-wrap items-center justify-center gap-gutter-md">
          <button
            type="button"
            data-testid="select-files-btn"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 font-label text-label-lg transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add_photo_alternate
            </span>
            <span>Select receipt files</span>
          </button>

          <button
            type="button"
            data-testid="load-sample-batch-btn"
            onClick={onLoadSampleBatch}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary font-label text-label-lg transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              dataset
            </span>
            <span>Load sample batch (8 receipts)</span>
          </button>
        </div>

        <div className="pt-gutter-sm border-t border-light-outline-variant w-full max-w-[540px] flex items-center justify-center gap-gutter-sm text-body-sm text-light-on-surface-variant">
          <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
            shield_lock
          </span>
          <span>Protected by Firebase Auth. Receipts and export logs stay isolated to your verified account.</span>
        </div>
      </section>

      {/* 3-Step Transparency Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-low font-mono text-mono-md text-light-primary font-semibold">
              1
            </span>
            <h3 className="font-title text-title-md text-light-on-surface">Two-pass AI extraction</h3>
          </div>
          <p className="text-body-sm text-light-on-surface-variant">
            Every field gets an individual confidence score and source snippet. Unreadable values are
            left blank instead of guessed, and non-Latin scripts are preserved verbatim.
          </p>
        </div>

        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-low font-mono text-mono-md text-light-primary font-semibold">
              2
            </span>
            <h3 className="font-title text-title-md text-light-on-surface">
              Deterministic FX &amp; auditing
            </h3>
          </div>
          <p className="text-body-sm text-light-on-surface-variant">
            Historical exchange rates come from Frankfurter using each receipt&apos;s transaction
            date. Duplicates, subtotal mismatches, and policy flags are checked in decimal-safe code.
          </p>
        </div>

        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-low font-mono text-mono-md text-light-primary font-semibold">
              3
            </span>
            <h3 className="font-title text-title-md text-light-on-surface">
              Human sign-off &amp; export
            </h3>
          </div>
          <p className="text-body-sm text-light-on-surface-variant">
            Resolve flagged items, ask grounded questions linked to source receipts, and export
            auditable CSV and PDF reports with every calculation reconciled.
          </p>
        </div>
      </section>
    </main>
  );
};
