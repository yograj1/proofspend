import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ExpenseCategory,
  FieldConfidence,
  Receipt,
  ReportCurrency,
  SpendingPolicy,
} from '../types.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string | null;
  authProvider: 'password' | 'google.com';
  termsAcceptedAt?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceSettingsDoc {
  ownerId: string;
  batchName: string;
  targetCurrency: ReportCurrency;
  policies: SpendingPolicy[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExportReportRecord {
  ownerId: string;
  id: string;
  batchName: string;
  format: 'CSV' | 'PDF';
  fileName: string;
  targetCurrency: ReportCurrency;
  confirmedTotal: number;
  includedCount: number;
  excludedCount: number;
  reportingPeriod: string;
  status: 'finalized';
  createdAt?: unknown;
}

function clampString(val: string | null | undefined, max: number): string | null {
  if (val === null || val === undefined) return null;
  return val.slice(0, max);
}

function clampRequiredString(val: string | null | undefined, fallback: string, max: number): string {
  const s = (val || '').trim();
  return (s || fallback).slice(0, max);
}

/**
 * Ensures the verified user's profile document exists under users/{uid}.
 * Avoids duplicate creation by checking existence first.
 */
export async function ensureUserProfile(
  user: User,
  termsAcceptedAt?: string
): Promise<UserProfileDoc | null> {
  if (!db) return null;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileDoc;
    }

    const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
    const displayName = clampRequiredString(
      user.displayName || user.email?.split('@')[0],
      'ProofSpend User',
      120
    );
    const email = clampRequiredString(user.email, '', 254);

    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      email,
      photoURL: clampString(user.photoURL, 1000),
      authProvider: isGoogle ? 'google.com' : 'password',
      termsAcceptedAt: clampString(termsAcceptedAt || new Date().toISOString(), 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return {
      uid: user.uid,
      displayName,
      email,
      photoURL: user.photoURL || null,
      authProvider: isGoogle ? 'google.com' : 'password',
      termsAcceptedAt: (payload.termsAcceptedAt as string) || null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfileName(uid: string, displayName: string): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampRequiredString(displayName, 'ProofSpend User', 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadUserWorkspace(uid: string): Promise<{
  settings: WorkspaceSettingsDoc | null;
  receipts: Receipt[];
  reports: ExportReportRecord[];
}> {
  if (!db) {
    return { settings: null, receipts: [], reports: [] };
  }

  let settings: WorkspaceSettingsDoc | null = null;
  const receipts: Receipt[] = [];
  const reports: ExportReportRecord[] = [];

  // 1. Settings
  const settingsPath = `users/${uid}/settings/workspace`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'workspace'));
    if (snap.exists()) {
      settings = snap.data() as WorkspaceSettingsDoc;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, settingsPath);
  }

  // 2. Private receipts (scoped by ownerId and bounded to 50)
  const receiptsPath = `users/${uid}/receipts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'receipts'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snaps = await getDocs(q);
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      receipts.push({
        id: String(d.id || docSnap.id),
        fileName: String(d.fileName || 'receipt'),
        fileSizeBytes: Number(d.fileSizeBytes || 0),
        fileSizeLabel: String(d.fileSizeLabel || '0 KB'),
        mimeType: String(d.mimeType || 'image/jpeg'),
        fileHash: d.fileHash ?? undefined,
        uploadedAtUtc: String(d.uploadedAtUtc || new Date().toISOString()),
        status: d.status || 'needs_review',
        merchant: String(d.merchant || ''),
        merchantConfidence: (d.merchantConfidence as FieldConfidence) || 'high',
        merchantScore: typeof d.merchantScore === 'number' ? d.merchantScore : undefined,
        aiMerchant: String(d.aiMerchant || d.merchant || ''),
        date: d.date ?? null,
        dateConfidence: (d.dateConfidence as FieldConfidence) || 'high',
        dateScore: typeof d.dateScore === 'number' ? d.dateScore : undefined,
        aiDate: d.aiDate ?? null,
        passBDate: d.passBDate ?? null,
        total: typeof d.total === 'number' ? d.total : null,
        totalConfidence: (d.totalConfidence as FieldConfidence) || 'high',
        totalScore: typeof d.totalScore === 'number' ? d.totalScore : undefined,
        aiTotal: typeof d.aiTotal === 'number' ? d.aiTotal : null,
        currency: d.currency ?? null,
        currencyConfidence: (d.currencyConfidence as FieldConfidence) || 'high',
        currencyScore: typeof d.currencyScore === 'number' ? d.currencyScore : undefined,
        aiCurrency: d.aiCurrency ?? null,
        ambiguousCurrencySymbol: d.ambiguousCurrencySymbol ?? null,
        tax: typeof d.tax === 'number' ? d.tax : null,
        taxConfidence: (d.taxConfidence as FieldConfidence) || 'missing',
        taxScore: typeof d.taxScore === 'number' ? d.taxScore : undefined,
        aiTax: typeof d.aiTax === 'number' ? d.aiTax : null,
        subtotal: typeof d.subtotal === 'number' ? d.subtotal : null,
        discount: typeof d.discount === 'number' ? d.discount : null,
        otherCharges: typeof d.otherCharges === 'number' ? d.otherCharges : null,
        lineItems: Array.isArray(d.lineItems) ? d.lineItems : [],
        lineItemsSum: typeof d.lineItemsSum === 'number' ? d.lineItemsSum : null,
        language: d.language ?? null,
        paymentMethod: d.paymentMethod ?? null,
        receiptNumber: d.receiptNumber ?? null,
        evidence: d.evidence ?? undefined,
        category: (d.category as ExpenseCategory) || 'Other',
        categoryConfidence: (d.categoryConfidence as FieldConfidence) || 'ai_suggested',
        flags: Array.isArray(d.flags) ? d.flags : [],
        duplicateOfId: d.duplicateOfId ?? null,
        duplicateDismissed: Boolean(d.duplicateDismissed),
        excludedReason: d.excludedReason ?? null,
        failureReason: d.failureReason ?? undefined,
        fxRate: typeof d.fxRate === 'number' ? d.fxRate : null,
        fxRateDate: d.fxRateDate ?? null,
        fxRequestedDate: d.fxRequestedDate ?? null,
        fxConvertedAtUtc: d.fxConvertedAtUtc ?? null,
        fxSource: d.fxSource ?? null,
        convertedAmount: typeof d.convertedAmount === 'number' ? d.convertedAmount : null,
        userCorrectedFields: Array.isArray(d.userCorrectedFields) ? d.userCorrectedFields : [],
        correctionHistory: Array.isArray(d.correctionHistory) ? d.correctionHistory : [],
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, receiptsPath);
  }

  // 3. Finalized export reports audit log (scoped by ownerId and bounded to 25)
  const reportsPath = `users/${uid}/reports`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reports'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snaps = await getDocs(q);
    snaps.forEach((docSnap) => {
      reports.push(docSnap.data() as ExportReportRecord);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, reportsPath);
  }

  return { settings, receipts, reports };
}

export async function saveWorkspaceSettings(
  uid: string,
  data: {
    batchName: string;
    targetCurrency: ReportCurrency;
    policies: SpendingPolicy[];
  }
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/settings/workspace`;
  const ref = doc(db, 'users', uid, 'settings', 'workspace');

  const safePolicies = data.policies.slice(0, 20).map((p) => {
    const item: Record<string, unknown> = {
      id: p.id.slice(0, 64),
      name: p.name.slice(0, 80),
      enabled: Boolean(p.enabled),
      type: p.type,
    };
    if (p.category) item.category = p.category;
    if (typeof p.maxAmountTargetCurrency === 'number') {
      item.maxAmountTargetCurrency = p.maxAmountTargetCurrency;
    }
    if (p.keyword) item.keyword = p.keyword.slice(0, 60);
    return item;
  });

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        batchName: clampRequiredString(data.batchName, 'Expense Batch', 120),
        targetCurrency: data.targetCurrency,
        policies: safePolicies,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        batchName: clampRequiredString(data.batchName, 'Expense Batch', 120),
        targetCurrency: data.targetCurrency,
        policies: safePolicies,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

const VALID_PERSISTABLE_STATUSES = new Set([
  'needs_review',
  'auto_accepted',
  'corrected',
  'excluded',
  'failed',
]);

function sanitizeReceiptId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || `rcpt_${Date.now()}`;
}

export async function upsertUserReceipt(uid: string, receipt: Receipt): Promise<void> {
  if (!db) return;
  if (!VALID_PERSISTABLE_STATUSES.has(receipt.status)) return;

  const safeId = sanitizeReceiptId(receipt.id);
  const path = `users/${uid}/receipts/${safeId}`;
  const ref = doc(db, 'users', uid, 'receipts', safeId);

  const normalizedMime = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'].includes(
    receipt.mimeType
  )
    ? receipt.mimeType
    : 'image/jpeg';

  const safeEvidence = receipt.evidence
    ? {
        merchant: clampString(receipt.evidence.merchant, 140),
        date: clampString(receipt.evidence.date, 80),
        total: clampString(receipt.evidence.total, 80),
        currency: clampString(receipt.evidence.currency, 40),
        tax: clampString(receipt.evidence.tax, 80),
      }
    : null;

  const mutableFields: Record<string, unknown> = {
    status: receipt.status,
    merchant: (receipt.merchant || '').slice(0, 200),
    merchantConfidence: receipt.merchantConfidence,
    date: clampString(receipt.date, 20),
    dateConfidence: receipt.dateConfidence,
    total: typeof receipt.total === 'number' && Number.isFinite(receipt.total) ? receipt.total : null,
    totalConfidence: receipt.totalConfidence,
    currency: clampString(receipt.currency, 10),
    currencyConfidence: receipt.currencyConfidence,
    tax: typeof receipt.tax === 'number' && Number.isFinite(receipt.tax) ? receipt.tax : null,
    taxConfidence: receipt.taxConfidence,
    subtotal:
      typeof receipt.subtotal === 'number' && Number.isFinite(receipt.subtotal)
        ? receipt.subtotal
        : null,
    discount:
      typeof receipt.discount === 'number' && Number.isFinite(receipt.discount)
        ? receipt.discount
        : null,
    otherCharges:
      typeof receipt.otherCharges === 'number' && Number.isFinite(receipt.otherCharges)
        ? receipt.otherCharges
        : null,
    lineItems: (receipt.lineItems || []).slice(0, 50).map((li) => ({
      id: String(li.id).slice(0, 64),
      description: String(li.description).slice(0, 140),
      amount: Number(li.amount) || 0,
    })),
    lineItemsSum:
      typeof receipt.lineItemsSum === 'number' && Number.isFinite(receipt.lineItemsSum)
        ? receipt.lineItemsSum
        : null,
    category: clampRequiredString(receipt.category, 'Other', 60),
    categoryConfidence: receipt.categoryConfidence,
    fxRate:
      typeof receipt.fxRate === 'number' && Number.isFinite(receipt.fxRate)
        ? receipt.fxRate
        : null,
    fxRateDate: clampString(receipt.fxRateDate, 20),
    fxRequestedDate: clampString(receipt.fxRequestedDate, 20),
    fxConvertedAtUtc: clampString(receipt.fxConvertedAtUtc, 40),
    fxSource: clampString(receipt.fxSource, 40),
    convertedAmount:
      typeof receipt.convertedAmount === 'number' && Number.isFinite(receipt.convertedAmount)
        ? receipt.convertedAmount
        : null,
    duplicateOfId: clampString(receipt.duplicateOfId, 128),
    duplicateDismissed: Boolean(receipt.duplicateDismissed),
    excludedReason: clampString(receipt.excludedReason, 200),
    failureReason: clampString(receipt.failureReason, 500),
    userCorrectedFields: (receipt.userCorrectedFields || []).slice(0, 20).map((f) => f.slice(0, 40)),
    flags: (receipt.flags || []).slice(0, 20).map((f) => ({
      code: f.code,
      severity: f.severity,
      title: f.title.slice(0, 120),
      detail: f.detail.slice(0, 300),
    })),
    correctionHistory: (receipt.correctionHistory || []).slice(0, 30).map((c) => ({
      id: c.id.slice(0, 64),
      field: c.field.slice(0, 40),
      originalValue: c.originalValue.slice(0, 160),
      previousValue: c.previousValue.slice(0, 160),
      newValue: c.newValue.slice(0, 160),
      timestampUtc: c.timestampUtc.slice(0, 40),
      source: c.source,
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        id: safeId,
        fileName: clampRequiredString(receipt.fileName, 'receipt', 255),
        fileSizeBytes: Math.min(10485760, Math.max(0, Math.round(receipt.fileSizeBytes || 0))),
        fileSizeLabel: clampRequiredString(receipt.fileSizeLabel, '1 KB', 32),
        mimeType: normalizedMime,
        fileHash: clampString(receipt.fileHash, 128),
        uploadedAtUtc: clampRequiredString(receipt.uploadedAtUtc, new Date().toISOString(), 40),
        aiMerchant: clampString(receipt.aiMerchant, 200),
        merchantScore: typeof receipt.merchantScore === 'number' ? receipt.merchantScore : null,
        aiDate: clampString(receipt.aiDate, 20),
        passBDate: clampString(receipt.passBDate, 20),
        dateScore: typeof receipt.dateScore === 'number' ? receipt.dateScore : null,
        aiTotal: typeof receipt.aiTotal === 'number' ? receipt.aiTotal : null,
        totalScore: typeof receipt.totalScore === 'number' ? receipt.totalScore : null,
        aiCurrency: clampString(receipt.aiCurrency, 10),
        ambiguousCurrencySymbol: clampString(receipt.ambiguousCurrencySymbol, 10),
        currencyScore: typeof receipt.currencyScore === 'number' ? receipt.currencyScore : null,
        aiTax: typeof receipt.aiTax === 'number' ? receipt.aiTax : null,
        taxScore: typeof receipt.taxScore === 'number' ? receipt.taxScore : null,
        language: clampString(receipt.language, 60),
        paymentMethod: clampString(receipt.paymentMethod, 80),
        receiptNumber: clampString(receipt.receiptNumber, 80),
        evidence: safeEvidence,
        createdAt: serverTimestamp(),
        ...mutableFields,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserReceipt(uid: string, receiptId: string): Promise<void> {
  if (!db) return;
  const safeId = sanitizeReceiptId(receiptId);
  const path = `users/${uid}/receipts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'receipts', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearUserReceipts(uid: string, receiptIds: string[]): Promise<void> {
  if (!db) return;
  await Promise.all(receiptIds.map((id) => deleteUserReceipt(uid, id)));
}

export async function recordExportReport(
  uid: string,
  report: Omit<ExportReportRecord, 'ownerId' | 'status' | 'createdAt'>
): Promise<void> {
  if (!db) return;
  const safeId = sanitizeReceiptId(report.id);
  const path = `users/${uid}/reports/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reports', safeId), {
      ownerId: uid,
      id: safeId,
      batchName: clampRequiredString(report.batchName, 'Expense Batch', 120),
      format: report.format,
      fileName: clampRequiredString(report.fileName, 'report', 255),
      targetCurrency: report.targetCurrency,
      confirmedTotal: Number(report.confirmedTotal) || 0,
      includedCount: Math.min(100, Math.max(0, Math.round(report.includedCount))),
      excludedCount: Math.min(100, Math.max(0, Math.round(report.excludedCount))),
      reportingPeriod: clampRequiredString(report.reportingPeriod, 'Session', 60),
      status: 'finalized',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
