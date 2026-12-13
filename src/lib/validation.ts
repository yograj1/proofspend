import {
  Receipt,
  ReceiptFlag,
  ReportCurrency,
  SpendingPolicy,
} from '../types.ts';
import { diffMoney, formatMoney, getCurrencyDecimals, sumMoney } from './money.ts';

export function normalizeMerchant(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function dayDifference(dateA: string | null | undefined, dateB: string | null | undefined): number | null {
  if (!dateA || !dateB) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateA) || !/^\d{4}-\d{2}-\d{2}$/.test(dateB)) return null;
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return null;
  return Math.round(Math.abs(msA - msB) / (24 * 60 * 60 * 1000));
}

export interface ArithmeticReconciliation {
  hasEvidence: boolean;
  expected: number | null;
  observed: number | null;
  difference: number | null;
  isMismatch: boolean;
  flag: ReceiptFlag | null;
}

/**
 * Deterministically checks whether subtotal (or line items sum) + tax + otherCharges - discount
 * equals the printed total within currency tolerance. Never flags when component evidence is absent.
 */
export function reconcileReceiptArithmetic(receipt: Receipt): ArithmeticReconciliation {
  if (receipt.total === null || !Number.isFinite(receipt.total)) {
    return {
      hasEvidence: false,
      expected: null,
      observed: null,
      difference: null,
      isMismatch: false,
      flag: null,
    };
  }

  const lineItemsTotal =
    receipt.lineItems && receipt.lineItems.length > 0
      ? sumMoney(
          receipt.lineItems.map((li) => li.amount),
          receipt.currency
        )
      : receipt.lineItemsSum ?? null;

  const baseSubtotal =
    receipt.subtotal !== undefined && receipt.subtotal !== null
      ? receipt.subtotal
      : lineItemsTotal;

  if (baseSubtotal === null || !Number.isFinite(baseSubtotal)) {
    return {
      hasEvidence: false,
      expected: null,
      observed: receipt.total,
      difference: null,
      isMismatch: false,
      flag: null,
    };
  }

  const tax = receipt.tax ?? 0;
  const other = receipt.otherCharges ?? 0;
  const discount = receipt.discount ?? 0;

  const expected = sumMoney([baseSubtotal, tax, other, -discount], receipt.currency);
  const difference = diffMoney(receipt.total, expected, receipt.currency);
  const absDiff = Math.abs(difference);
  const tolerance = getCurrencyDecimals(receipt.currency) === 0 ? 1 : 0.02;

  // Also check if tax is already inclusive in subtotal (common in EU/India VAT/GST receipts):
  // If baseSubtotal alone equals receipt.total within tolerance, do not false-flag tax-inclusive receipts.
  const subtotalMatchesTotal = Math.abs(diffMoney(receipt.total, sumMoney([baseSubtotal, other, -discount], receipt.currency), receipt.currency)) <= tolerance;
  const isMismatch = absDiff > tolerance && !subtotalMatchesTotal;

  if (!isMismatch) {
    return {
      hasEvidence: true,
      expected,
      observed: receipt.total,
      difference,
      isMismatch: false,
      flag: null,
    };
  }

  const cur = receipt.currency || '';
  const parts: string[] = [`Subtotal (${formatMoney(baseSubtotal, cur)})`];
  if (tax > 0) parts.push(`tax (${formatMoney(tax, cur)})`);
  if (other > 0) parts.push(`charges (${formatMoney(other, cur)})`);
  if (discount > 0) parts.push(`− discount (${formatMoney(discount, cur)})`);

  return {
    hasEvidence: true,
    expected,
    observed: receipt.total,
    difference,
    isMismatch: true,
    flag: {
      code: 'TOTAL_MISMATCH',
      severity: 'warning',
      title: 'TOTAL_MISMATCH · Warning',
      detail: `${parts.join(' + ')} = ${formatMoney(expected, cur)}, differs from printed total (${formatMoney(receipt.total, cur)}) by ${formatMoney(absDiff, cur)}.`,
    },
  };
}

