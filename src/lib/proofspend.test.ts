import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertMoney,
  diffMoney,
  formatMoney,
  getCurrencyDecimals,
  roundMoney,
  sumMoney,
} from './money.ts';
import {
  detectDuplicatesInBatch,
  evaluateSpendingPolicies,
  recomputeBatchValidation,
  reconcileReceiptArithmetic,
} from './validation.ts';
import {
  computeBatchSummary,
  computeConfirmedTotal,
  executeDeterministicQuery,
} from './ledger.ts';
import { buildCsvContent, escapeCsvCell } from './exportReport.ts';
import { createSampleBatchReceipts, DEFAULT_SPENDING_POLICIES } from '../data/sampleBatch.ts';
import { AskQueryAst, Receipt, SpendingPolicy } from '../types.ts';

describe('Decimal-Safe Monetary Arithmetic (money.ts)', () => {
  it('eliminates IEEE-754 floating-point drift on sums', () => {
    assert.equal(sumMoney([0.1, 0.2], 'USD'), 0.3);
    assert.equal(sumMoney([19.99, 0.01, 10.05], 'EUR'), 30.05);
    assert.equal(diffMoney(42.5, 42.35, 'EUR'), 0.15);
  });

  it('respects currency-specific minor units (JPY 0-dec vs USD/EUR/INR 2-dec)', () => {
    assert.equal(getCurrencyDecimals('JPY'), 0);
    assert.equal(getCurrencyDecimals('KRW'), 0);
    assert.equal(getCurrencyDecimals('INR'), 2);
    assert.equal(roundMoney(2400.6, 'JPY'), 2401);
    assert.equal(formatMoney(2400, 'JPY'), '2,400 JPY');
    assert.equal(formatMoney(42.5, 'EUR'), '42.50 EUR');
  });

  it('performs BigInt-scaled historical FX conversion accurately', () => {
    // 42.50 EUR * 90.01 = 3825.425 -> rounds half-away-from-zero to 3825.43 INR
    assert.equal(convertMoney(42.5, 90.01, 'INR'), 3825.43);
    // 2400 JPY * 0.546 = 1310.40 INR
    assert.equal(convertMoney(2400, 0.546, 'INR'), 1310.4);
    // 251.78 EUR * 90.01 = 22662.7178 -> 22662.72 INR
    assert.equal(convertMoney(251.78, 90.01, 'INR'), 22662.72);
    // Invalid inputs return null
    assert.equal(convertMoney(null, 90.01, 'INR'), null);
    assert.equal(convertMoney(50, 0, 'INR'), null);
  });
});

describe('Arithmetic Reconciliation & Validation Engine (validation.ts)', () => {
  it('detects subtotal + tax mismatch with exact difference', () => {
    const sample = createSampleBatchReceipts();
    const cafe = sample.find((r) => r.id === 'rcpt-cafe-flore')!;
    const recon = reconcileReceiptArithmetic(cafe);
    assert.equal(recon.hasEvidence, true);
    assert.equal(recon.expected, 42.35);
    assert.equal(recon.observed, 42.5);
    assert.equal(recon.difference, 0.15);
    assert.equal(recon.isMismatch, true);
    assert.equal(recon.flag?.code, 'TOTAL_MISMATCH');
  });

  it('does not false-flag tax-inclusive receipts or receipts missing subtotal', () => {
    const sample = createSampleBatchReceipts();
    const jr = sample.find((r) => r.id === 'rcpt-jr-orig')!;
    // JR East has subtotal 2400, tax 218 (inclusive), total 2400
    assert.equal(reconcileReceiptArithmetic(jr).isMismatch, false);

    const noSub: Receipt = { ...jr, subtotal: null, lineItems: [], lineItemsSum: null };
    const reconNoSub = reconcileReceiptArithmetic(noSub);
    assert.equal(reconNoSub.hasEvidence, false);
    assert.equal(reconNoSub.isMismatch, false);
  });

  it('detects exact hash duplicates, likely duplicates, and ±1 day similar receipts', () => {
    const base = createSampleBatchReceipts().find((r) => r.id === 'rcpt-uber-india')!;
    const exactCopy: Receipt = {
      ...base,
      id: 'rcpt-exact-copy',
      fileName: 'uber_duplicate.pdf',
      uploadedAtUtc: '2026-11-20T09:20:00Z',
      status: 'needs_review',
    };
    const likelyCopy: Receipt = {
      ...base,
      id: 'rcpt-likely-copy',
      fileName: 'uber_photo.jpg',
      fileHash: 'different-hash-001',
      uploadedAtUtc: '2026-11-20T09:21:00Z',
      status: 'needs_review',
    };
    const similarDay: Receipt = {
      ...base,
      id: 'rcpt-similar-day',
      fileName: 'uber_next_day.jpg',
      fileHash: 'different-hash-002',
      date: '2026-11-20',
      uploadedAtUtc: '2026-11-20T09:22:00Z',
      status: 'needs_review',
    };

    const matches = detectDuplicatesInBatch([base, exactCopy, likelyCopy, similarDay]);
    assert.equal(matches.get('rcpt-exact-copy')?.flag.code, 'EXACT_DUPLICATE');
    assert.equal(matches.get('rcpt-likely-copy')?.flag.code, 'LIKELY_DUPLICATE');
    assert.equal(matches.get('rcpt-similar-day')?.flag.code, 'SIMILAR_RECEIPT');
  });

  it('treats tax as optional while blocking missing required fields and missing FX rates', () => {
    const sample = createSampleBatchReceipts();
    const hindi = sample.find((r) => r.id === 'rcpt-hindi-lunch')!; // tax: null
    const validated = recomputeBatchValidation([hindi], [], 'INR');
    assert.equal(
      validated[0].flags.some((f) => f.code === 'MISSING_FIELD'),
      false
    );

    const noRateForeign: Receipt = {
      ...hindi,
      id: 'rcpt-no-fx',
      currency: 'EUR',
      fxRate: null,
      convertedAmount: null,
    };
    const validatedFx = recomputeBatchValidation([noRateForeign], [], 'INR');
    assert.equal(
      validatedFx[0].flags.some((f) => f.code === 'NO_RATE' && f.severity === 'blocking'),
      true
    );
  });

  it('evaluates user-defined spending policies without altering receipt amounts', () => {
    const sample = createSampleBatchReceipts();
    const policies: SpendingPolicy[] = DEFAULT_SPENDING_POLICIES.map((p) => ({
      ...p,
      enabled: true,
    }));
    const cafe = sample.find((r) => r.id === 'rcpt-cafe-flore')!; // Meals, 3825.43 INR > 3500 cap
    const policyFlags = evaluateSpendingPolicies(cafe, sample, policies, 'INR');
    assert.equal(policyFlags.some((f) => f.code === 'POLICY_VIOLATION'), true);
    assert.equal(cafe.convertedAmount, 3825.43); // Financial number untouched
  });
});

