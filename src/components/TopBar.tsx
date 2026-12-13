import React, { useEffect, useRef, useState } from 'react';
import { REPORT_CURRENCIES, ReportCurrency, WorkspaceView } from '../types.ts';
import { formatMoney } from '../lib/money.ts';

interface TopBarProps {
  totalReceipts: number;
  maxReceipts: number;
  targetCurrency: ReportCurrency;
  isRecalculatingFx: boolean;
  confirmedTotal: number;
  pendingCount: number;
  resolvedCount: number;
  view: WorkspaceView;
  isSettingsView?: boolean;
  userDisplayName?: string;
  userEmail?: string;
  userPhotoURL?: string | null;
  onCurrencyChange: (currency: ReportCurrency) => void;
  onOpenAsk: () => void;
  onOpenClearAll: () => void;
  onFinalizeClick: () => void;
  onGoHome: () => void;
  onOpenSettings: () => void;
  onLogout: () => Promise<void>;
}

export const TopBar: React.FC<TopBarProps> = ({
  totalReceipts,
  maxReceipts,
  targetCurrency,
  isRecalculatingFx,
  confirmedTotal,
  pendingCount,
  resolvedCount,
  view,
  isSettingsView = false,
  userDisplayName,
  userEmail,
  userPhotoURL,
  onCurrencyChange,
  onOpenAsk,
  onOpenClearAll,
  onFinalizeClick,
  onGoHome,
  onOpenSettings,
  onLogout,
}) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const hasReceipts = totalReceipts > 0;
  const finalizeDisabled = !hasReceipts || (resolvedCount === 0 && pendingCount === 0);

  const initials = (userDisplayName || userEmail || 'U')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  return (
    <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
      <div className="max-w-[1440px] mx-auto px-gutter-lg lg:px-page-margin py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
        {/* Brand & Batch Counter */}
        <div className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-gutter-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary text-light-on-primary">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                receipt_long
              </span>
            </span>
            <span className="font-headline text-title-lg text-light-on-surface tracking-tight">
              ProofSpend
            </span>
          </button>

          <span className="h-4 w-px bg-light-outline-variant hidden sm:inline-block" aria-hidden="true" />

          <span className="font-label text-label-md text-light-on-surface-variant hidden sm:inline-flex items-center gap-1">
            {isSettingsView ? (
              'Account & Security'
            ) : (
              <>
                Account batch ·{' '}
                <span className="font-mono text-light-on-surface">
                  {totalReceipts} / {maxReceipts}
                </span>{' '}
                receipts
              </>
            )}
          </span>
        </div>

        {/* Currency, Confirmed Total, Global Actions & User Account Menu */}
        <div className="flex flex-wrap items-center gap-gutter-sm sm:gap-gutter-md lg:gap-gutter-lg">
          {!isSettingsView && (
            <>
              {/* Target Currency Selector */}
              <label className="flex items-center gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant hidden md:inline">
                  Report currency
                </span>
                <select
                  id="target-currency"
                  aria-label="Target report currency"
                  value={targetCurrency}
                  disabled={isRecalculatingFx}
                  onChange={(e) => onCurrencyChange(e.target.value as ReportCurrency)}
                  className="rounded bg-light-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                >
                  {REPORT_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* Confirmed Total Readout (shown on desktop, or mobile non-workspace views) */}
              {hasReceipts && (
                <div
                  className={`${
                    view === 'workspace' ? 'hidden lg:flex' : 'flex'
                  } items-center gap-gutter-md px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant`}
                >
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {isRecalculatingFx ? 'Recalculating FX...' : 'Confirmed total'}
                    </span>
                    <span
                      id="confirmed-total"
                      data-testid="confirmed-total"
                      className="font-mono text-title-lg sm:text-mono-lg text-light-on-surface leading-tight"
                    >
                      {formatMoney(confirmedTotal, targetCurrency)}
                    </span>
                  </div>

                  {pendingCount > 0 ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container"
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        pending_actions
                      </span>
                      <span id="pending-count-label" className="font-label text-label-md whitespace-nowrap">
                        {pendingCount} pending review
                      </span>
                    </span>
                  ) : (
                    <span
                      role="status"
                      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container"
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        verified
                      </span>
                      <span id="pending-count-label" className="font-label text-label-md whitespace-nowrap">
                        All verified
                      </span>
                    </span>
                  )}
                </div>
              )}

              {/* Global Actions */}
              {hasReceipts && (
                <div
                  className={`${
                    view === 'workspace' ? 'hidden lg:flex' : 'flex'
                  } items-center gap-gutter-sm`}
                >
                  <button
                    type="button"
                    onClick={onOpenAsk}
                    data-testid="open-ask-btn"
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
                  >
                    <span
                      className="material-symbols-outlined text-title-lg text-light-primary"
                      aria-hidden="true"
                    >
                      chat_bubble_outline
                    </span>
                    <span className="font-label text-label-lg hidden sm:inline">Ask spending</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenClearAll}
                    data-testid="open-clear-all-btn"
                    className="hidden md:inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
                  >
                    <span className="font-label text-label-lg">Clear all</span>
                  </button>

                  {view !== 'report_preview' && view !== 'export_success' && (
                    <button
                      id="finalize-btn"
                      data-testid="finalize-btn"
                      type="button"
                      disabled={finalizeDisabled}
                      onClick={onFinalizeClick}
                      title={
                        pendingCount > 0
                          ? `Resolve ${pendingCount} pending receipt${pendingCount === 1 ? '' : 's'} before finalizing`
                          : 'Review and export verified expense report'
                      }
                      className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md sm:px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {pendingCount > 0 ? 'lock' : 'check_circle'}
                      </span>
                      <span className="font-label text-label-lg whitespace-nowrap">
                        {pendingCount > 0 ? `Finalize report (${pendingCount})` : 'Finalize report'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* Authenticated Account Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              aria-label="Account menu"
              className="inline-flex items-center gap-gutter-xs pl-1.5 pr-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
            >
              {userPhotoURL ? (
                <img
                  src={userPhotoURL}
                  alt={userDisplayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
                  {initials}
                </span>
              )}
              <span className="hidden xl:inline font-label text-label-md text-light-on-surface max-w-[120px] truncate">
                {userDisplayName || userEmail || 'Account'}
              </span>
              <span
                className="material-symbols-outlined text-title-md text-light-on-surface-variant"
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-64 rounded-md border border-light-outline-variant bg-light-surface-container-lowest shadow-lg py-gutter-xs z-40"
              >
                <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant">
                  <p className="font-title text-title-md text-light-on-surface truncate">
                    {userDisplayName || 'ProofSpend User'}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                    {userEmail}
                  </p>
                </div>

                <div className="py-gutter-xs">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full px-gutter-md py-gutter-sm text-left flex items-center gap-gutter-sm text-body-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                      manage_accounts
                    </span>
                    <span>Account &amp; export history</span>
                  </button>

                  {isSettingsView && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onGoHome();
                      }}
                      className="w-full px-gutter-md py-gutter-sm text-left flex items-center gap-gutter-sm text-body-md text-light-on-surface hover:bg-light-surface-container-low"
                    >
                      <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                        receipt_long
                      </span>
                      <span>Expense workspace</span>
                    </button>
                  )}
                </div>

                <div className="pt-gutter-xs border-t border-light-outline-variant">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void onLogout();
                    }}
                    className="w-full px-gutter-md py-gutter-sm text-left flex items-center gap-gutter-sm text-body-md text-light-error hover:bg-light-error-container/30"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      logout
                    </span>
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