export interface DuplicateMatch {
  duplicateOfId: string;
  flag: ReceiptFlag;
}

/**
 * Deterministic batch-wide duplicate & similarity detection:
 * 1. EXACT_DUPLICATE: identical SHA-256 fileHash
 * 2. LIKELY_DUPLICATE: same normalized merchant, exact same date, currency, and total
 * 3. SIMILAR_RECEIPT: same normalized merchant, currency, and total within ±1 calendar day
 */
export function detectDuplicatesInBatch(receipts: Receipt[]): Map<string, DuplicateMatch> {
  const matches = new Map<string, DuplicateMatch>();
  const active = receipts.filter((r) => r.status !== 'excluded' && r.status !== 'failed');

  for (let i = 0; i < active.length; i++) {
    const current = active[i];
    if (current.duplicateDismissed) continue;

    // Compare against earlier receipts in deterministic canonical order (preferring already resolved receipts as original)
    const candidates = active.filter((other) => other.id !== current.id);

    // 1. Exact file hash match
    if (current.fileHash) {
      const hashPeer = candidates.find(
        (other) =>
          other.fileHash &&
          other.fileHash === current.fileHash &&
          isCanonicalOriginal(other, current)
      );
      if (hashPeer) {
        matches.set(current.id, {
          duplicateOfId: hashPeer.id,
          flag: {
            code: 'EXACT_DUPLICATE',
            severity: 'warning',
            title: 'EXACT_DUPLICATE · Warning',
            detail: `Identical file hash matches ${hashPeer.fileName} (${hashPeer.merchant || 'Unnamed'}). Compare side by side before finalizing.`,
          },
        });
        continue;
      }
    }

    const normMerchant = normalizeMerchant(current.merchant);
    if (!normMerchant || current.total === null || !current.currency) continue;

    // 2. Likely duplicate: same merchant, date, currency, total
    const likelyPeer = candidates.find(
      (other) =>
        normalizeMerchant(other.merchant) === normMerchant &&
        other.date &&
        current.date &&
        other.date === current.date &&
        other.currency === current.currency &&
        other.total !== null &&
        Math.abs(diffMoney(other.total, current.total!, current.currency)) <= 0.01 &&
        isCanonicalOriginal(other, current)
    );

    if (likelyPeer) {
      matches.set(current.id, {
        duplicateOfId: likelyPeer.id,
        flag: {
          code: 'LIKELY_DUPLICATE',
          severity: 'warning',
          title: 'LIKELY_DUPLICATE · Warning',
          detail: `Same merchant (${likelyPeer.merchant}), date (${likelyPeer.date}), and amount (${formatMoney(likelyPeer.total, likelyPeer.currency)}) as ${likelyPeer.fileName}.`,
        },
      });
      continue;
    }

    // 3. Similar receipt: same merchant, currency, total, within ±1 day
    const similarPeer = candidates.find((other) => {
      if (normalizeMerchant(other.merchant) !== normMerchant) return false;
      if (other.currency !== current.currency || other.total === null) return false;
      if (Math.abs(diffMoney(other.total, current.total!, current.currency)) > 0.01) return false;
      const days = dayDifference(other.date, current.date);
      return days !== null && days === 1 && isCanonicalOriginal(other, current);
    });

    if (similarPeer) {
      matches.set(current.id, {
        duplicateOfId: similarPeer.id,
        flag: {
          code: 'SIMILAR_RECEIPT',
          severity: 'warning',
          title: 'SIMILAR_RECEIPT · Warning',
          detail: `Same merchant and amount as ${similarPeer.fileName} (${similarPeer.date}), 1 day apart. Verify both expenses are distinct.`,
        },
      });
    }
  }

  return matches;
}

