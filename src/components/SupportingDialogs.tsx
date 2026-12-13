import React, { useState } from 'react';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  Receipt,
  ReportCurrency,
  SpendingPolicy,
} from '../types.ts';
import { convertMoney, formatMoney } from '../lib/money.ts';

/* ---------------- Exclude Receipt Dialog ---------------- */
interface ExcludeReceiptDialogProps {
  receipt: Receipt | null;
  onClose: () => void;
  onConfirmExclude: (receiptId: string, reason: string) => void;
}

const EXCLUDE_REASONS = [
  'Duplicate receipt',
  'Personal expense',
  'Not a financial receipt',
  'Unreadable / corrupted scan',
  'Other',
];

export const ExcludeReceiptDialog: React.FC<ExcludeReceiptDialogProps> = ({
  receipt,
  onClose,
  onConfirmExclude,
}) => {
  const [reason, setReason] = useState(EXCLUDE_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  if (!receipt) return null;

  const finalReason = reason === 'Other' ? customReason.trim() || 'Excluded by reviewer' : reason;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-inverse-surface/45 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-label="Exclude receipt"
    >
      <div className="w-full max-w-[440px] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant">
          <h2 className="font-headline text-title-lg text-light-on-surface">Exclude receipt</h2>
          <p className="text-body-sm text-light-on-surface-variant mt-1">
            Excluding <span className="font-medium text-light-on-surface">{receipt.merchant || receipt.fileName}</span> removes it from report totals while keeping it in the audit trail.
          </p>
        </div>

        <div className="p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-md text-light-on-surface">
              Reason for exclusion
            </label>
            {EXCLUDE_REASONS.map((opt) => (
              <label
                key={opt}
                className="flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low/50 cursor-pointer"
              >
                <input
                  type="radio"
                  name="exclude-reason"
                  checked={reason === opt}
                  onChange={() => setReason(opt)}
                  className="accent-light-primary"
                />
                <span className="text-body-md text-light-on-surface">{opt}</span>
              </label>
            ))}
          </div>

          {reason === 'Other' && (
            <input
              type="text"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="Enter custom exclusion note"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-body-md"
            />
          )}
        </div>

        <div className="px-gutter-xl py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-exclude-btn"
            onClick={() => onConfirmExclude(receipt.id, finalReason)}
            className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            Exclude from report
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Manual FX Rate Dialog ---------------- */
interface ManualRateDialogProps {
  receipt: Receipt | null;
  targetCurrency: ReportCurrency;
  onClose: () => void;
  onApplyManualRate: (receiptId: string, rate: number) => void;
}

export const ManualRateDialog: React.FC<ManualRateDialogProps> = ({
  receipt,
  targetCurrency,
  onClose,
  onApplyManualRate,
}) => {
  const [rateInput, setRateInput] = useState(receipt?.fxRate ? String(receipt.fxRate) : '');

  if (!receipt) return null;

  const parsed = Number(rateInput);
  const valid = Number.isFinite(parsed) && parsed > 0;
  const previewConverted = valid
    ? convertMoney(receipt.total, parsed, targetCurrency)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-inverse-surface/45 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-label="Enter manual exchange rate"
    >
      <div className="w-full max-w-[440px] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant">
          <h2 className="font-headline text-title-lg text-light-on-surface">
            Manual exchange rate
          </h2>
          <p className="text-body-sm text-light-on-surface-variant mt-1">
            Specify 1 {receipt.currency || 'ORIG'} in {targetCurrency}. ProofSpend records this
            explicitly as <span className="font-mono">Manual rate</span> in audit history and exports.
          </p>
        </div>

        <div className="p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="manual-rate-input"
              className="font-label text-label-md text-light-on-surface"
            >
              Rate (1 {receipt.currency} → {targetCurrency})
            </label>
            <input
              id="manual-rate-input"
              type="number"
              step="0.0001"
              min="0.0001"
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
              placeholder="e.g. 90.25"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant font-mono text-mono-md text-light-on-surface"
            />
          </div>

          <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant">Deterministic preview</span>
            <span className="font-mono text-mono-md text-light-on-surface">
              {formatMoney(receipt.total, receipt.currency)} × {valid ? parsed : '—'} ={' '}
              <strong className="text-light-primary">
                {formatMoney(previewConverted, targetCurrency)}
              </strong>
            </span>
          </div>
        </div>

        <div className="px-gutter-xl py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!valid}
            onClick={() => onApplyManualRate(receipt.id, parsed)}
            className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-45"
          >
            Apply manual rate
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Clear All Data Dialog ---------------- */
interface ClearAllDialogProps {
  isOpen: boolean;
  receiptCount: number;
  onClose: () => void;
  onConfirmClear: () => void;
}

export const ClearAllDialog: React.FC<ClearAllDialogProps> = ({
  isOpen,
  receiptCount,
  onClose,
  onConfirmClear,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-inverse-surface/45 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-label="Clear all session data"
    >
      <div className="w-full max-w-[440px] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant flex items-start gap-gutter-sm">
          <span className="material-symbols-outlined text-headline-md text-light-error mt-0.5">
            delete_forever
          </span>
          <div className="flex flex-col">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Clear all session data?
            </h2>
            <p className="text-body-sm text-light-on-surface-variant mt-1">
              This removes all {receiptCount} receipt{receiptCount === 1 ? '' : 's'} and audit notes
              from this browser. ProofSpend stores no account data on a server—cleared batches
              cannot be recovered.
            </p>
          </div>
        </div>

        <div className="px-gutter-xl py-gutter-md bg-light-surface-container-low flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-clear-all-btn"
            onClick={onConfirmClear}
            className="px-gutter-lg py-gutter-sm rounded bg-light-error text-light-on-error hover:opacity-90 font-label text-label-lg"
          >
            Clear batch
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- User-Defined Spending Policies Dialog (§11A) ---------------- */
interface SpendingPoliciesDialogProps {
  isOpen: boolean;
  policies: SpendingPolicy[];
  targetCurrency: ReportCurrency;
  onClose: () => void;
  onSavePolicies: (next: SpendingPolicy[]) => void;
}

export const SpendingPoliciesDialog: React.FC<SpendingPoliciesDialogProps> = ({
  isOpen,
  policies,
  targetCurrency,
  onClose,
  onSavePolicies,
}) => {
  const [draft, setDraft] = useState<SpendingPolicy[]>(policies);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<SpendingPolicy['type']>('max_category_amount');
  const [newCat, setNewCat] = useState<ExpenseCategory>('Meals');
  const [newAmount, setNewAmount] = useState('3000');
  const [newKeyword, setNewKeyword] = useState('');

  React.useEffect(() => {
    setDraft(policies);
  }, [policies, isOpen]);

  if (!isOpen) return null;

  const handleToggle = (id: string) => {
    setDraft((prev) => prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)));
  };

  const handleDelete = (id: string) => {
    setDraft((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAdd = () => {
    if (!newName.trim()) return;
    const item: SpendingPolicy = {
      id: `pol-${Date.now()}`,
      name: newName.trim(),
      enabled: true,
      type: newType,
      category: newType === 'max_category_amount' ? newCat : undefined,
      maxAmountTargetCurrency:
        newType === 'max_category_amount' || newType === 'max_daily_total'
          ? Number(newAmount) || 0
          : undefined,
      keyword: newType === 'banned_keyword' ? newKeyword.trim() : undefined,
    };
    setDraft((prev) => [...prev, item]);
    setNewName('');
    setNewKeyword('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-inverse-surface/45 flex items-center justify-center p-gutter-lg overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Spending policies"
    >
      <div className="w-full max-w-[560px] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Spending policy checks
            </h2>
            <p className="text-body-sm text-light-on-surface-variant">
              Deterministic warnings evaluated against receipts in {targetCurrency}. Policy flags
              never alter extracted financial numbers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close spending policies"
            className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        <div className="p-gutter-xl flex flex-col gap-gutter-lg max-h-[65vh] overflow-y-auto">
          {/* Existing Rules */}
          <ul className="flex flex-col gap-gutter-sm">
            {draft.map((p) => (
              <li
                key={p.id}
                className="rounded border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md bg-light-surface-container-low/50"
              >
                <label className="flex items-start gap-gutter-sm cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={p.enabled}
                    onChange={() => handleToggle(p.id)}
                    className="mt-1 accent-light-primary"
                  />
                  <div className="flex flex-col">
                    <span className="font-medium text-body-md text-light-on-surface">
                      {p.name}
                    </span>
                    <span className="text-body-sm text-light-on-surface-variant">
                      {p.type === 'max_category_amount'
                        ? `Warn if ${p.category} receipt exceeds ${formatMoney(p.maxAmountTargetCurrency ?? 0, targetCurrency)}`
                        : p.type === 'banned_keyword'
                          ? `Warn if merchant or line items contain "${p.keyword}"`
                          : `Warn if daily spend exceeds ${formatMoney(p.maxAmountTargetCurrency ?? 0, targetCurrency)}`}
                    </span>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  aria-label={`Delete policy ${p.name}`}
                  className="text-light-on-surface-variant hover:text-light-error"
                >
                  <span className="material-symbols-outlined text-title-md">delete</span>
                </button>
              </li>
            ))}
          </ul>

          {/* Add New Rule */}
          <div className="rounded-md border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface">Add custom rule</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <input
                type="text"
                placeholder="Rule name (e.g. Max lodging)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-body-sm"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as SpendingPolicy['type'])}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-body-sm"
              >
                <option value="max_category_amount">Max category amount</option>
                <option value="max_daily_total">Max daily total</option>
                <option value="banned_keyword">Restricted keyword</option>
              </select>

              {newType === 'max_category_amount' && (
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as ExpenseCategory)}
                  className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-body-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}

              {(newType === 'max_category_amount' || newType === 'max_daily_total') && (
                <input
                  type="number"
                  placeholder={`Limit (${targetCurrency})`}
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-mono text-body-sm"
                />
              )}

              {newType === 'banned_keyword' && (
                <input
                  type="text"
                  placeholder="Restricted keyword (e.g. alcohol)"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-body-sm sm:col-span-2"
                />
              )}
            </div>
            <button
              type="button"
              onClick={handleAdd}
              disabled={!newName.trim()}
              className="self-start px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-label-md disabled:opacity-45"
            >
              + Add rule
            </button>
          </div>
        </div>

        <div className="px-gutter-xl py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-lg text-light-on-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="save-policies-btn"
            onClick={() => {
              onSavePolicies(draft);
              onClose();
            }}
            className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            Save &amp; evaluate
          </button>
        </div>
      </div>
    </div>
  );
};
