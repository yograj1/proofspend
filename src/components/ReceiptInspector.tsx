import React, { useState } from 'react';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  LineItem,
  Receipt,
  ReportCurrency,
} from '../types.ts';
import { formatMoney, sumMoney } from '../lib/money.ts';
import { ConfidenceBadge, ReceiptStatusBadge } from './StatusBadge.tsx';
import { ReceiptPreview } from './ReceiptPreview.tsx';

interface ReceiptInspectorProps {
  receipt: Receipt;
  targetCurrency: ReportCurrency;
  isMobileSheet?: boolean;
  onClose: () => void;
  onUpdateField: (
    receiptId: string,
    field: 'merchant' | 'date' | 'total' | 'currency' | 'tax' | 'subtotal' | 'category',
    value: string | number | null,
    source?: 'user' | 'pass_b'
  ) => void;
  onUpdateLineItems: (receiptId: string, lineItems: LineItem[]) => void;
  onAcceptReceipt: (receiptId: string) => void;
  onResetToAi: (receiptId: string) => void;
  onOpenExcludeModal: (receiptId: string) => void;
  onRestoreReceipt: (receiptId: string) => void;
  onOpenManualRateModal: (receiptId: string) => void;
  onRefetchFx: (receiptId: string) => void;
  onCompareDuplicate: (receiptId: string) => void;
  onRetryExtraction: (receiptId: string) => void;
  onRemoveReceipt: (receiptId: string) => void;
}

