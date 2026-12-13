import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ExpenseCategory,
  FieldConfidence,
  FieldCorrection,
  FilterTab,
  LineItem,
  Receipt,
  ReceiptFlag,
  ReportCurrency,
  SpendingPolicy,
  UploadErrorBannerItem,
  WorkspaceView,
} from '../types.ts';
import {
  computeBatchSummary,
  convertMoney,
  formatMoney,
  isBlockingReceipt,
  isProcessing,
  lookupFxRate,
} from '../lib/ledger.ts';
import { recomputeBatchValidation } from '../lib/validation.ts';
import {
  clearSessionState,
  computeFileHash,
  loadSessionState,
  saveSessionState,
} from '../lib/storage.ts';
import {
  clearUserReceipts,
  deleteUserReceipt,
  ExportReportRecord,
  loadUserWorkspace,
  recordExportReport,
  saveWorkspaceSettings,
  upsertUserReceipt,
  UserProfileDoc,
} from '../lib/firestoreStore.ts';
import {
  createSampleBatchReceipts,
  DEFAULT_SPENDING_POLICIES,
} from '../data/sampleBatch.ts';
import { triggerCsvDownload, triggerPdfDownload } from '../lib/exportReport.ts';
import { TopBar } from './TopBar.tsx';
import { EmptyIntake } from './EmptyIntake.tsx';
import { ProcessingView } from './ProcessingView.tsx';
import { ReceiptLedger } from './ReceiptLedger.tsx';
import { ReceiptInspector } from './ReceiptInspector.tsx';
import { AskDrawer } from './AskDrawer.tsx';
import { DuplicateModal } from './DuplicateModal.tsx';
import {
  ClearAllDialog,
  ExcludeReceiptDialog,
  ManualRateDialog,
  SpendingPoliciesDialog,
} from './SupportingDialogs.tsx';
import { BlockedGateView } from './BlockedGateView.tsx';
import { ReportPreviewView } from './ReportPreviewView.tsx';
import { ExportSuccessView } from './ExportSuccessView.tsx';
import { AccountSettingsView } from './auth/AccountSettingsView.tsx';

const MAX_BATCH_FILES = 20;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|pdf)$/i;

const PERSISTABLE_STATUSES = new Set([
  'needs_review',
  'auto_accepted',
  'corrected',
  'excluded',
  'failed',
]);

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file in browser.'));
    reader.readAsDataURL(file);
  });
}

function serializeReceiptForDiff(r: Receipt): string {
  const { imageUrl: _img, base64Data: _b64, pipelineStageDetail: _stage, ...rest } = r;
  return JSON.stringify(rest);
}

interface AuthenticatedWorkspaceProps {
  user: User;
  profile: UserProfileDoc | null;
  activeRoute: '/dashboard' | '/settings';
  onNavigate: (path: string) => void;
  onLogout: () => Promise<void>;
}

