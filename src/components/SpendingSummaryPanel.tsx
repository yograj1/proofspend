import React from 'react';
import { Receipt, ReportCurrency } from '../types.ts';
import { computeBatchSummary, formatMoney, formatNumber } from '../lib/ledger.ts';

interface SpendingSummaryPanelProps {
  receipts: Receipt[];
  targetCurrency: ReportCurrency;
}

export const SpendingSummaryPanel: React.FC<SpendingSummaryPanelProps> = ({
  receipts,
  targetCurrency,
}) => {
  const summary = computeBatchSummary(receipts, targetCurrency);

  return (
    <section
      aria-label="Spending summary"
      className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-sm">
        <div className="flex flex-col">
          <h2 className="font-title text-title-md text-light-on-surface">
            Deterministic spending summary
          </h2>
          <span className="text-body-sm text-light-on-surface-variant">
            Computed from {summary.resolvedCount} resolved receipt
            {summary.resolvedCount === 1 ? '' : 's'} · Period: {summary.reportingPeriod}
          </span>
        </div>
        <span className="font-mono text-title-md text-light-primary">
          {formatMoney(summary.confirmedTotal, targetCurrency)}
        </span>
      </div>

      {summary.resolvedCount === 0 ? (
        <p className="text-body-sm text-light-on-surface-variant">
          No resolved receipts yet. Accept or confirm at least one receipt to populate spending
          summaries.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {/* Category Distribution */}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              By category ({targetCurrency})
            </span>
            <div className="flex flex-col gap-gutter-sm">
              {summary.categories.map((cat) => (
                <div key={cat.category} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-light-on-surface font-medium">
                      {cat.category}{' '}
                      <span className="text-light-on-surface-variant font-normal">
                        ({cat.count})
                      </span>
                    </span>
                    <span className="font-mono text-light-on-surface">
                      {formatMoney(cat.total, targetCurrency)}{' '}
                      <span className="text-light-on-surface-variant">
                        ({formatNumber(cat.percentage, 1)}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full bg-light-primary rounded-full"
                      style={{ width: `${Math.min(100, Math.max(2, cat.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Original Currency & Daily Totals */}
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Original currencies in batch
              </span>
              <div className="rounded border border-light-outline-variant divide-y divide-light-outline-variant bg-light-surface-container-low/50">
                {summary.originalByCurrency.map((grp) => (
                  <div
                    key={grp.currency}
                    className="px-gutter-md py-gutter-xs flex items-center justify-between text-body-sm"
                  >
                    <span className="font-mono text-light-on-surface">
                      {grp.currency}{' '}
                      <span className="font-body text-light-on-surface-variant">
                        ({grp.count})
                      </span>
                    </span>
                    <span className="font-mono text-light-on-surface">
                      {formatMoney(grp.originalTotal, grp.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {summary.daily.length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Daily spend ({targetCurrency})
                </span>
                <div className="flex flex-col gap-1">
                  {summary.daily.slice(-5).map((d) => {
                    const maxDay = Math.max(...summary.daily.map((x) => x.total), 1);
                    const pct = Math.round((d.total / maxDay) * 100);
                    return (
                      <div key={d.date} className="flex items-center gap-gutter-sm text-body-sm">
                        <span className="font-mono text-mono-sm text-light-on-surface-variant w-[84px] shrink-0">
                          {d.date}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-light-surface-container overflow-hidden">
                          <div
                            className="h-full bg-light-secondary rounded-full"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <span className="font-mono text-mono-sm text-light-on-surface w-[88px] text-right shrink-0">
                          {formatNumber(d.total, 2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
