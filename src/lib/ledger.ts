import {
  AskQueryAst,
  AskResult,
  Receipt,
  ReportCurrency,
} from '../types.ts';
import {
  convertMoney,
  diffMoney,
  formatMoney,
  formatNumber,
  getCurrencyDecimals,
  roundMoney,
  sumMoney,
} from './money.ts';

export {
  convertMoney,
  diffMoney,
  formatMoney,
  formatNumber,
  getCurrencyDecimals,
  roundMoney,
  sumMoney,
};

export function isResolved(receipt: Receipt): boolean {
  return receipt.status === 'auto_accepted' || receipt.status === 'corrected';
}

export function isProcessing(receipt: Receipt): boolean {
  return (
    receipt.status === 'queued' ||
    receipt.status === 'reading' ||
    receipt.status === 'checking' ||
    receipt.status === 'converting'
  );
}

export function isBlockingReceipt(receipt: Receipt): boolean {
  if (receipt.status === 'excluded') return false;
  if (receipt.status === 'needs_review' || receipt.status === 'failed' || isProcessing(receipt)) {
    return true;
  }
  return receipt.flags.some((f) => f.severity === 'blocking');
}

export function computeConfirmedTotal(
  receipts: Receipt[],
  targetCurrency: ReportCurrency
): number {
  const amounts = receipts
    .filter((r) => isResolved(r) && !isBlockingReceipt(r) && r.convertedAmount !== null)
    .map((r) => r.convertedAmount!);
  return sumMoney(amounts, targetCurrency);
}

export interface CurrencyGroupTotal {
  currency: string;
  count: number;
  originalTotal: number;
  convertedTotal: number;
}

export function computeOriginalTotalsByCurrency(
  receipts: Receipt[],
  targetCurrency: ReportCurrency
): CurrencyGroupTotal[] {
  const resolved = receipts.filter(
    (r) => isResolved(r) && !isBlockingReceipt(r) && r.currency && r.total !== null
  );
  const byCur = new Map<string, Receipt[]>();
  for (const r of resolved) {
    const cur = r.currency!.toUpperCase();
    const list = byCur.get(cur) || [];
    list.push(r);
    byCur.set(cur, list);
  }

  return Array.from(byCur.entries())
    .map(([currency, list]) => ({
      currency,
      count: list.length,
      originalTotal: sumMoney(
        list.map((r) => r.total!),
        currency
      ),
      convertedTotal: sumMoney(
        list.map((r) => r.convertedAmount ?? 0),
        targetCurrency
      ),
    }))
    .sort((a, b) => b.convertedTotal - a.convertedTotal);
}

export interface CategoryBreakdownItem {
  category: string;
  count: number;
  total: number;
  percentage: number;
}