export const AuthenticatedWorkspace: React.FC<AuthenticatedWorkspaceProps> = ({
  user,
  profile,
  activeRoute,
  onNavigate,
  onLogout,
}) => {
  const uid = user.uid;

  const [batchName, setBatchName] = useState('Q4 International Travel & Ops');
  const [targetCurrency, setTargetCurrency] = useState<ReportCurrency>('INR');
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [policies, setPolicies] = useState<SpendingPolicy[]>(DEFAULT_SPENDING_POLICIES);
  const [reports, setReports] = useState<ExportReportRecord[]>([]);
  const [view, setView] = useState<WorkspaceView>('intake');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [uploadErrors, setUploadErrors] = useState<UploadErrorBannerItem[]>([]);
  const [isRecalculatingFx, setIsRecalculatingFx] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Drawers & Modals
  const [askOpen, setAskOpen] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [excludeModalReceiptId, setExcludeModalReceiptId] = useState<string | null>(null);
  const [manualRateReceiptId, setManualRateReceiptId] = useState<string | null>(null);
  const [duplicatePairIds, setDuplicatePairIds] = useState<[string, string] | null>(null);

  const [lastExport, setLastExport] = useState<{
    format: 'CSV' | 'PDF';
    fileName: string;
    sizeLabel: string;
    exportedAtUtc: string;
  } | null>(null);

  // Refs for latest state during async callbacks and Firestore diffing
  const targetCurrencyRef = useRef(targetCurrency);
  const policiesRef = useRef(policies);
  const syncedReceiptHashesRef = useRef<Map<string, string>>(new Map());
  const lastSyncedSettingsRef = useRef<string>('');

  useEffect(() => {
    targetCurrencyRef.current = targetCurrency;
  }, [targetCurrency]);
  useEffect(() => {
    policiesRef.current = policies;
  }, [policies]);

  // Hydrate authenticated user's isolated Firestore workspace on login / UID change
  useEffect(() => {
    let active = true;
    setHydrated(false);
    syncedReceiptHashesRef.current = new Map();
    lastSyncedSettingsRef.current = '';

    const hydrate = async () => {
      try {
        const [{ settings, receipts: cloudReceipts, reports: cloudReports }, localCache] =
          await Promise.all([loadUserWorkspace(uid), Promise.resolve(loadSessionState(uid))]);
        if (!active) return;

        const nextBatchName =
          settings?.batchName || localCache?.batchName || 'Q4 International Travel & Ops';
        const nextCurrency = settings?.targetCurrency || localCache?.targetCurrency || 'INR';
        const nextPolicies =
          settings?.policies && settings.policies.length > 0
            ? settings.policies
            : DEFAULT_SPENDING_POLICIES;

        // Re-attach local image previews for the current browser session without storing base64 in Firestore
        const localMediaById = new Map<string, { imageUrl?: string; base64Data?: string }>();
        if (localCache?.receipts) {
          for (const r of localCache.receipts) {
            localMediaById.set(r.id, { imageUrl: r.imageUrl, base64Data: r.base64Data });
          }
        }

        const mergedReceipts = cloudReceipts.map((r) => {
          const media = localMediaById.get(r.id);
          return media ? { ...r, imageUrl: media.imageUrl, base64Data: media.base64Data } : r;
        });

        const validated = recomputeBatchValidation(mergedReceipts, nextPolicies, nextCurrency);

        // Record baseline hashes so hydration itself never triggers redundant Firestore writes
        const baselineMap = new Map<string, string>();
        for (const r of validated) {
          if (PERSISTABLE_STATUSES.has(r.status)) {
            baselineMap.set(r.id, serializeReceiptForDiff(r));
          }
        }
        syncedReceiptHashesRef.current = baselineMap;
        lastSyncedSettingsRef.current = JSON.stringify({
          batchName: nextBatchName,
          targetCurrency: nextCurrency,
          policies: nextPolicies,
        });

        setBatchName(nextBatchName);
        setTargetCurrency(nextCurrency);
        setPolicies(nextPolicies);
        setReceipts(validated);
        setReports(cloudReports);
        setSelectedReceiptId(validated[0]?.id || null);
        setView(validated.length > 0 ? 'workspace' : 'intake');
      } catch {
        if (!active) return;
        // Fallback cleanly to empty workspace if network is temporarily offline
        setReceipts([]);
        setReports([]);
        setView('intake');
      } finally {
        if (active) setHydrated(true);
      }
    };

    void hydrate();

    return () => {
      active = false;
    };
  }, [uid]);

  // Keep user-scoped local media cache in sync (never shared across users)
  useEffect(() => {
    if (!hydrated) return;
    if (receipts.length === 0) {
      clearSessionState(uid);
      return;
    }
    saveSessionState(
      {
        batchName,
        targetCurrency,
        receipts,
        policies,
        savedAtUtc: new Date().toISOString(),
      },
      uid
    );
  }, [hydrated, uid, batchName, targetCurrency, receipts, policies]);

  // Debounced Firestore sync for workspace settings (batchName, targetCurrency, policies)
  useEffect(() => {
    if (!hydrated) return;
    const serialized = JSON.stringify({ batchName, targetCurrency, policies });
    if (serialized === lastSyncedSettingsRef.current) return;

    const timer = window.setTimeout(() => {
      lastSyncedSettingsRef.current = serialized;
      void saveWorkspaceSettings(uid, { batchName, targetCurrency, policies }).catch(() => {
        // Non-blocking sync retry on next mutation
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [hydrated, uid, batchName, targetCurrency, policies]);

  // Debounced Firestore diff-sync for user's receipts (only writes changed receipts)
  useEffect(() => {
    if (!hydrated) return;

    const timer = window.setTimeout(() => {
      const prevMap = syncedReceiptHashesRef.current;
      const nextMap = new Map<string, string>();
      const toUpsert: Receipt[] = [];
      const toDelete: string[] = [];

      for (const r of receipts) {
        if (!PERSISTABLE_STATUSES.has(r.status)) continue;
        const hash = serializeReceiptForDiff(r);
        nextMap.set(r.id, hash);
        if (prevMap.get(r.id) !== hash) {
          toUpsert.push(r);
        }
      }

      for (const existingId of prevMap.keys()) {
        if (!nextMap.has(existingId)) {
          toDelete.push(existingId);
        }
      }

      if (toUpsert.length === 0 && toDelete.length === 0) return;

      syncedReceiptHashesRef.current = nextMap;
      void Promise.all([
        ...toUpsert.map((r) => upsertUserReceipt(uid, r)),
        ...toDelete.map((id) => deleteUserReceipt(uid, id)),
      ]).catch(() => {
        // Preserve local UI responsiveness on transient offline writes
      });
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [hydrated, uid, receipts]);

  const summary = useMemo(
    () => computeBatchSummary(receipts, targetCurrency),
    [receipts, targetCurrency]
  );

  const selectedReceipt = useMemo(
    () => receipts.find((r) => r.id === selectedReceiptId) || null,
    [receipts, selectedReceiptId]
  );

  const updateReceiptsValidated = useCallback(
    (
      updater: (prev: Receipt[]) => Receipt[],
      overrideCurrency?: ReportCurrency,
      overridePolicies?: SpendingPolicy[]
    ) => {
      setReceipts((prev) =>
        recomputeBatchValidation(
          updater(prev),
          overridePolicies ?? policiesRef.current,
          overrideCurrency ?? targetCurrencyRef.current
        )
      );
    },
    []
  );

  const handleLoadSampleBatch = () => {
    const sample = recomputeBatchValidation(
      createSampleBatchReceipts(),
      policies,
      targetCurrency
    );
    setBatchName('Q4 International Travel & Ops');
    setReceipts(sample);
    setSelectedReceiptId(sample[0]?.id || null);
    setFilterTab('all');
    setUploadErrors([]);
    setView('workspace');

    if (targetCurrency !== 'INR') {
      void recalculateBatchFx(sample, targetCurrency);
    }
  };

  const recalculateBatchFx = async (
    sourceReceipts: Receipt[],
    nextCurrency: ReportCurrency
  ) => {
    setIsRecalculatingFx(true);
    try {
      const updated = await Promise.all(
        sourceReceipts.map(async (r) => {
          if (r.status === 'excluded' || r.status === 'failed' || isProcessing(r)) {
            return r;
          }
          if (!r.currency || !r.date || r.total === null) {
            return {
              ...r,
              fxRate: null,
              fxRateDate: null,
              fxRequestedDate: r.date,
              fxSource: null,
              convertedAmount: null,
            };
          }
          const fx = await lookupFxRate(r.currency, nextCurrency, r.date);
          if (!fx.ok) {
            return {
              ...r,
              fxRate: null,
              fxRateDate: null,
              fxRequestedDate: r.date,
              fxSource: null,
              convertedAmount: null,
              status: r.status === 'auto_accepted' ? ('needs_review' as const) : r.status,
            };
          }
          return {
            ...r,
            fxRate: fx.rate,
            fxRateDate: fx.effectiveDate,
            fxRequestedDate: fx.requestedDate,
            fxConvertedAtUtc: fx.fetchedAtUtc,
            fxSource: fx.source,
            convertedAmount: convertMoney(r.total, fx.rate, nextCurrency),
          };
        })
      );
      setReceipts(recomputeBatchValidation(updated, policiesRef.current, nextCurrency));
    } finally {
      setIsRecalculatingFx(false);
    }
  };

  const handleCurrencyChange = async (nextCurrency: ReportCurrency) => {
    if (nextCurrency === targetCurrency) return;
    setTargetCurrency(nextCurrency);
    targetCurrencyRef.current = nextCurrency;
    if (receipts.length > 0) {
      await recalculateBatchFx(receipts, nextCurrency);
    }
  };

  const processSingleReceipt = useCallback(
    async (receiptId: string, fileName: string, mimeType: string, base64Data: string) => {
      setReceipts((prev) =>
        prev.map((r) =>
          r.id === receiptId
            ? {
                ...r,
                status: 'reading',
                pipelineStageDetail: 'Extracting structured fields (Pass A & Pass B)...',
                failureReason: undefined,
              }
            : r
        )
      );

      try {
        const res = await fetch('/api/extract-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName, mimeType, base64Data }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || 'Gemini extraction failed.');
        }

        const passA = data.passA || {};
        const passB = data.passB || {};

        setReceipts((prev) =>
          prev.map((r) =>
            r.id === receiptId
              ? { ...r, status: 'checking', pipelineStageDetail: 'Validating fields & arithmetic...' }
              : r
          )
        );

        const isNotReceipt = passA.isReceipt === false;
        const extractedFlags: ReceiptFlag[] = [];

        if (isNotReceipt) {
          extractedFlags.push({
            code: 'NOT_A_RECEIPT',
            severity: 'info',
            title: 'NOT_A_RECEIPT · Excluded',
            detail:
              passA.notReceiptReason ||
              'Document does not appear to be a financial receipt or invoice.',
          });
        } else {
          if (passA.legibility === 'unreadable') {
            extractedFlags.push({
              code: 'UNREADABLE',
              severity: 'blocking',
              title: 'UNREADABLE · Blocking',
              detail:
                passA.legibilityNote ||
                'Image quality prevented reliable extraction. Enter values manually or exclude.',
            });
          } else if (passA.legibility === 'partial') {
            extractedFlags.push({
              code: 'PARTIAL_LEGIBILITY',
              severity: 'warning',
              title: 'PARTIAL_LEGIBILITY · Warning',
              detail:
                passA.legibilityNote ||
                'Some receipt text was faint or creased. Confirm extracted fields.',
            });
          }
        }

        const dateDisagreement =
          Boolean(passA.date) && Boolean(passB.date) && passA.date !== passB.date;

        if (!isNotReceipt && (dateDisagreement || passA.ambiguousDateNote)) {
          extractedFlags.push({
            code: 'AMBIGUOUS_DATE',
            severity: 'warning',
            title: 'AMBIGUOUS_DATE · Warning',
            detail:
              passA.ambiguousDateNote ||
              `Pass A read ${passA.date} while Pass B read ${passB.date}. Confirm transaction date.`,
          });
        }

        const merchant = (passA.merchant || '').trim();
        const date = passA.date || null;
        const total =
          typeof passA.total === 'number' && Number.isFinite(passA.total) ? passA.total : null;
        const currency =
          typeof passA.currency === 'string' && /^[A-Z]{3}$/.test(passA.currency.trim().toUpperCase())
            ? passA.currency.trim().toUpperCase()
            : null;
        const tax = typeof passA.tax === 'number' && Number.isFinite(passA.tax) ? passA.tax : null;
        const subtotal =
          typeof passA.subtotal === 'number' && Number.isFinite(passA.subtotal)
            ? passA.subtotal
            : null;
        const discount =
          typeof passA.discount === 'number' && Number.isFinite(passA.discount)
            ? passA.discount
            : null;
        const otherCharges =
          typeof passA.otherCharges === 'number' && Number.isFinite(passA.otherCharges)
            ? passA.otherCharges
            : null;

        const lineItems: LineItem[] = Array.isArray(passA.lineItems)
          ? passA.lineItems
              .filter(
                (li: unknown): li is { description: string; amount: number } =>
                  Boolean(li) &&
                  typeof (li as { description?: unknown }).description === 'string' &&
                  typeof (li as { amount?: unknown }).amount === 'number'
              )
              .map((li: { description: string; amount: number }, i: number) => ({
                id: `li-${receiptId}-${i}`,
                description: li.description,
                amount: li.amount,
              }))
          : [];

        let fxRate: number | null = null;
        let fxRateDate: string | null = null;
        let fxRequestedDate: string | null = date;
        let fxConvertedAtUtc: string | null = null;
        let fxSource: Receipt['fxSource'] = null;
        let convertedAmount: number | null = null;

        const currentTarget = targetCurrencyRef.current;

        if (!isNotReceipt && currency && date && total !== null) {
          setReceipts((prev) =>
            prev.map((r) =>
              r.id === receiptId
                ? {
                    ...r,
                    status: 'converting',
                    pipelineStageDetail: `Fetching ${currency} → ${currentTarget} rate for ${date}...`,
                  }
                : r
            )
          );

          const fx = await lookupFxRate(currency, currentTarget, date);
          if (fx.ok) {
            fxRate = fx.rate;
            fxRateDate = fx.effectiveDate;
            fxRequestedDate = fx.requestedDate;
            fxConvertedAtUtc = fx.fetchedAtUtc;
            fxSource = fx.source;
            convertedAmount = convertMoney(total, fx.rate, currentTarget);
          }
        }

        const dateConf: FieldConfidence = dateDisagreement
          ? 'low'
          : (passA.dateConfidence as FieldConfidence) || (date ? 'high' : 'missing');

        const requiredComplete = Boolean(merchant && date && total !== null && currency);
        const allRequiredHigh =
          passA.merchantConfidence === 'high' &&
          dateConf === 'high' &&
          passA.totalConfidence === 'high' &&
          passA.currencyConfidence === 'high';

        const hasFxIfNeeded = !currency || currency === currentTarget || fxRate !== null;

        const provisionalStatus: Receipt['status'] = isNotReceipt
          ? 'excluded'
          : requiredComplete && allRequiredHigh && hasFxIfNeeded && extractedFlags.length === 0
            ? 'auto_accepted'
            : 'needs_review';

        updateReceiptsValidated((prev) => {
          const next = prev.map((r) => {
            if (r.id !== receiptId) return r;
            return {
              ...r,
              status: provisionalStatus,
              pipelineStageDetail: undefined,
              merchant: merchant || fileName,
              merchantConfidence:
                (passA.merchantConfidence as FieldConfidence) || (merchant ? 'high' : 'missing'),
              merchantScore: typeof passA.merchantScore === 'number' ? passA.merchantScore : undefined,
              aiMerchant: merchant,
              date,
              dateConfidence: dateConf,
              dateScore: typeof passA.dateScore === 'number' ? passA.dateScore : undefined,
              aiDate: date,
              passBDate: dateDisagreement ? passB.date : null,
              total,
              totalConfidence:
                (passA.totalConfidence as FieldConfidence) || (total !== null ? 'high' : 'missing'),
              totalScore: typeof passA.totalScore === 'number' ? passA.totalScore : undefined,
              aiTotal: total,
              currency,
              currencyConfidence:
                (passA.currencyConfidence as FieldConfidence) || (currency ? 'high' : 'missing'),
              currencyScore: typeof passA.currencyScore === 'number' ? passA.currencyScore : undefined,
              aiCurrency: currency,
              ambiguousCurrencySymbol: passA.ambiguousCurrencySymbol || null,
              tax,
              taxConfidence:
                (passA.taxConfidence as FieldConfidence) || (tax !== null ? 'high' : 'missing'),
              taxScore: typeof passA.taxScore === 'number' ? passA.taxScore : undefined,
              aiTax: tax,
              subtotal,
              discount,
              otherCharges,
              lineItems,
              language: passA.language || null,
              paymentMethod: passA.paymentMethod || null,
              receiptNumber: passA.receiptNumber || null,
              evidence: {
                merchant: passA.merchantEvidence || null,
                date: passA.dateEvidence || null,
                total: passA.totalEvidence || null,
                currency: passA.currencyEvidence || null,
                tax: passA.taxEvidence || null,
              },
              category: (passA.category as ExpenseCategory) || 'Other',
              categoryConfidence: 'ai_suggested' as const,
              flags: extractedFlags,
              excludedReason: isNotReceipt
                ? passA.notReceiptReason || 'Not a receipt'
                : null,
              fxRate,
              fxRateDate,
              fxRequestedDate,
              fxConvertedAtUtc,
              fxSource,
              convertedAmount,
            };
          });

          const validated = recomputeBatchValidation(
            next,
            policiesRef.current,
            targetCurrencyRef.current
          );
          return validated.map((r) => {
            if (
              r.id === receiptId &&
              r.status === 'auto_accepted' &&
              r.flags.some((f) => f.severity === 'blocking' || f.severity === 'warning')
            ) {
              return { ...r, status: 'needs_review' as const };
            }
            return r;
          });
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Receipt processing failed.';
        setReceipts((prev) =>
          prev.map((r) =>
            r.id === receiptId
              ? {
                  ...r,
                  status: 'failed',
                  pipelineStageDetail: undefined,
                  failureReason: message,
                  flags: [
                    {
                      code: 'FAILED_EXTRACTION',
                      severity: 'blocking',
                      title: 'FAILED_EXTRACTION · Blocking',
                      detail: message,
                    },
                  ],
                }
              : r
          )
        );
      }
    },
    [updateReceiptsValidated]
  );

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    const newErrors: UploadErrorBannerItem[] = [];
    const acceptedFiles: File[] = [];

    let remainingSlots = MAX_BATCH_FILES - receipts.length;

    for (const file of incoming) {
      const mimeOk =
        ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) || ALLOWED_EXTENSIONS.test(file.name);
      if (!mimeOk) {
        newErrors.push({
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          type: 'unsupported_format',
          title: 'Unsupported file format',
          detail: 'Only JPG, JPEG, PNG, and PDF receipts are accepted.',
        });
        continue;
      }

      if (file.size > MAX_FILE_BYTES) {
        newErrors.push({
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          type: 'file_too_large',
          title: 'File exceeds 10 MB limit',
          detail: `File is ${formatFileSize(file.size)}. Compress or upload a smaller scan.`,
        });
        continue;
      }

      if (remainingSlots <= 0) {
        newErrors.push({
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          type: 'batch_limit',
          title: 'Batch limit reached (20 files)',
          detail: 'Remove existing files or start a new batch to upload more receipts.',
        });
        continue;
      }

      remainingSlots -= 1;
      acceptedFiles.push(file);
    }

    if (newErrors.length > 0) {
      setUploadErrors((prev) => [...newErrors, ...prev]);
    }

    if (acceptedFiles.length === 0) return;

    const prepared: { receipt: Receipt; base64Data: string }[] = [];

    for (const file of acceptedFiles) {
      try {
        const [dataUrl, fileHash] = await Promise.all([
          readFileAsDataUrl(file),
          computeFileHash(file),
        ]);
        const commaIdx = dataUrl.indexOf(',');
        const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        const id = `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const normalizedMime =
          file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

        prepared.push({
          base64Data,
          receipt: {
            id,
            fileName: file.name,
            fileSizeBytes: file.size,
            fileSizeLabel: formatFileSize(file.size),
            mimeType: normalizedMime,
            fileHash,
            uploadedAtUtc: new Date().toISOString(),
            imageUrl: dataUrl,
            base64Data,
            status: 'queued',
            pipelineStageDetail: 'Queued for extraction...',
            merchant: file.name,
            merchantConfidence: 'missing',
            aiMerchant: '',
            date: null,
            dateConfidence: 'missing',
            aiDate: null,
            total: null,
            totalConfidence: 'missing',
            aiTotal: null,
            currency: null,
            currencyConfidence: 'missing',
            aiCurrency: null,
            tax: null,
            taxConfidence: 'missing',
            aiTax: null,
            category: 'Other',
            categoryConfidence: 'ai_suggested',
            flags: [],
            fxRate: null,
            fxRateDate: null,
            fxSource: null,
            convertedAmount: null,
            userCorrectedFields: [],
            correctionHistory: [],
          },
        });
      } catch {
        setUploadErrors((prev) => [
          {
            id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            type: 'failed_upload',
            title: 'Could not read file',
            detail: 'The browser failed to read this local file.',
          },
          ...prev,
        ]);
      }
    }

    if (prepared.length === 0) return;

    setReceipts((prev) => [...prepared.map((p) => p.receipt), ...prev]);
    if (!selectedReceiptId) {
      setSelectedReceiptId(prepared[0].receipt.id);
    }
    if (view === 'intake') {
      setView('processing');
    }

    void Promise.all(
      prepared.map(({ receipt, base64Data }) =>
        processSingleReceipt(receipt.id, receipt.fileName, receipt.mimeType, base64Data)
      )
    );
  };

  const handleRetryReceipt = (receiptId: string) => {
    const target = receipts.find((r) => r.id === receiptId);
    if (!target || !target.base64Data) return;
    void processSingleReceipt(target.id, target.fileName, target.mimeType, target.base64Data);
  };

  const handleRefetchFx = async (
    receiptId: string,
    overrideCurrency?: string,
    overrideDate?: string
  ) => {
    const target = receipts.find((r) => r.id === receiptId);
    if (!target) return;
    const cur = overrideCurrency ?? target.currency;
    const dt = overrideDate ?? target.date;
    if (!cur || !dt || !/^[A-Z]{3}$/.test(cur) || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return;

    const fx = await lookupFxRate(cur, targetCurrencyRef.current, dt);
    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id !== receiptId) return r;
        if (!fx.ok) {
          return {
            ...r,
            fxRate: null,
            fxRateDate: null,
            fxRequestedDate: dt,
            fxSource: null,
            convertedAmount: null,
          };
        }
        return {
          ...r,
          fxRate: fx.rate,
          fxRateDate: fx.effectiveDate,
          fxRequestedDate: fx.requestedDate,
          fxConvertedAtUtc: fx.fetchedAtUtc,
          fxSource: fx.source,
          convertedAmount: convertMoney(r.total, fx.rate, targetCurrencyRef.current),
        };
      })
    );
  };

  const handleUpdateField = (
    receiptId: string,
    field: 'merchant' | 'date' | 'total' | 'currency' | 'tax' | 'subtotal' | 'category',
    value: string | number | null,
    source: 'user' | 'pass_b' = 'user'
  ) => {
    const existing = receipts.find((r) => r.id === receiptId);
    let shouldRefetchFx = false;
    let nextCurrencyForFx: string | undefined;
    let nextDateForFx: string | undefined;

    if (existing) {
      if (
        field === 'date' &&
        typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        existing.currency
      ) {
        shouldRefetchFx = true;
        nextDateForFx = value;
        nextCurrencyForFx = existing.currency;
      } else if (
        field === 'currency' &&
        typeof value === 'string' &&
        /^[A-Z]{3}$/.test(value) &&
        existing.date
      ) {
        shouldRefetchFx = true;
        nextCurrencyForFx = value;
        nextDateForFx = existing.date;
      }
    }

    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id !== receiptId) return r;

        const prevValStr = String(r[field] ?? '');
        const nextValStr = String(value ?? '');
        if (prevValStr === nextValStr) return r;

        const originalAiMap: Record<string, string> = {
          merchant: r.aiMerchant || '',
          date: r.aiDate || '',
          total: r.aiTotal !== null ? String(r.aiTotal) : '',
          currency: r.aiCurrency || '',
          tax: r.aiTax !== null ? String(r.aiTax) : '',
          subtotal: r.subtotal !== null && r.subtotal !== undefined ? String(r.subtotal) : '',
          category: r.category,
        };

        const correction: FieldCorrection = {
          id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          field,
          originalValue: originalAiMap[field] ?? '',
          previousValue: prevValStr,
          newValue: nextValStr,
          timestampUtc: new Date().toISOString(),
          source,
        };

        const updatedFields = r.userCorrectedFields.includes(field)
          ? r.userCorrectedFields
          : [...r.userCorrectedFields, field];

        const next: Receipt = {
          ...r,
          [field]: value,
          userCorrectedFields: updatedFields,
          correctionHistory: [correction, ...r.correctionHistory].slice(0, 30),
        };

        if (field === 'merchant') next.merchantConfidence = 'user_confirmed';
        if (field === 'date') next.dateConfidence = 'user_confirmed';
        if (field === 'total') {
          next.totalConfidence = 'user_confirmed';
          next.convertedAmount = convertMoney(
            typeof value === 'number' ? value : null,
            next.fxRate,
            targetCurrencyRef.current
          );
        }
        if (field === 'currency') next.currencyConfidence = 'user_confirmed';
        if (field === 'tax') next.taxConfidence = 'user_confirmed';
        if (field === 'category') next.categoryConfidence = 'user_confirmed';

        return next;
      })
    );

    if (shouldRefetchFx) {
      void handleRefetchFx(receiptId, nextCurrencyForFx, nextDateForFx);
    }
  };

  const handleUpdateLineItems = (receiptId: string, lineItems: LineItem[]) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) => (r.id === receiptId ? { ...r, lineItems } : r))
    );
  };

  const handleAcceptReceipt = (receiptId: string) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id !== receiptId) return r;
        const nextStatus: Receipt['status'] =
          r.userCorrectedFields.length > 0 ? 'corrected' : 'auto_accepted';
        return {
          ...r,
          status: nextStatus,
          merchantConfidence: r.merchant ? 'user_confirmed' : r.merchantConfidence,
          dateConfidence: r.date ? 'user_confirmed' : r.dateConfidence,
          totalConfidence: r.total !== null ? 'user_confirmed' : r.totalConfidence,
          currencyConfidence: r.currency ? 'user_confirmed' : r.currencyConfidence,
        };
      })
    );
    setMobileInspectorOpen(false);
  };

  const handleResetToAi = (receiptId: string) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id !== receiptId) return r;
        const resetEntry: FieldCorrection = {
          id: `corr-${Date.now()}`,
          field: 'all_fields',
          originalValue: 'AI baseline',
          previousValue: `${r.merchant} · ${r.date} · ${r.total} ${r.currency}`,
          newValue: `${r.aiMerchant} · ${r.aiDate} · ${r.aiTotal} ${r.aiCurrency}`,
          timestampUtc: new Date().toISOString(),
          source: 'reset_to_ai',
        };
        return {
          ...r,
          merchant: r.aiMerchant || r.fileName,
          date: r.aiDate,
          total: r.aiTotal,
          currency: r.aiCurrency,
          tax: r.aiTax,
          convertedAmount: convertMoney(r.aiTotal, r.fxRate, targetCurrencyRef.current),
          merchantConfidence: r.aiMerchant ? 'high' : 'missing',
          dateConfidence: r.passBDate ? 'low' : r.aiDate ? 'high' : 'missing',
          totalConfidence: r.aiTotal !== null ? 'high' : 'missing',
          currencyConfidence: r.aiCurrency ? 'high' : 'missing',
          taxConfidence: r.aiTax !== null ? 'high' : 'missing',
          userCorrectedFields: [],
          correctionHistory: [resetEntry, ...r.correctionHistory],
          status: 'needs_review',
        };
      })
    );
  };

  const handleConfirmExclude = (receiptId: string, reason: string) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) =>
        r.id === receiptId
          ? {
              ...r,
              status: 'excluded',
              excludedReason: reason,
            }
          : r
      )
    );
    setExcludeModalReceiptId(null);
    setMobileInspectorOpen(false);
  };

  const handleRestoreReceipt = (receiptId: string) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) =>
        r.id === receiptId
          ? {
              ...r,
              status: 'needs_review',
              excludedReason: null,
            }
          : r
      )
    );
  };

  const handleRemoveReceipt = (receiptId: string) => {
    const remaining = receipts.filter((r) => r.id !== receiptId);
    const validated = recomputeBatchValidation(remaining, policies, targetCurrency);
    setReceipts(validated);
    if (selectedReceiptId === receiptId) {
      setSelectedReceiptId(validated[0]?.id || null);
      setMobileInspectorOpen(false);
    }
    if (validated.length === 0) {
      setView('intake');
    }
  };

  const handleApplyManualRate = (receiptId: string, rate: number) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id !== receiptId) return r;
        const correction: FieldCorrection = {
          id: `corr-${Date.now()}`,
          field: 'fxRate',
          originalValue: r.fxRate !== null ? String(r.fxRate) : 'none',
          previousValue: r.fxRate !== null ? String(r.fxRate) : 'none',
          newValue: `${rate} (Manual rate)`,
          timestampUtc: new Date().toISOString(),
          source: 'manual_rate',
        };
        return {
          ...r,
          fxRate: rate,
          fxRateDate: r.date || new Date().toISOString().slice(0, 10),
          fxSource: 'Manual rate',
          fxConvertedAtUtc: new Date().toISOString(),
          convertedAmount: convertMoney(r.total, rate, targetCurrencyRef.current),
          userCorrectedFields: r.userCorrectedFields.includes('fxRate')
            ? r.userCorrectedFields
            : [...r.userCorrectedFields, 'fxRate'],
          correctionHistory: [correction, ...r.correctionHistory],
        };
      })
    );
    setManualRateReceiptId(null);
  };

  const handleCompareDuplicate = (receiptId: string) => {
    const r = receipts.find((item) => item.id === receiptId);
    if (!r || !r.duplicateOfId) return;
    setDuplicatePairIds([r.duplicateOfId, r.id]);
  };

  const handleResolveDuplicateExclude = (keepId: string, excludeId: string) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id === excludeId) {
          return {
            ...r,
            status: 'excluded',
            excludedReason: 'Duplicate receipt',
          };
        }
        if (r.id === keepId) {
          return {
            ...r,
            duplicateDismissed: true,
            status:
              isBlockingReceipt(r) &&
              r.flags.every((f) => f.code.includes('DUPLICATE') || f.code === 'SIMILAR_RECEIPT')
                ? 'auto_accepted'
                : r.status,
          };
        }
        return r;
      })
    );
    setDuplicatePairIds(null);
  };

  const handleKeepBothDuplicates = (idA: string, idB: string) => {
    updateReceiptsValidated((prev) =>
      prev.map((r) => {
        if (r.id === idA || r.id === idB) {
          const nonDupFlags = r.flags.filter(
            (f) =>
              f.code !== 'EXACT_DUPLICATE' &&
              f.code !== 'LIKELY_DUPLICATE' &&
              f.code !== 'SIMILAR_RECEIPT'
          );
          return {
            ...r,
            duplicateDismissed: true,
            status:
              r.status === 'needs_review' && nonDupFlags.length === 0 ? 'corrected' : r.status,
          };
        }
        return r;
      })
    );
    setDuplicatePairIds(null);
  };

  const handleSavePolicies = (nextPolicies: SpendingPolicy[]) => {
    setPolicies(nextPolicies);
    policiesRef.current = nextPolicies;
    setReceipts((prev) => recomputeBatchValidation(prev, nextPolicies, targetCurrency));
  };

  const handleClearAll = () => {
    const idsToDelete = Array.from(syncedReceiptHashesRef.current.keys());
    syncedReceiptHashesRef.current = new Map();
    clearSessionState(uid);
    if (idsToDelete.length > 0) {
      void clearUserReceipts(uid, idsToDelete).catch(() => {});
    }
    setReceipts([]);
    setSelectedReceiptId(null);
    setMobileInspectorOpen(false);
    setUploadErrors([]);
    setClearAllOpen(false);
    setView('intake');
  };

  const handleFinalizeClick = () => {
    if (summary.pendingCount > 0) {
      setView('blocked_gate');
    } else if (summary.resolvedCount > 0) {
      setView('report_preview');
    }
  };

  const persistExportAudit = (format: 'CSV' | 'PDF', fileName: string) => {
    const dates = receipts
      .filter((r) => r.status === 'auto_accepted' || r.status === 'corrected')
      .map((r) => r.date)
      .filter((d): d is string => Boolean(d))
      .sort();
    const reportingPeriod =
      dates.length >= 2 ? `${dates[0]} to ${dates[dates.length - 1]}` : dates[0] || 'Session';
    const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record: ExportReportRecord = {
      ownerId: uid,
      id: reportId,
      batchName,
      format,
      fileName,
      targetCurrency,
      confirmedTotal: summary.confirmedTotal,
      includedCount: summary.resolvedCount,
      excludedCount: summary.excludedCount,
      reportingPeriod,
      status: 'finalized',
    };
    setReports((prev) => [record, ...prev]);
    void recordExportReport(uid, {
      id: reportId,
      batchName,
      format,
      fileName,
      targetCurrency,
      confirmedTotal: summary.confirmedTotal,
      includedCount: summary.resolvedCount,
      excludedCount: summary.excludedCount,
      reportingPeriod,
    }).catch(() => {});
  };

  const handleExportCsv = () => {
    const result = triggerCsvDownload(receipts, targetCurrency, batchName);
    setLastExport({
      format: 'CSV',
      fileName: result.fileName,
      sizeLabel: result.sizeLabel,
      exportedAtUtc: new Date().toISOString(),
    });
    persistExportAudit('CSV', result.fileName);
    setView('export_success');
  };

  const handleExportPdf = () => {
    const result = triggerPdfDownload(receipts, targetCurrency, batchName);
    setLastExport({
      format: 'PDF',
      fileName: result.fileName,
      sizeLabel: result.sizeLabel,
      exportedAtUtc: new Date().toISOString(),
    });
    persistExportAudit('PDF', result.fileName);
    setView('export_success');
  };

  const handleSelectReceipt = (id: string) => {
    setSelectedReceiptId(id);
    if (window.innerWidth < 1024) {
      setMobileInspectorOpen(true);
    }
  };

  const handleSignOutClean = async () => {
    clearSessionState(uid);
    setReceipts([]);
    setReports([]);
    setSelectedReceiptId(null);
    await onLogout();
    onNavigate('/login');
  };

  const dupReceiptA = duplicatePairIds
    ? receipts.find((r) => r.id === duplicatePairIds[0]) || null
    : null;
  const dupReceiptB = duplicatePairIds
    ? receipts.find((r) => r.id === duplicatePairIds[1]) || null
    : null;
  const excludeModalReceipt = excludeModalReceiptId
    ? receipts.find((r) => r.id === excludeModalReceiptId) || null
    : null;
  const manualRateReceipt = manualRateReceiptId
    ? receipts.find((r) => r.id === manualRateReceiptId) || null
    : null;

  const isSettingsView = activeRoute === '/settings';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <TopBar
        totalReceipts={receipts.length}
        maxReceipts={MAX_BATCH_FILES}
        targetCurrency={targetCurrency}
        isRecalculatingFx={isRecalculatingFx}
        confirmedTotal={summary.confirmedTotal}
        pendingCount={summary.pendingCount}
        resolvedCount={summary.resolvedCount}
        view={view}
        isSettingsView={isSettingsView}
        userDisplayName={profile?.displayName || user.displayName || undefined}
        userEmail={user.email || undefined}
        userPhotoURL={user.photoURL}
        onCurrencyChange={handleCurrencyChange}
        onOpenAsk={() => setAskOpen(true)}
        onOpenClearAll={() => setClearAllOpen(true)}
        onFinalizeClick={handleFinalizeClick}
        onGoHome={() => {
          if (isSettingsView) {
            onNavigate('/dashboard');
          } else {
            setView(receipts.length > 0 ? 'workspace' : 'intake');
          }
        }}
        onOpenSettings={() => onNavigate('/settings')}
        onLogout={handleSignOutClean}
      />

      {isSettingsView ? (
        <AccountSettingsView
          reports={reports}
          receiptCount={receipts.length}
          onBackToWorkspace={() => onNavigate('/dashboard')}
          onLogout={handleSignOutClean}
        />
      ) : !hydrated ? (
        <main className="flex-1 flex flex-col items-center justify-center p-section gap-gutter-sm text-body-md text-light-on-surface-variant">
          <span
            className="material-symbols-outlined text-headline-md text-light-primary animate-spin"
            aria-hidden="true"
          >
            progress_activity
          </span>
          <span>Loading your private ProofSpend workspace...</span>
        </main>
      ) : (
        <>
          {view === 'intake' && (
            <EmptyIntake
              onFilesSelected={handleFilesSelected}
              onLoadSampleBatch={handleLoadSampleBatch}
              uploadErrors={uploadErrors}
              onDismissUploadError={(id) =>
                setUploadErrors((prev) => prev.filter((e) => e.id !== id))
              }
            />
          )}

          {view === 'processing' && (
            <ProcessingView
              receipts={receipts}
              targetCurrency={targetCurrency}
              onRetryReceipt={handleRetryReceipt}
              onRemoveReceipt={handleRemoveReceipt}
              onOpenWorkspace={() => setView('workspace')}
            />
          )}

          {view === 'workspace' && (
            <main className="flex-1 max-w-[1440px] w-full mx-auto px-gutter-lg lg:px-page-margin py-gutter-xl pb-24 lg:pb-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
              <div className={selectedReceipt ? 'lg:col-span-7' : 'lg:col-span-12'}>
                <ReceiptLedger
                  receipts={receipts}
                  selectedReceiptId={selectedReceiptId}
                  filterTab={filterTab}
                  targetCurrency={targetCurrency}
                  maxReceipts={MAX_BATCH_FILES}
                  policies={policies}
                  uploadErrors={uploadErrors}
                  onDismissUploadError={(id) =>
                    setUploadErrors((prev) => prev.filter((e) => e.id !== id))
                  }
                  onSelectReceipt={handleSelectReceipt}
                  onFilterChange={setFilterTab}
                  onFilesSelected={handleFilesSelected}
                  onOpenPolicies={() => setPoliciesOpen(true)}
                  onCompareDuplicate={handleCompareDuplicate}
                />
              </div>

              {selectedReceipt && (
                <div className="hidden lg:block lg:col-span-5">
                  <ReceiptInspector
                    receipt={selectedReceipt}
                    targetCurrency={targetCurrency}
                    onClose={() => setSelectedReceiptId(null)}
                    onUpdateField={handleUpdateField}
                    onUpdateLineItems={handleUpdateLineItems}
                    onAcceptReceipt={handleAcceptReceipt}
                    onResetToAi={handleResetToAi}
                    onOpenExcludeModal={(id) => setExcludeModalReceiptId(id)}
                    onRestoreReceipt={handleRestoreReceipt}
                    onOpenManualRateModal={(id) => setManualRateReceiptId(id)}
                    onRefetchFx={(id) => void handleRefetchFx(id)}
                    onCompareDuplicate={handleCompareDuplicate}
                    onRetryExtraction={handleRetryReceipt}
                    onRemoveReceipt={handleRemoveReceipt}
                  />
                </div>
              )}

              <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-light-surface-container-lowest border-t border-light-outline-variant px-gutter-lg py-gutter-sm flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Confirmed total
                  </span>
                  <span className="font-mono text-title-md text-light-on-surface">
                    {formatMoney(summary.confirmedTotal, targetCurrency)}
                  </span>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setAskOpen(true)}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface"
                  >
                    Ask
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalizeClick}
                    className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary text-label-md font-medium"
                  >
                    {summary.pendingCount > 0 ? `Finalize (${summary.pendingCount})` : 'Finalize'}
                  </button>
                </div>
              </div>

              {selectedReceipt && mobileInspectorOpen && (
                <ReceiptInspector
                  receipt={selectedReceipt}
                  targetCurrency={targetCurrency}
                  isMobileSheet
                  onClose={() => setMobileInspectorOpen(false)}
                  onUpdateField={handleUpdateField}
                  onUpdateLineItems={handleUpdateLineItems}
                  onAcceptReceipt={handleAcceptReceipt}
                  onResetToAi={handleResetToAi}
                  onOpenExcludeModal={(id) => setExcludeModalReceiptId(id)}
                  onRestoreReceipt={handleRestoreReceipt}
                  onOpenManualRateModal={(id) => setManualRateReceiptId(id)}
                  onRefetchFx={(id) => void handleRefetchFx(id)}
                  onCompareDuplicate={handleCompareDuplicate}
                  onRetryExtraction={handleRetryReceipt}
                  onRemoveReceipt={handleRemoveReceipt}
                />
              )}
            </main>
          )}

          {view === 'blocked_gate' && (
            <BlockedGateView
              receipts={receipts}
              targetCurrency={targetCurrency}
              onInspectReceipt={(id) => {
                setSelectedReceiptId(id);
                setView('workspace');
                if (window.innerWidth < 1024) setMobileInspectorOpen(true);
              }}
              onCompareDuplicate={(id) => {
                handleCompareDuplicate(id);
              }}
              onBackToWorkspace={() => setView('workspace')}
            />
          )}

          {view === 'report_preview' && (
            <ReportPreviewView
              batchName={batchName}
              receipts={receipts}
              targetCurrency={targetCurrency}
              onBatchNameChange={setBatchName}
              onExportCsv={handleExportCsv}
              onExportPdf={handleExportPdf}
              onBackToWorkspace={() => setView('workspace')}
            />
          )}

          {view === 'export_success' && lastExport && (
            <ExportSuccessView
              lastExport={lastExport}
              batchName={batchName}
              confirmedTotal={summary.confirmedTotal}
              targetCurrency={targetCurrency}
              includedCount={summary.resolvedCount}
              excludedCount={summary.excludedCount}
              onExportCsv={handleExportCsv}
              onExportPdf={handleExportPdf}
              onBackToWorkspace={() => setView('workspace')}
              onStartNewBatch={handleClearAll}
            />
          )}

          <AskDrawer
            isOpen={askOpen}
            receipts={receipts}
            targetCurrency={targetCurrency}
            onClose={() => setAskOpen(false)}
            onSelectReceiptFromCitation={(id) => {
              setAskOpen(false);
              setSelectedReceiptId(id);
              setView('workspace');
              if (window.innerWidth < 1024) setMobileInspectorOpen(true);
            }}
          />

          <DuplicateModal
            receiptA={dupReceiptA}
            receiptB={dupReceiptB}
            targetCurrency={targetCurrency}
            onClose={() => setDuplicatePairIds(null)}
            onKeepAExcludeB={handleResolveDuplicateExclude}
            onKeepBExcludeA={handleResolveDuplicateExclude}
            onKeepBoth={handleKeepBothDuplicates}
          />

          <ExcludeReceiptDialog
            receipt={excludeModalReceipt}
            onClose={() => setExcludeModalReceiptId(null)}
            onConfirmExclude={handleConfirmExclude}
          />

          <ManualRateDialog
            receipt={manualRateReceipt}
            targetCurrency={targetCurrency}
            onClose={() => setManualRateReceiptId(null)}
            onApplyManualRate={handleApplyManualRate}
          />

          <ClearAllDialog
            isOpen={clearAllOpen}
            receiptCount={receipts.length}
            onClose={() => setClearAllOpen(false)}
            onConfirmClear={handleClearAll}
          />

          <SpendingPoliciesDialog
            isOpen={policiesOpen}
            policies={policies}
            targetCurrency={targetCurrency}
            onClose={() => setPoliciesOpen(false)}
            onSavePolicies={handleSavePolicies}
          />
        </>
      )}
    </div>
  );
};