function isCanonicalOriginal(candidate: Receipt, current: Receipt): boolean {
  const rank = (r: Receipt) => {
    if (r.status === 'auto_accepted' || r.status === 'corrected') return 0;
    return 1;
  };
  const rCand = rank(candidate);
  const rCurr = rank(current);
  if (rCand !== rCurr) return rCand < rCurr;
  if (candidate.uploadedAtUtc !== current.uploadedAtUtc) {
    return candidate.uploadedAtUtc < current.uploadedAtUtc;
  }
  return candidate.id < current.id;
}

/**
 * Evaluate user-defined spending policies deterministically without modifying financial amounts.
 */
export function evaluateSpendingPolicies(
  receipt: Receipt,
  allReceipts: Receipt[],
  policies: SpendingPolicy[],
  targetCurrency: ReportCurrency
): ReceiptFlag[] {
  if (receipt.status === 'excluded' || receipt.status === 'failed') return [];
  const flags: ReceiptFlag[] = [];

  for (const policy of policies) {
    if (!policy.enabled) continue;

    if (
      policy.type === 'max_category_amount' &&
      policy.category &&
      policy.maxAmountTargetCurrency !== undefined &&
      receipt.category === policy.category &&
      receipt.convertedAmount !== null &&
      receipt.convertedAmount > policy.maxAmountTargetCurrency
    ) {
      flags.push({
        code: 'POLICY_VIOLATION',
        severity: 'warning',
        title: `POLICY_VIOLATION · ${policy.name}`,
        detail: `${formatMoney(receipt.convertedAmount, targetCurrency)} exceeds the configured ${policy.category} limit of ${formatMoney(policy.maxAmountTargetCurrency, targetCurrency)}.`,
      });
    }

    if (policy.type === 'banned_keyword' && policy.keyword && policy.keyword.trim()) {
      const kw = policy.keyword.trim().toLowerCase();
      const haystack = [
        receipt.merchant,
        ...(receipt.lineItems?.map((li) => li.description) || []),
      ]
        .join(' ')
        .toLowerCase();
      if (haystack.includes(kw)) {
        flags.push({
          code: 'POLICY_VIOLATION',
          severity: 'warning',
          title: `POLICY_VIOLATION · ${policy.name}`,
          detail: `Receipt text matches restricted keyword "${policy.keyword.trim()}". Review compliance before approval.`,
        });
      }
    }

    if (
      policy.type === 'max_daily_total' &&
      policy.maxAmountTargetCurrency !== undefined &&
      receipt.date &&
      receipt.convertedAmount !== null
    ) {
      const sameDayReceipts = allReceipts.filter(
        (r) =>
          r.status !== 'excluded' &&
          r.status !== 'failed' &&
          r.date === receipt.date &&
          r.convertedAmount !== null
      );
      const dayTotal = sumMoney(
        sameDayReceipts.map((r) => r.convertedAmount!),
        targetCurrency
      );
      if (dayTotal > policy.maxAmountTargetCurrency) {
        flags.push({
          code: 'POLICY_VIOLATION',
          severity: 'warning',
          title: `POLICY_VIOLATION · ${policy.name}`,
          detail: `Total spending on ${receipt.date} (${formatMoney(dayTotal, targetCurrency)}) exceeds daily cap of ${formatMoney(policy.maxAmountTargetCurrency, targetCurrency)}.`,
        });
      }
    }
  }

  return flags;
}

/**
 * Recompute all deterministic validation flags across a receipt batch.
 * Preserves extraction-derived flags like PARTIAL_LEGIBILITY, UNREADABLE, NOT_A_RECEIPT, AMBIGUOUS_DATE
 * until the user resolves the underlying field.
 */