export function computeCategoryBreakdown(
  receipts: Receipt[],
  targetCurrency: ReportCurrency
): CategoryBreakdownItem[] {
  const resolved = receipts.filter(
    (r) => isResolved(r) && !isBlockingReceipt(r) && r.convertedAmount !== null
  );
  const grandTotal = computeConfirmedTotal(receipts, targetCurrency);
  const byCat = new Map<string, Receipt[]>();
  for (const r of resolved) {
    const list = byCat.get(r.category) || [];
    list.push(r);
    byCat.set(r.category, list);
  }

  return Array.from(byCat.entries())
    .map(([category, list]) => {
      const total = sumMoney(
        list.map((r) => r.convertedAmount!),
        targetCurrency
      );
      const percentage = grandTotal > 0 ? roundMoney((total / grandTotal) * 100, 'USD') : 0;
      return {
        category,
        count: list.length,
        total,
        percentage,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export interface DailySpendItem {
  date: string;
  count: number;
  total: number;
}

export function computeDailyBreakdown(
  receipts: Receipt[],
  targetCurrency: ReportCurrency
): DailySpendItem[] {
  const resolved = receipts.filter(
    (r) => isResolved(r) && !isBlockingReceipt(r) && r.date && r.convertedAmount !== null
  );
  const byDay = new Map<string, Receipt[]>();
  for (const r of resolved) {
    const list = byDay.get(r.date!) || [];
    list.push(r);
    byDay.set(r.date!, list);
  }

  return Array.from(byDay.entries())
    .map(([date, list]) => ({
      date,
      count: list.length,
      total: sumMoney(
        list.map((r) => r.convertedAmount!),
        targetCurrency
      ),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function computeBatchSummary(
  receipts: Receipt[],
  targetCurrency: ReportCurrency
) {
  const resolved = receipts.filter((r) => isResolved(r) && !isBlockingReceipt(r));
  const pending = receipts.filter((r) => isBlockingReceipt(r));
  const excluded = receipts.filter((r) => r.status === 'excluded');
  const failed = receipts.filter((r) => r.status === 'failed');
  const policyWarningCount = receipts.filter(
    (r) => r.status !== 'excluded' && r.flags.some((f) => f.code === 'POLICY_VIOLATION')
  ).length;

  const confirmedTotal = computeConfirmedTotal(receipts, targetCurrency);
  const categories = computeCategoryBreakdown(receipts, targetCurrency);
  const originalByCurrency = computeOriginalTotalsByCurrency(receipts, targetCurrency);
  const daily = computeDailyBreakdown(receipts, targetCurrency);

  const dates = resolved
    .map((r) => r.date)
    .filter((d): d is string => Boolean(d))
    .sort();
  const reportingPeriod =
    dates.length > 0
      ? dates[0] === dates[dates.length - 1]
        ? dates[0]
        : `${dates[0]} to ${dates[dates.length - 1]}`
      : 'No dates';

  return {
    confirmedTotal,
    resolvedCount: resolved.length,
    pendingCount: pending.length,
    excludedCount: excluded.length,
    failedCount: failed.length,
    totalCount: receipts.length,
    policyWarningCount,
    reportingPeriod,
    canFinalize: resolved.length > 0 && pending.length === 0,
    categories,
    originalByCurrency,
    daily,
  };
}

export function sortReceiptsByReviewPriority(receipts: Receipt[]): Receipt[] {
  const score = (r: Receipt): number => {
    if (r.status === 'failed') return 0;
    if (r.flags.some((f) => f.severity === 'blocking')) return 1;
    if (r.status === 'needs_review') return 2;
    if (isProcessing(r)) return 3;
    if (r.status === 'corrected') return 4;
    if (r.status === 'auto_accepted') return 5;
    return 6; // excluded
  };
  return [...receipts].sort((a, b) => {
    const diff = score(a) - score(b);
    if (diff !== 0) return diff;
    return (b.date || '').localeCompare(a.date || '');
  });
}

export interface FxLookupResponse {
  ok: true;
  rate: number;
  requestedDate: string;
  effectiveDate: string;
  dateAdjusted: boolean;
  source: 'Frankfurter' | 'No conversion';
  fetchedAtUtc: string;
}

export interface FxLookupError {
  ok: false;
  errorMessage: string;
}

/**
 * Fetches real historical FX rates from /api/fx (backed by Frankfurter v1).
 * NEVER uses hardcoded or fabricated fallback rates.
 */
export async function lookupFxRate(
  fromCurrency: string,
  toCurrency: ReportCurrency,
  date: string
): Promise<FxLookupResponse | FxLookupError> {
  const from = fromCurrency.toUpperCase().trim();
  const to = toCurrency.toUpperCase().trim();

  if (from === to) {
    return {
      ok: true,
      rate: 1,
      requestedDate: date,
      effectiveDate: date,
      dateAdjusted: false,
      source: 'No conversion',
      fetchedAtUtc: new Date().toISOString(),
    };
  }

  try {
    const res = await fetch(
      `/api/fx?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(date)}`
    );
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        errorMessage: data?.message || `No historical ${from} → ${to} rate available for ${date}.`,
      };
    }
    return {
      ok: true,
      rate: data.rate,
      requestedDate: data.requestedDate || date,
      effectiveDate: data.effectiveDate || date,
      dateAdjusted: Boolean(data.dateAdjusted),
      source: data.source || 'Frankfurter',
      fetchedAtUtc: data.fetchedAtUtc || new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error
          ? `FX lookup failed: ${err.message}`
          : 'Network error contacting exchange rate service.',
    };
  }
}

/**
 * Deterministic query execution over structured receipt state.
 * Zero LLM arithmetic — every sum, average, min, max, count, and ranking is calculated in code.
 */
export function executeDeterministicQuery(
  question: string,
  ast: AskQueryAst,
  receipts: Receipt[],
  targetCurrency: ReportCurrency
): AskResult {
  if (ast.intentType === 'refuse') {
    return {
      question,
      ast,
      displayAnswer: ast.refusalTitle || 'Cannot answer policy or forecast questions',
      explanation:
        ast.refusalMessage ||
        'ProofSpend only answers deterministic questions backed by uploaded receipts in this batch.',
      matchedReceipts: [],
      pendingExcludedCount: 0,
      unit: targetCurrency,
    };
  }

  // Diagnostic queries (duplicatesOnly or pendingReviewOnly) inspect non-excluded batch receipts directly
  const isDiagnosticQuery = Boolean(ast.duplicatesOnly || ast.pendingReviewOnly);

  const nonExcluded = receipts.filter((r) => r.status !== 'excluded');
  const resolvedPool = nonExcluded.filter((r) => isResolved(r) && !isBlockingReceipt(r));
  const pendingCountInPool = nonExcluded.filter((r) => isBlockingReceipt(r)).length;

  let workingPool = isDiagnosticQuery ? nonExcluded : resolvedPool;
  const pendingExcludedCount = isDiagnosticQuery ? 0 : pendingCountInPool;

  if (ast.duplicatesOnly) {
    workingPool = workingPool.filter((r) =>
      r.flags.some(
        (f) =>
          f.code === 'EXACT_DUPLICATE' ||
          f.code === 'LIKELY_DUPLICATE' ||
          f.code === 'SIMILAR_RECEIPT'
      )
    );
  }

  if (ast.pendingReviewOnly) {
    workingPool = workingPool.filter((r) => isBlockingReceipt(r));
  }

  if (ast.missingTaxOnly) {
    workingPool = workingPool.filter((r) => r.tax === null);
  }

  if (ast.category) {
    const catLower = ast.category.toLowerCase();
    workingPool = workingPool.filter((r) => r.category.toLowerCase() === catLower);
  }

  if (ast.merchantQuery) {
    const q = ast.merchantQuery.toLowerCase().trim();
    workingPool = workingPool.filter(
      (r) =>
        r.merchant.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q)
    );
  }

  if (ast.originalCurrencyFilter) {
    const cur = ast.originalCurrencyFilter.toUpperCase().trim();
    workingPool = workingPool.filter((r) => (r.currency || '').toUpperCase() === cur);
  }

  if (ast.dateFrom) {
    workingPool = workingPool.filter((r) => Boolean(r.date && r.date >= ast.dateFrom!));
  }

  if (ast.dateTo) {
    workingPool = workingPool.filter((r) => Boolean(r.date && r.date <= ast.dateTo!));
  }

  const useOriginal = Boolean(ast.useOriginalCurrency && ast.originalCurrencyFilter);
  const unit = useOriginal ? ast.originalCurrencyFilter!.toUpperCase() : targetCurrency;

  const getVal = (r: Receipt): number => {
    if (useOriginal) return r.total ?? 0;
    return r.convertedAmount ?? 0;
  };

  const op = ast.operation || 'sum';

  if (workingPool.length === 0) {
    const emptyMsg = ast.duplicatesOnly
      ? '0 duplicate flags found'
      : ast.pendingReviewOnly
        ? '0 receipts awaiting review'
        : ast.missingTaxOnly
          ? '0 receipts missing tax'
          : op === 'count'
            ? '0 receipts'
            : formatMoney(0, unit);
    return {
      question,
      ast,
      displayAnswer: emptyMsg,
      explanation:
        pendingExcludedCount > 0
          ? `No matching resolved receipts found. ${pendingExcludedCount} pending receipt${pendingExcludedCount === 1 ? '' : 's'} remain excluded until reviewed.`
          : 'No matching receipts found in the current batch.',
      matchedReceipts: [],
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'count') {
    return {
      question,
      ast,
      displayAnswer: `${workingPool.length} receipt${workingPool.length === 1 ? '' : 's'}`,
      explanation: `Counted ${workingPool.length} matching receipt${workingPool.length === 1 ? '' : 's'} deterministically from batch records.`,
      matchedReceipts: workingPool,
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'list') {
    const total = sumMoney(workingPool.map(getVal), unit);
    const label = ast.duplicatesOnly
      ? `${workingPool.length} duplicate flag${workingPool.length === 1 ? '' : 's'}`
      : ast.pendingReviewOnly
        ? `${workingPool.length} pending review`
        : ast.missingTaxOnly
          ? `${workingPool.length} missing tax`
          : `${workingPool.length} matching receipt${workingPool.length === 1 ? '' : 's'}`;
    return {
      question,
      ast,
      displayAnswer: label,
      explanation: `Combined amount across listed receipts: ${formatMoney(total, unit)}. Click any citation below to inspect.`,
      matchedReceipts: workingPool,
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'top_merchant') {
    const byMerchant = new Map<string, Receipt[]>();
    for (const r of workingPool) {
      const key = r.merchant || r.fileName;
      const list = byMerchant.get(key) || [];
      list.push(r);
      byMerchant.set(key, list);
    }
    const ranked = Array.from(byMerchant.entries())
      .map(([merchant, list]) => ({
        merchant,
        list,
        total: sumMoney(list.map(getVal), unit),
      }))
      .sort((a, b) => b.total - a.total);
    const top = ranked[0];
    return {
      question,
      ast,
      displayAnswer: `${top.merchant} — ${formatMoney(top.total, unit)}`,
      explanation: `Highest spend across ${top.list.length} resolved receipt${top.list.length === 1 ? '' : 's'}.`,
      matchedReceipts: top.list,
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'group_by_category') {
    const byCat = new Map<string, Receipt[]>();
    for (const r of workingPool) {
      const list = byCat.get(r.category) || [];
      list.push(r);
      byCat.set(r.category, list);
    }
    const breakdown = Array.from(byCat.entries())
      .map(([category, list]) => ({
        category,
        count: list.length,
        total: sumMoney(list.map(getVal), unit),
      }))
      .sort((a, b) => b.total - a.total);
    const grand = sumMoney(workingPool.map(getVal), unit);
    return {
      question,
      ast,
      displayAnswer: formatMoney(grand, unit),
      explanation: `Breakdown across ${breakdown.length} categor${breakdown.length === 1 ? 'y' : 'ies'} (${workingPool.length} resolved receipts).`,
      matchedReceipts: workingPool,
      categoryBreakdown: breakdown,
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'max') {
    const sorted = [...workingPool].sort((a, b) => getVal(b) - getVal(a));
    const maxReceipt = sorted[0];
    return {
      question,
      ast,
      displayAnswer: formatMoney(getVal(maxReceipt), unit),
      explanation: `Largest matching receipt: ${maxReceipt.merchant} (${maxReceipt.date || 'no date'}).`,
      matchedReceipts: [maxReceipt],
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'min') {
    const sorted = [...workingPool].sort((a, b) => getVal(a) - getVal(b));
    const minReceipt = sorted[0];
    return {
      question,
      ast,
      displayAnswer: formatMoney(getVal(minReceipt), unit),
      explanation: `Smallest matching receipt: ${minReceipt.merchant} (${minReceipt.date || 'no date'}).`,
      matchedReceipts: [minReceipt],
      pendingExcludedCount,
      unit,
    };
  }

  if (op === 'avg') {
    const sum = sumMoney(workingPool.map(getVal), unit);
    const avg = roundMoney(sum / workingPool.length, unit);
    return {
      question,
      ast,
      displayAnswer: formatMoney(avg, unit),
      explanation: `Average across ${workingPool.length} matching receipt${workingPool.length === 1 ? '' : 's'} (total ${formatMoney(sum, unit)}).`,
      matchedReceipts: workingPool,
      pendingExcludedCount,
      unit,
    };
  }

  // Default: sum
  const total = sumMoney(workingPool.map(getVal), unit);
  return {
    question,
    ast,
    displayAnswer: formatMoney(total, unit),
    explanation: `Deterministic sum of ${workingPool.length} matching resolved receipt${workingPool.length === 1 ? '' : 's'}.`,
    matchedReceipts: workingPool,
    pendingExcludedCount,
    unit,
  };
}
