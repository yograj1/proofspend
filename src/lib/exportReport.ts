import { jsPDF } from 'jspdf';
import { Receipt, ReportCurrency } from '../types.ts';
import {
  computeBatchSummary,
  formatMoney,
  formatNumber,
  getCurrencyDecimals,
  isBlockingReceipt,
  isResolved,
} from './ledger.ts';

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) and escape CSV quotes.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(
  receipts: Receipt[],
  targetCurrency: ReportCurrency
): { csv: string; includedCount: number; excludedCount: number; grandTotal: number } {
  const included = receipts.filter((r) => isResolved(r) && !isBlockingReceipt(r));
  const excluded = receipts.filter((r) => r.status === 'excluded');
  const summary = computeBatchSummary(receipts, targetCurrency);

  const headers = [
    'Receipt ID',
    'Merchant',
    'Transaction Date',
    'Original Amount',
    'Original Currency',
    'Tax',
    'Category',
    'Target Currency',
    'Exchange Rate',
    'Rate Date',
    'Rate Source',
    'Converted Total',
    'Confidence',
    'Review Status',
    'Validation Flags',
  ];

  const rows: string[][] = [headers];

  for (const r of included) {
    const avgScore =
      [r.merchantScore, r.dateScore, r.totalScore, r.currencyScore].filter(
        (s): s is number => typeof s === 'number'
      );
    const confidenceLabel =
      r.status === 'corrected'
        ? 'User confirmed'
        : avgScore.length > 0
          ? `${Math.round((avgScore.reduce((a, b) => a + b, 0) / avgScore.length) * 100)}%`
          : 'High';

    const decOrig = getCurrencyDecimals(r.currency);
    const decTarget = getCurrencyDecimals(targetCurrency);

    rows.push([
      r.id,
      r.merchant,
      r.date || '',
      r.total !== null ? r.total.toFixed(decOrig) : '',
      r.currency || '',
      r.tax !== null ? r.tax.toFixed(decOrig) : '',
      r.category,
      targetCurrency,
      r.fxRate !== null ? String(r.fxRate) : '',
      r.fxRateDate || '',
      r.fxSource || '',
      r.convertedAmount !== null ? r.convertedAmount.toFixed(decTarget) : '',
      confidenceLabel,
      r.status === 'corrected' ? 'Corrected & Confirmed' : 'Auto-accepted',
      r.flags.map((f) => f.code).join('; '),
    ]);
  }

  // Blank separator + summary reconciliation rows
  rows.push([]);
  rows.push([
    'SUMMARY',
    `Verified Total (${included.length} receipts)`,
    summary.reportingPeriod,
    '',
    '',
    '',
    'ALL CATEGORIES',
    targetCurrency,
    '',
    '',
    '',
    summary.confirmedTotal.toFixed(getCurrencyDecimals(targetCurrency)),
    '',
    `Excluded: ${excluded.length}`,
    '',
  ]);

  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return {
    csv,
    includedCount: included.length,
    excludedCount: excluded.length,
    grandTotal: summary.confirmedTotal,
  };
}

export function triggerCsvDownload(
  receipts: Receipt[],
  targetCurrency: ReportCurrency,
  batchName: string
): { fileName: string; sizeLabel: string } {
  const { csv } = buildCsvContent(receipts, targetCurrency);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const slug = batchName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'proofspend_batch';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `ProofSpend_${slug}_${dateStamp}_${targetCurrency}.csv`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    fileName,
    sizeLabel: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
  };
}

