import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { ExportReportRecord } from '../../lib/firestoreStore.ts';
import { formatMoney } from '../../lib/money.ts';

interface AccountSettingsViewProps {
  reports: ExportReportRecord[];
  receiptCount: number;
  onBackToWorkspace: () => void;
  onLogout: () => Promise<void>;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
  reports,
  receiptCount,
  onBackToWorkspace,
  onLogout,
}) => {
  const { user, profile, updateDisplayName } = useAuth();
  const initialName = profile?.displayName || user?.displayName || '';
  const [displayName, setDisplayName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );

  const isGoogle =
    profile?.authProvider === 'google.com' ||
    Boolean(user?.providerData?.some((p) => p.providerId === 'google.com'));

  const initials = (initialName || user?.email || 'U')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setFeedback({ tone: 'error', text: 'Display name must be at least 2 characters.' });
      return;
    }
    if (trimmed.length > 120) {
      setFeedback({ tone: 'error', text: 'Display name cannot exceed 120 characters.' });
      return;
    }
    setSaving(true);
    try {
      const res = await updateDisplayName(trimmed);
      if (!res.ok) {
        setFeedback({
          tone: 'error',
          text: res.error?.message || 'Could not update display name.',
        });
        return;
      }
      setFeedback({ tone: 'success', text: 'Display name updated across your account.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex-1 max-w-[960px] w-full mx-auto px-gutter-lg lg:px-page-margin py-section flex flex-col gap-gutter-xl">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="self-start inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            Back to expense workspace
          </button>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Account &amp; Security
          </h1>
          <p className="text-body-md text-light-on-surface-variant">
            Manage your ProofSpend profile, verified authentication session, and finalized export
            audit history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-error/40 bg-light-surface-container-lowest text-light-error hover:bg-light-error-container/40 font-label text-label-lg transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            logout
          </span>
          Sign out
        </button>
      </div>

      {/* Profile & Verification Card */}
      <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-lg border-b border-light-outline-variant">
          <div className="flex items-center gap-gutter-md">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={initialName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full border border-light-outline-variant object-cover"
              />
            ) : (
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-primary text-light-on-primary font-headline text-title-lg">
                {initials}
              </span>
            )}
            <div className="flex flex-col">
              <span className="font-title text-title-lg text-light-on-surface">
                {initialName || 'ProofSpend User'}
              </span>
              <span className="font-mono text-mono-md text-light-on-surface-variant">
                {user?.email}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-verified-container text-on-verified-container font-label text-label-md">
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                verified
              </span>
              Email verified
            </span>
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant font-label text-label-md">
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                {isGoogle ? 'account_circle' : 'password'}
              </span>
              {isGoogle ? 'Google Sign-In' : 'Email & Password'}
            </span>
          </div>
        </div>

        {/* Display Name Editor */}
        <form onSubmit={handleSaveName} className="flex flex-col gap-gutter-md max-w-[480px]">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="account-display-name"
              className="font-label text-label-md text-light-on-surface"
            >
              Display name
            </label>
            <div className="flex flex-col sm:flex-row gap-gutter-sm">
              <input
                id="account-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={saving}
                className="flex-1 rounded border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
              <button
                type="submit"
                disabled={saving || displayName.trim() === initialName.trim()}
                className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save name'}
              </button>
            </div>
          </div>

          {feedback && (
            <p
              role="status"
              className={`text-body-sm ${
                feedback.tone === 'success' ? 'text-verified' : 'text-light-error'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </form>

        {/* Data Isolation Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
          <div className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              Active receipts stored
            </span>
            <span className="font-mono text-mono-lg text-light-on-surface">{receiptCount}</span>
          </div>
          <div className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              Finalized exports logged
            </span>
            <span className="font-mono text-mono-lg text-light-on-surface">{reports.length}</span>
          </div>
          <div className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              Data isolation
            </span>
            <span className="font-label text-title-md text-verified">User-scoped Firestore</span>
          </div>
        </div>
      </section>

      {/* Finalized Reports Audit History */}
      <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Finalized Export Audit Log
          </h2>
          <p className="text-body-sm text-light-on-surface-variant">
            Immutable record of CSV and PDF reports generated under your account.
          </p>
        </div>

        {reports.length === 0 ? (
          <div className="rounded border border-dashed border-light-outline-variant p-gutter-xl text-center text-body-sm text-light-on-surface-variant">
            No finalized reports exported yet. Complete a receipt batch and export CSV or PDF to
            record an immutable audit entry here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  <th className="py-gutter-sm pr-gutter-md font-medium">Batch</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Format</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Period</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Receipts</th>
                  <th className="py-gutter-sm text-right font-medium">Confirmed Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 text-body-sm">
                {reports.map((rep) => (
                  <tr key={rep.id}>
                    <td className="py-gutter-sm pr-gutter-md">
                      <div className="font-title text-title-md text-light-on-surface">
                        {rep.batchName}
                      </div>
                      <div className="font-mono text-mono-sm text-light-outline">
                        {rep.fileName}
                      </div>
                    </td>
                    <td className="py-gutter-sm pr-gutter-md">
                      <span className="inline-flex px-gutter-sm py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface">
                        {rep.format}
                      </span>
                    </td>
                    <td className="py-gutter-sm pr-gutter-md font-mono text-mono-sm text-light-on-surface-variant">
                      {rep.reportingPeriod}
                    </td>
                    <td className="py-gutter-sm pr-gutter-md font-mono text-mono-sm text-light-on-surface-variant">
                      {rep.includedCount} included · {rep.excludedCount} excluded
                    </td>
                    <td className="py-gutter-sm text-right font-mono text-mono-md text-light-on-surface">
                      {formatMoney(rep.confirmedTotal, rep.targetCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};