export const ReceiptInspector: React.FC<ReceiptInspectorProps> = ({
  receipt,
  targetCurrency,
  isMobileSheet = false,
  onClose,
  onUpdateField,
  onUpdateLineItems,
  onAcceptReceipt,
  onResetToAi,
  onOpenExcludeModal,
  onRestoreReceipt,
  onOpenManualRateModal,
  onRefetchFx,
  onCompareDuplicate,
  onRetryExtraction,
  onRemoveReceipt,
}) => {
  const [mobileTab, setMobileTab] = useState<'fields' | 'image'>('fields');
  const [showLineItems, setShowLineItems] = useState(false);
  const [showAuditHistory, setShowAuditHistory] = useState(false);
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemAmt, setNewItemAmt] = useState('');

  const hasBlockingMissing = receipt.flags.some((f) => f.code === 'MISSING_FIELD');
  const hasNoRate = receipt.flags.some((f) => f.code === 'NO_RATE');
  const canAccept =
    receipt.status !== 'failed' &&
    receipt.status !== 'excluded' &&
    Boolean(receipt.merchant.trim()) &&
    Boolean(receipt.date) &&
    receipt.total !== null &&
    Boolean(receipt.currency) &&
    !hasNoRate;

  const hasPassBDate =
    Boolean(receipt.passBDate) &&
    receipt.passBDate !== receipt.date &&
    receipt.flags.some((f) => f.code === 'AMBIGUOUS_DATE');

  const isEdited =
    receipt.userCorrectedFields.length > 0 || receipt.correctionHistory.length > 0;

  const handleAddLineItem = () => {
    const amt = Number(newItemAmt);
    if (!newItemDesc.trim() || !Number.isFinite(amt)) return;
    const next: LineItem[] = [
      ...(receipt.lineItems || []),
      {
        id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: newItemDesc.trim(),
        amount: amt,
      },
    ];
    onUpdateLineItems(receipt.id, next);
    setNewItemDesc('');
    setNewItemAmt('');
  };

  const handleRemoveLineItem = (itemId: string) => {
    const next = (receipt.lineItems || []).filter((li) => li.id !== itemId);
    onUpdateLineItems(receipt.id, next);
  };

  const lineItemsTotal =
    receipt.lineItems && receipt.lineItems.length > 0
      ? sumMoney(
          receipt.lineItems.map((l) => l.amount),
          receipt.currency
        )
      : null;

  const content = (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Inspector Header */}
      <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-md shrink-0">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <h2 className="font-headline text-title-lg text-light-on-surface truncate">
              {receipt.merchant || receipt.fileName}
            </h2>
            <ReceiptStatusBadge status={receipt.status} flags={receipt.flags} />
          </div>
          <span className="text-body-sm text-light-on-surface-variant truncate">
            {receipt.fileName}
            {receipt.language ? ` · ${receipt.language}` : ''}
            {receipt.paymentMethod ? ` · ${receipt.paymentMethod}` : ''}
            {' · Read by AI (two passes)'}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shrink-0"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            close
          </span>
        </button>
      </div>

      {/* Mobile Fields / Receipt Image Tab Bar */}
      {isMobileSheet && (
        <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant bg-light-surface-container-low flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('fields')}
            className={`flex-1 py-gutter-xs rounded text-label-md font-medium transition-colors ${
              mobileTab === 'fields'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
            }`}
          >
            Extracted fields
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('image')}
            className={`flex-1 py-gutter-xs rounded text-label-md font-medium transition-colors ${
              mobileTab === 'image'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
            }`}
          >
            Receipt image
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {/* Original Document Preview Well */}
        {(!isMobileSheet || mobileTab === 'image') && (
          <div className="p-gutter-lg border-b border-light-outline-variant bg-light-surface-container-low">
            <ReceiptPreview
              receipt={receipt}
              heightClass={isMobileSheet ? 'h-[60vh]' : 'h-56'}
            />
          </div>
        )}

        {(!isMobileSheet || mobileTab === 'fields') && (
          <>
            {/* Failure Alert */}
            {receipt.status === 'failed' && (
              <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-error-container/50 flex flex-col gap-gutter-sm">
                <div className="flex items-start gap-gutter-sm">
                  <span className="material-symbols-outlined text-title-md text-light-error mt-0.5">
                    error
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-light-on-error-container">
                      Extraction failed
                    </span>
                    <span className="text-body-sm text-light-on-surface">
                      {receipt.failureReason ||
                        'The receipt extraction API could not process this file.'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => onRetryExtraction(receipt.id)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary text-label-md"
                  >
                    <span className="material-symbols-outlined text-body-md">refresh</span>
                    <span>Retry extraction</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveReceipt(receipt.id)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-md text-light-on-surface"
                  >
                    <span>Remove file</span>
                  </button>
                </div>
              </div>
            )}

            {/* Flag Alerts */}
            {receipt.flags.length > 0 && receipt.status !== 'failed' && (
              <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-col gap-gutter-sm bg-warning-container/35">
                {receipt.flags.map((flag, idx) => {
                  const isBlocking = flag.severity === 'blocking';
                  const isInfo = flag.severity === 'info';
                  const icon =
                    flag.code === 'TOTAL_MISMATCH'
                      ? 'calculate'
                      : flag.code === 'AMBIGUOUS_DATE'
                        ? 'event_busy'
                        : flag.code === 'EXACT_DUPLICATE' ||
                            flag.code === 'LIKELY_DUPLICATE' ||
                            flag.code === 'SIMILAR_RECEIPT'
                          ? 'content_copy'
                          : flag.code === 'NO_RATE' || flag.code === 'RATE_DATE_ADJUSTED'
                            ? 'currency_exchange'
                            : flag.code === 'POLICY_VIOLATION'
                              ? 'gavel'
                              : 'warning';

                  return (
                    <div key={`${flag.code}-${idx}`} className="flex items-start gap-gutter-sm">
                      <span
                        className={`material-symbols-outlined text-title-md mt-0.5 ${
                          isBlocking
                            ? 'text-light-error'
                            : isInfo
                              ? 'text-info'
                              : 'text-warning'
                        }`}
                        aria-hidden="true"
                      >
                        {icon}
                      </span>
                      <div className="flex flex-col gap-1 flex-1">
                        <span
                          className={`font-label text-label-md ${
                            isBlocking
                              ? 'text-light-on-error-container'
                              : isInfo
                                ? 'text-on-info-container'
                                : 'text-on-warning-container'
                          }`}
                        >
                          {flag.title}
                        </span>
                        <span className="text-body-sm text-light-on-surface">{flag.detail}</span>

                        {(flag.code === 'EXACT_DUPLICATE' ||
                          flag.code === 'LIKELY_DUPLICATE' ||
                          flag.code === 'SIMILAR_RECEIPT') &&
                          receipt.duplicateOfId && (
                            <div>
                              <button
                                type="button"
                                data-testid="inspector-compare-duplicate-btn"
                                onClick={() => onCompareDuplicate(receipt.id)}
                                className="mt-1 inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-label-md text-light-primary hover:bg-light-surface-container-low"
                              >
                                <span className="material-symbols-outlined text-body-md">
                                  compare
                                </span>
                                <span>Compare side by side</span>
                              </button>
                            </div>
                          )}

                        {flag.code === 'NO_RATE' && (
                          <div className="flex items-center gap-gutter-sm mt-1">
                            <button
                              type="button"
                              onClick={() => onOpenManualRateModal(receipt.id)}
                              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-label-md text-light-primary hover:bg-light-surface-container-low"
                            >
                              <span>Enter manual rate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRefetchFx(receipt.id)}
                              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                            >
                              <span>Retry Frankfurter</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Editable Extracted Fields */}
            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              {/* Merchant */}
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="field-merchant"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Merchant
                  </label>
                  <ConfidenceBadge
                    confidence={receipt.merchantConfidence}
                    score={receipt.merchantScore}
                  />
                </div>
                <input
                  id="field-merchant"
                  type="text"
                  value={receipt.merchant}
                  onChange={(e) => onUpdateField(receipt.id, 'merchant', e.target.value)}
                  placeholder="Enter merchant name"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                {receipt.evidence?.merchant && (
                  <span className="text-label-sm text-light-on-surface-variant font-mono truncate">
                    Evidence: &ldquo;{receipt.evidence.merchant}&rdquo;
                  </span>
                )}
              </div>

              {/* Date with Pass A / Pass B toggle */}
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="field-date"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Date (ISO 8601)
                  </label>
                  <ConfidenceBadge
                    confidence={receipt.dateConfidence}
                    score={receipt.dateScore}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <input
                    id="field-date"
                    type="date"
                    value={receipt.date || ''}
                    onChange={(e) =>
                      onUpdateField(receipt.id, 'date', e.target.value || null)
                    }
                    className={`flex-1 min-w-[150px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary ${
                      receipt.dateConfidence === 'low' || !receipt.date
                        ? 'border-warning'
                        : 'border-light-outline-variant'
                    }`}
                  />
                  {hasPassBDate && receipt.passBDate && (
                    <button
                      id="use-pass-b-btn"
                      data-testid="use-pass-b-btn"
                      type="button"
                      onClick={() =>
                        onUpdateField(receipt.id, 'date', receipt.passBDate!, 'pass_b')
                      }
                      className="px-gutter-sm py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change"
                    >
                      Use Pass B: {receipt.passBDate}
                    </button>
                  )}
                </div>
                {receipt.evidence?.date && (
                  <span className="text-label-sm text-light-on-surface-variant font-mono truncate">
                    Evidence: &ldquo;{receipt.evidence.date}&rdquo;
                  </span>
                )}
              </div>

              {/* Total & Currency */}
              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="field-total"
                      className="font-label text-label-md text-light-on-surface"
                    >
                      Total
                    </label>
                    <ConfidenceBadge
                      confidence={receipt.totalConfidence}
                      score={receipt.totalScore}
                    />
                  </div>
                  <input
                    id="field-total"
                    type="number"
                    step="0.01"
                    value={receipt.total ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onUpdateField(
                        receipt.id,
                        'total',
                        raw === '' ? null : Number(raw)
                      );
                    }}
                    placeholder="0.00"
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="field-currency"
                      className="font-label text-label-md text-light-on-surface"
                    >
                      Currency
                    </label>
                    <ConfidenceBadge
                      confidence={receipt.currencyConfidence}
                      score={receipt.currencyScore}
                    />
                  </div>
                  <input
                    id="field-currency"
                    type="text"
                    maxLength={3}
                    value={receipt.currency || ''}
                    onChange={(e) =>
                      onUpdateField(
                        receipt.id,
                        'currency',
                        e.target.value.toUpperCase() || null
                      )
                    }
                    placeholder="ISO (e.g. EUR)"
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md uppercase text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                  {receipt.ambiguousCurrencySymbol && !receipt.currency && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {(['USD', 'CAD', 'AUD', 'SGD'] as const).map((iso) => (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => onUpdateField(receipt.id, 'currency', iso)}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm hover:border-light-primary"
                        >
                          {iso}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Tax (optional) & Category */}
              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="field-tax"
                      className="font-label text-label-md text-light-on-surface"
                    >
                      Tax (optional)
                    </label>
                    <ConfidenceBadge
                      confidence={receipt.taxConfidence}
                      score={receipt.taxScore}
                    />
                  </div>
                  <input
                    id="field-tax"
                    type="number"
                    step="0.01"
                    value={receipt.tax ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onUpdateField(
                        receipt.id,
                        'tax',
                        raw === '' ? null : Number(raw)
                      );
                    }}
                    placeholder="Not shown"
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="field-category"
                      className="font-label text-label-md text-light-on-surface"
                    >
                      Category
                    </label>
                    <ConfidenceBadge confidence={receipt.categoryConfidence} />
                  </div>
                  <select
                    id="field-category"
                    value={receipt.category}
                    onChange={(e) =>
                      onUpdateField(
                        receipt.id,
                        'category',
                        e.target.value as ExpenseCategory
                      )
                    }
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Deterministic Conversion Provenance */}
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Conversion provenance
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    {receipt.currency && receipt.currency !== targetCurrency && (
                      <>
                        <button
                          type="button"
                          onClick={() => onRefetchFx(receipt.id)}
                          className="text-label-sm font-medium text-light-on-surface-variant hover:text-light-primary underline"
                        >
                          Refetch live FX
                        </button>
                        <span className="text-light-outline-variant">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenManualRateModal(receipt.id)}
                          className="text-label-sm font-medium text-light-primary hover:text-light-primary-container underline"
                        >
                          Manual rate
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {receipt.convertedAmount !== null && receipt.total !== null ? (
                  <>
                    <div className="font-mono text-mono-md text-light-on-surface">
                      {formatMoney(receipt.total, receipt.currency)}{' '}
                      {receipt.fxSource === 'No conversion'
                        ? '= '
                        : `× ${receipt.fxRate} = `}
                      <span className="font-semibold text-light-primary">
                        {formatMoney(receipt.convertedAmount, targetCurrency)}
                      </span>
                    </div>
                    <span className="text-body-sm text-light-on-surface-variant">
                      Source: {receipt.fxSource || '—'}
                      {receipt.fxRateDate ? ` · Rate date ${receipt.fxRateDate}` : ''}
                      {receipt.fxRequestedDate &&
                      receipt.fxRateDate &&
                      receipt.fxRequestedDate !== receipt.fxRateDate
                        ? ` (requested ${receipt.fxRequestedDate})`
                        : ''}
                    </span>
                  </>
                ) : (
                  <span className="text-body-sm text-light-on-surface-variant">
                    Conversion unavailable until currency, total, and historical FX rate are
                    present.
                  </span>
                )}
              </div>

              {/* Collapsible Line Items Editor */}
              <div className="rounded-md border border-light-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowLineItems((s) => !s)}
                  className="w-full px-gutter-md py-gutter-sm bg-light-surface-container-low flex items-center justify-between text-label-md text-light-on-surface hover:bg-light-surface-container"
                >
                  <span>
                    Line items ({receipt.lineItems?.length || 0})
                    {lineItemsTotal !== null
                      ? ` · Sum: ${formatMoney(lineItemsTotal, receipt.currency)}`
                      : ''}
                  </span>
                  <span className="material-symbols-outlined text-title-md">
                    {showLineItems ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {showLineItems && (
                  <div className="p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-lowest">
                    {(receipt.lineItems || []).length === 0 ? (
                      <span className="text-body-sm text-light-on-surface-variant">
                        No itemized lines extracted.
                      </span>
                    ) : (
                      <ul className="divide-y divide-light-outline-variant/60">
                        {(receipt.lineItems || []).map((li) => (
                          <li
                            key={li.id}
                            className="py-gutter-xs flex items-center justify-between gap-gutter-sm text-body-sm"
                          >
                            <span className="text-light-on-surface truncate">
                              {li.description}
                            </span>
                            <div className="flex items-center gap-gutter-sm shrink-0">
                              <span className="font-mono text-light-on-surface">
                                {formatMoney(li.amount, receipt.currency)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove line item ${li.description}`}
                                onClick={() => handleRemoveLineItem(li.id)}
                                className="text-light-on-surface-variant hover:text-light-error"
                              >
                                <span className="material-symbols-outlined text-body-md">
                                  close
                                </span>
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant/60">
                      <input
                        type="text"
                        placeholder="Item description"
                        value={newItemDesc}
                        onChange={(e) => setNewItemDesc(e.target.value)}
                        className="flex-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-body-sm"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Amt"
                        value={newItemAmt}
                        onChange={(e) => setNewItemAmt(e.target.value)}
                        className="w-20 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-mono text-body-sm"
                      />
                      <button
                        type="button"
                        onClick={handleAddLineItem}
                        className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-label-sm hover:bg-light-surface-container"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Auditable Correction History */}
              <div className="rounded-md border border-light-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAuditHistory((s) => !s)}
                  className="w-full px-gutter-md py-gutter-sm bg-light-surface-container-low flex items-center justify-between text-label-md text-light-on-surface hover:bg-light-surface-container"
                >
                  <span>
                    Audit &amp; correction history ({receipt.correctionHistory.length})
                  </span>
                  <span className="material-symbols-outlined text-title-md">
                    {showAuditHistory ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {showAuditHistory && (
                  <div className="p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-lowest">
                    {receipt.correctionHistory.length === 0 ? (
                      <span className="text-body-sm text-light-on-surface-variant">
                        No human overrides recorded yet. All values reflect original AI extraction.
                      </span>
                    ) : (
                      <ul className="flex flex-col gap-gutter-sm">
                        {receipt.correctionHistory.map((entry) => (
                          <li
                            key={entry.id}
                            className="text-body-sm border-l-2 border-light-primary pl-gutter-sm flex flex-col"
                          >
                            <span className="font-medium text-light-on-surface">
                              {entry.field}:{' '}
                              <span className="font-mono text-light-on-surface-variant line-through">
                                {entry.previousValue || '—'}
                              </span>{' '}
                              →{' '}
                              <span className="font-mono text-light-primary">
                                {entry.newValue || '—'}
                              </span>
                            </span>
                            <span className="text-label-sm text-light-on-surface-variant">
                              AI original: <span className="font-mono">{entry.originalValue || '—'}</span> ·{' '}
                              {entry.source.replace(/_/g, ' ')} ·{' '}
                              {entry.timestampUtc.replace('T', ' ').slice(0, 19)} UTC
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {isEdited && (
                      <button
                        type="button"
                        onClick={() => onResetToAi(receipt.id)}
                        className="self-start inline-flex items-center gap-gutter-xs text-label-sm font-medium text-light-error hover:underline"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          restart_alt
                        </span>
                        <span>Reset fields to original AI values</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Inspector Footer Actions */}
      <div className="px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
        <div className="flex items-center gap-gutter-sm">
          {receipt.status === 'excluded' ? (
            <button
              type="button"
              onClick={() => onRestoreReceipt(receipt.id)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-label-lg text-light-on-surface hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md">restore</span>
              <span>Restore to batch</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="inspector-exclude-btn"
              onClick={() => onOpenExcludeModal(receipt.id)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-label-lg text-light-on-surface hover:bg-light-surface-container"
            >
              <span>Exclude</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onRemoveReceipt(receipt.id)}
            title="Remove file from batch"
            aria-label="Remove file from batch"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-error hover:border-light-error/40"
          >
            <span className="material-symbols-outlined text-title-md">delete</span>
          </button>
        </div>

        {receipt.status !== 'excluded' && receipt.status !== 'failed' && (
          <button
            type="button"
            data-testid="inspector-accept-btn"
            disabled={!canAccept}
            onClick={() => onAcceptReceipt(receipt.id)}
            title={
              hasBlockingMissing
                ? 'Fill required fields before accepting'
                : hasNoRate
                  ? 'Provide an exchange rate before accepting'
                  : 'Confirm extracted fields and include in verified total'
            }
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-45 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              check_circle
            </span>
            <span>Accept &amp; confirm</span>
          </button>
        )}
      </div>
    </div>
  );

  if (isMobileSheet) {
    return (
      <div
        className="fixed inset-0 z-50 bg-light-inverse-surface/40 flex flex-col justify-end lg:hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Receipt inspector"
      >
        <div className="bg-light-surface-container-lowest rounded-t-lg border-t border-light-outline-variant max-h-[92vh] flex flex-col overflow-hidden">
          {content}
        </div>
      </div>
    );
  }

  return (
    <aside
      className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex flex-col h-[calc(100vh-108px)] sticky top-[76px] overflow-hidden"
      aria-label="Receipt detail inspector"
    >
      {content}
    </aside>
  );
};