export function triggerPdfDownload(
  receipts: Receipt[],
  targetCurrency: ReportCurrency,
  batchName: string
): { fileName: string; sizeLabel: string } {
  const summary = computeBatchSummary(receipts, targetCurrency);
  const included = receipts.filter((r) => isResolved(r) && !isBlockingReceipt(r));
  const excluded = receipts.filter((r) => r.status === 'excluded');
  const unresolved = receipts.filter((r) => isBlockingReceipt(r));
  const warnings = included.filter((r) =>
    r.flags.some((f) => f.severity === 'warning' || f.code === 'POLICY_VIOLATION')
  );

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  // Header
  doc.setFillColor(0, 65, 49);
  doc.rect(margin, y - 16, 10, 26, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(25, 28, 27);
  doc.text('ProofSpend — Verified Expense Report', margin + 18, y);

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(63, 73, 68);
  const reportStatus = unresolved.length === 0 ? 'VERIFIED & RECONCILED' : 'DRAFT (UNRESOLVED ITEMS PRESENT)';
  doc.text(
    `Batch: ${batchName}  |  Period: ${summary.reportingPeriod}  |  Status: ${reportStatus}`,
    margin + 18,
    y
  );

  y += 14;
  doc.text(
    `Target Currency: ${targetCurrency}  |  Generated: ${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`,
    margin + 18,
    y
  );

  y += 22;
  doc.setDrawColor(191, 201, 195);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // KPI Strip
  doc.setFillColor(242, 244, 241);
  doc.rect(margin, y - 14, pageWidth - margin * 2, 50, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(63, 73, 68);
  doc.text('VERIFIED GRAND TOTAL', margin + 12, y);
  doc.text('INCLUDED RECEIPTS', margin + 210, y);
  doc.text('EXCLUDED ITEMS', margin + 335, y);
  doc.text('UNRESOLVED ITEMS', margin + 435, y);

  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(0, 65, 49);
  doc.text(formatMoney(summary.confirmedTotal, targetCurrency), margin + 12, y);
  doc.setTextColor(25, 28, 27);
  doc.setFontSize(13);
  doc.text(String(included.length), margin + 210, y);
  doc.text(String(excluded.length), margin + 335, y);
  doc.text(String(unresolved.length), margin + 435, y);

  y += 30;

  // Original Currency Totals Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(25, 28, 27);
  doc.text('Original Amounts Grouped by Currency', margin, y);
  y += 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(63, 73, 68);
  doc.text('Currency', margin, y);
  doc.text('Receipts', margin + 90, y);
  doc.text('Original Sum', margin + 180, y);
  doc.text(`Converted (${targetCurrency})`, margin + 330, y);
  y += 6;
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(25, 28, 27);
  for (const grp of summary.originalByCurrency) {
    ensureSpace(16);
    doc.text(grp.currency, margin, y);
    doc.text(String(grp.count), margin + 90, y);
    doc.text(formatMoney(grp.originalTotal, grp.currency), margin + 180, y);
    doc.text(formatMoney(grp.convertedTotal, targetCurrency), margin + 330, y);
    y += 15;
  }

  y += 14;

  // Category Breakdown
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Category Breakdown', margin, y);
  y += 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(63, 73, 68);
  doc.text('Category', margin, y);
  doc.text('Count', margin + 200, y);
  doc.text('Share', margin + 270, y);
  doc.text(`Subtotal (${targetCurrency})`, margin + 350, y);
  y += 6;
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(25, 28, 27);
  for (const cat of summary.categories) {
    ensureSpace(16);
    doc.text(cat.category, margin, y);
    doc.text(String(cat.count), margin + 200, y);
    doc.text(`${formatNumber(cat.percentage, 1)}%`, margin + 270, y);
    doc.text(formatMoney(cat.total, targetCurrency), margin + 350, y);
    y += 15;
  }

  y += 16;

  // Itemized Verified Receipts
  ensureSpace(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Verified Receipts & Exchange Rate Provenance', margin, y);
  y += 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 73, 68);
  doc.text('Date', margin, y);
  doc.text('Merchant & File', margin + 62, y);
  doc.text('Category', margin + 205, y);
  doc.text('Original', margin + 285, y);
  doc.text('FX Rate & Source', margin + 365, y);
  doc.text(`Converted`, pageWidth - margin - 62, y);
  y += 6;
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(25, 28, 27);

  for (const r of included) {
    ensureSpace(26);
    const merchantAscii = r.merchant.length > 26 ? `${r.merchant.slice(0, 25)}...` : r.merchant;
    doc.text(r.date || '—', margin, y);
    doc.text(merchantAscii, margin + 62, y);
    doc.text(r.category.slice(0, 15), margin + 205, y);
    doc.text(formatMoney(r.total, r.currency), margin + 285, y);
    const fxLabel =
      r.fxSource === 'No conversion'
        ? 'No conversion'
        : `${r.fxRate ?? '—'} (${r.fxSource || 'FX'} ${r.fxRateDate || ''})`;
    doc.text(fxLabel.slice(0, 26), margin + 365, y);
    doc.text(formatMoney(r.convertedAmount, targetCurrency), pageWidth - margin - 62, y);
    y += 12;

    doc.setFontSize(7.5);
    doc.setTextColor(111, 121, 116);
    const statusNote =
      r.status === 'corrected'
        ? `User confirmed (${r.userCorrectedFields.length} edited)`
        : 'Auto-accepted';
    doc.text(`File: ${r.fileName} · ${statusNote}`, margin + 62, y);
    doc.setFontSize(8.5);
    doc.setTextColor(25, 28, 27);
    y += 14;
  }

  // Validation & Policy Warnings / Excluded Summary
  if (warnings.length > 0 || excluded.length > 0) {
    y += 10;
    ensureSpace(44);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Audit & Exclusion Notes', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(63, 73, 68);

    for (const w of warnings) {
      ensureSpace(16);
      const wFlags = w.flags
        .filter((f) => f.severity === 'warning' || f.code === 'POLICY_VIOLATION')
        .map((f) => `${f.code}: ${f.detail}`)
        .join(' | ');
      const lines = doc.splitTextToSize(`Warning — ${w.merchant} (${w.fileName}): ${wFlags}`, pageWidth - margin * 2);
      doc.text(lines, margin, y);
      y += lines.length * 11 + 4;
    }

    for (const ex of excluded) {
      ensureSpace(16);
      doc.text(
        `Excluded — ${ex.fileName}: ${ex.excludedReason || 'Excluded by reviewer'}`,
        margin,
        y
      );
      y += 13;
    }
  }

  // Footer provenance line
  ensureSpace(28);
  y += 10;
  doc.setDrawColor(191, 201, 195);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  doc.setFontSize(8);
  doc.setTextColor(111, 121, 116);
  doc.text(
    'All totals and currency conversions computed deterministically in code. Historical exchange rates sourced from Frankfurter (ECB) or explicit manual overrides.',
    margin,
    y
  );

  const blob = doc.output('blob');
  const slug = batchName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'proofspend_batch';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `ProofSpend_${slug}_${dateStamp}_${targetCurrency}.pdf`;
  doc.save(fileName);

  return {
    fileName,
    sizeLabel: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
  };
}