export function recomputeBatchValidation(
  receipts: Receipt[],
  policies: SpendingPolicy[],
  targetCurrency: ReportCurrency
): Receipt[] {
  const duplicates = detectDuplicatesInBatch(receipts);

  return receipts.map((receipt) => {
    if (receipt.status === 'excluded') {
      return receipt;
    }
    if (receipt.status === 'failed') {
      return receipt;
    }
    if (
      receipt.status === 'queued' ||
      receipt.status === 'reading' ||
      receipt.status === 'checking' ||
      receipt.status === 'converting'
    ) {
      return receipt;
    }

    const flags: ReceiptFlag[] = [];

    // Preserve extraction-level legibility / not-a-receipt flags unless user resolved everything
    for (const existing of receipt.flags) {
      if (existing.code === 'NOT_A_RECEIPT') {
        flags.push(existing);
      } else if (existing.code === 'UNREADABLE' && (receipt.total === null || !receipt.merchant)) {
        flags.push(existing);
      } else if (
        existing.code === 'PARTIAL_LEGIBILITY' &&
        receipt.status !== 'corrected' &&
        receipt.status !== 'auto_accepted'
      ) {
        flags.push(existing);
      } else if (
        existing.code === 'AMBIGUOUS_DATE' &&
        receipt.dateConfidence === 'low' &&
        !receipt.userCorrectedFields.includes('date')
      ) {
        flags.push(existing);
      }
    }

    // Missing required fields (tax is explicitly optional!)
    const missingFields: string[] = [];
    if (!receipt.merchant || !receipt.merchant.trim()) missingFields.push('merchant');
    if (!receipt.date) missingFields.push('transaction date');
    if (receipt.total === null || !Number.isFinite(receipt.total)) missingFields.push('total amount');
    if (!receipt.currency || !/^[A-Z]{3}$/.test(receipt.currency.trim().toUpperCase())) {
      missingFields.push(
        receipt.ambiguousCurrencySymbol
          ? `ISO currency (ambiguous "${receipt.ambiguousCurrencySymbol}")`
          : 'currency'
      );
    }

    if (missingFields.length > 0) {
      flags.push({
        code: 'MISSING_FIELD',
        severity: 'blocking',
        title: 'MISSING_FIELD · Blocking',
        detail: `Required field${missingFields.length > 1 ? 's' : ''} missing: ${missingFields.join(', ')}. Enter values manually or exclude this receipt.`,
      });
    }

    // Missing FX rate (blocking if currency differs from targetCurrency and no rate)
    const needsFx =
      receipt.currency &&
      receipt.currency.toUpperCase() !== targetCurrency.toUpperCase();
    if (needsFx && (receipt.fxRate === null || receipt.convertedAmount === null)) {
      flags.push({
        code: 'NO_RATE',
        severity: 'blocking',
        title: 'NO_RATE · Blocking',
        detail: `Historical ${receipt.currency} → ${targetCurrency} exchange rate is unavailable for ${receipt.date || 'this date'}. Enter a manual rate or fix the transaction date.`,
      });
    }

    // Weekend / holiday adjusted rate date provenance notice
    if (
      needsFx &&
      receipt.fxSource === 'Frankfurter' &&
      receipt.fxRateDate &&
      receipt.fxRequestedDate &&
      receipt.fxRateDate !== receipt.fxRequestedDate
    ) {
      flags.push({
        code: 'RATE_DATE_ADJUSTED',
        severity: 'info',
        title: 'RATE_DATE_ADJUSTED · Info',
        detail: `Markets were closed on ${receipt.fxRequestedDate}; Frankfurter supplied the nearest prior published ECB rate from ${receipt.fxRateDate}.`,
      });
    }

    // Arithmetic reconciliation
    const recon = reconcileReceiptArithmetic(receipt);
    if (recon.isMismatch && recon.flag && receipt.status !== 'corrected') {
      flags.push(recon.flag);
    }

    // Duplicate detection
    const dupMatch = duplicates.get(receipt.id);
    if (dupMatch) {
      flags.push(dupMatch.flag);
    }

    // Spending policy warnings (never mutate financial numbers)
    const policyFlags = evaluateSpendingPolicies(receipt, receipts, policies, targetCurrency);
    flags.push(...policyFlags);

    return {
      ...receipt,
      duplicateOfId: dupMatch ? dupMatch.duplicateOfId : null,
      flags,
    };
  });
}