describe('Grounded Deterministic Q&A Engine (ledger.ts)', () => {
  it('computes Travel sum strictly from resolved receipts and excludes pending copies', () => {
    const sample = recomputeBatchValidation(createSampleBatchReceipts(), [], 'INR');
    const ast: AskQueryAst = {
      intentType: 'query',
      operation: 'sum',
      category: 'Travel',
      useOriginalCurrency: false,
      interpretedSummary: 'Operation: sum · Category: Travel · Currency: INR · Resolved only',
    };
    const res = executeDeterministicQuery('How much did we spend on Travel?', ast, sample, 'INR');
    // Resolved Travel receipts: JR East orig (1310.40) + Uber India (640.00) = 1950.40 INR
    // JR East copy (needs_review) is NOT double-counted!
    assert.equal(res.displayAnswer, '1,950.40 INR');
    assert.equal(res.matchedReceipts.length, 2);
    assert.equal(res.pendingExcludedCount, 3);
  });

  it('ranks top merchant, lists duplicates, missing tax, and handles refusals explicitly', () => {
    const sample = recomputeBatchValidation(createSampleBatchReceipts(), [], 'INR');

    const topMerchant = executeDeterministicQuery(
      'Which merchant received the most money?',
      {
        intentType: 'query',
        operation: 'top_merchant',
        useOriginalCurrency: false,
        interpretedSummary: 'Top merchant',
      },
      sample,
      'INR'
    );
    assert.match(topMerchant.displayAnswer, /Hotel Mercure Lyon/);

    const dups = executeDeterministicQuery(
      'Are there duplicate expenses?',
      {
        intentType: 'query',
        operation: 'list',
        duplicatesOnly: true,
        useOriginalCurrency: false,
        interpretedSummary: 'Duplicate receipts',
      },
      sample,
      'INR'
    );
    assert.equal(dups.matchedReceipts.length, 1);
    assert.equal(dups.matchedReceipts[0].id, 'rcpt-jr-copy');

    const refusal = executeDeterministicQuery(
      'Will we exceed next month budget?',
      {
        intentType: 'refuse',
        refusalTitle: 'Cannot answer policy or forecast questions',
        refusalMessage: 'ProofSpend does not forecast future budgets.',
        useOriginalCurrency: false,
        interpretedSummary: 'Refused',
      },
      sample,
      'INR'
    );
    assert.equal(refusal.ast.intentType, 'refuse');
    assert.equal(refusal.matchedReceipts.length, 0);
  });
});

describe('Report & CSV Reconciliation Consistency (exportReport.ts)', () => {
  it('ensures CSV grand total equals confirmed total and sum of category subtotals', () => {
    const sample = recomputeBatchValidation(createSampleBatchReceipts(), [], 'INR');
    const summary = computeBatchSummary(sample, 'INR');
    const confirmed = computeConfirmedTotal(sample, 'INR');
    const categorySum = sumMoney(
      summary.categories.map((c) => c.total),
      'INR'
    );
    const { csv, includedCount, grandTotal } = buildCsvContent(sample, 'INR');

    assert.equal(confirmed, 28412.65);
    assert.equal(summary.confirmedTotal, confirmed);
    assert.equal(categorySum, confirmed);
    assert.equal(grandTotal, confirmed);
    assert.equal(includedCount, 4);
    assert.ok(csv.includes('28412.65'));
  });

  it('neutralizes CSV spreadsheet formula injection characters', () => {
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+1234'), "'+1234");
    assert.equal(escapeCsvCell('@cmd'), "'@cmd");
    assert.equal(escapeCsvCell('Normal Merchant, Inc.'), '"Normal Merchant, Inc."');
  });
});
