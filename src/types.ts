export type ReportCurrency = 'INR' | 'USD' | 'EUR' | 'GBP';

export const REPORT_CURRENCIES: { code: ReportCurrency; label: string; symbol: string }[] = [
  { code: 'INR', label: 'INR (₹)', symbol: '₹' },
  { code: 'USD', label: 'USD ($)', symbol: '$' },
  { code: 'EUR', label: 'EUR (€)', symbol: '€' },
  { code: 'GBP', label: 'GBP (£)', symbol: '£' },
];

export const EXPENSE_CATEGORIES = [
  'Travel',
  'Meals',
  'Lodging',
  'Office & Supplies',
  'Software & Subscriptions',
  'Utilities & Communication',
  'Entertainment',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type FieldConfidence = 'high' | 'medium' | 'low' | 'user_confirmed' | 'missing' | 'ai_suggested';

export type ReceiptStatus =
  | 'queued'
  | 'reading'
  | 'checking'
  | 'converting'
  | 'needs_review'
  | 'auto_accepted'
  | 'corrected'
  | 'excluded'
  | 'failed';

export type FlagCode =
  | 'TOTAL_MISMATCH'
  | 'AMBIGUOUS_DATE'
  | 'PARTIAL_LEGIBILITY'
  | 'EXACT_DUPLICATE'
  | 'LIKELY_DUPLICATE'
  | 'SIMILAR_RECEIPT'
  | 'MISSING_FIELD'
  | 'UNREADABLE'
  | 'NO_RATE'
  | 'RATE_DATE_ADJUSTED'
  | 'POLICY_VIOLATION'
  | 'FAILED_EXTRACTION'
  | 'NOT_A_RECEIPT';

export interface ReceiptFlag {
  code: FlagCode;
  severity: 'warning' | 'blocking' | 'info';
  title: string;
  detail: string;
}

export interface LineItem {
  id: string;
  description: string;
  amount: number;
}

export interface FieldCorrection {
  id: string;
  field: string;
  originalValue: string;
  previousValue: string;
  newValue: string;
  timestampUtc: string;
  source: 'user' | 'pass_b' | 'reset_to_ai' | 'manual_rate';
}

export interface FieldEvidence {
  merchant?: string | null;
  date?: string | null;
  total?: string | null;
  currency?: string | null;
  tax?: string | null;
}

export interface SpendingPolicy {
  id: string;
  name: string;
  enabled: boolean;
  type: 'max_category_amount' | 'banned_keyword' | 'max_daily_total';
  category?: ExpenseCategory;
  maxAmountTargetCurrency?: number;
  keyword?: string;
}

export interface Receipt {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  mimeType: string;
  fileHash?: string;
  uploadedAtUtc: string;
  imageUrl?: string;
  previewLines?: string[];
  base64Data?: string;
  status: ReceiptStatus;
  pipelineStageDetail?: string;
  failureReason?: string;

  merchant: string;
  merchantConfidence: FieldConfidence;
  merchantScore?: number;
  aiMerchant: string;

  date: string | null;
  dateConfidence: FieldConfidence;
  dateScore?: number;
  aiDate: string | null;
  passBDate?: string | null;

  total: number | null;
  totalConfidence: FieldConfidence;
  totalScore?: number;
  aiTotal: number | null;

  currency: string | null;
  currencyConfidence: FieldConfidence;
  currencyScore?: number;
  aiCurrency: string | null;
  ambiguousCurrencySymbol?: string | null;

  tax: number | null;
  taxConfidence: FieldConfidence;
  taxScore?: number;
  aiTax: number | null;

  subtotal?: number | null;
  discount?: number | null;
  otherCharges?: number | null;
  lineItems?: LineItem[];
  lineItemsSum?: number | null;

  language?: string | null;
  paymentMethod?: string | null;
  receiptNumber?: string | null;
  evidence?: FieldEvidence;

  category: ExpenseCategory;
  categoryConfidence: FieldConfidence;

  flags: ReceiptFlag[];
  duplicateOfId?: string | null;
  duplicateDismissed?: boolean;
  excludedReason?: string | null;

  fxRate: number | null;
  fxRateDate: string | null;
  fxRequestedDate?: string | null;
  fxConvertedAtUtc?: string | null;
  fxSource: 'Frankfurter' | 'Manual rate' | 'No conversion' | null;
  convertedAmount: number | null;

  userCorrectedFields: string[];
  correctionHistory: FieldCorrection[];
}

export interface UploadErrorBannerItem {
  id: string;
  fileName: string;
  type: 'unsupported_format' | 'file_too_large' | 'failed_upload' | 'batch_limit';
  title: string;
  detail: string;
}

export interface AskQueryAst {
  intentType: 'query' | 'refuse';
  refusalTitle?: string | null;
  refusalMessage?: string | null;
  operation?:
    | 'sum'
    | 'count'
    | 'avg'
    | 'max'
    | 'min'
    | 'group_by_category'
    | 'top_merchant'
    | 'list'
    | null;
  category?: string | null;
  merchantQuery?: string | null;
  originalCurrencyFilter?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  missingTaxOnly?: boolean;
  duplicatesOnly?: boolean;
  pendingReviewOnly?: boolean;
  useOriginalCurrency: boolean;
  interpretedSummary: string;
}

export interface AskResult {
  question: string;
  ast: AskQueryAst;
  displayAnswer: string;
  explanation?: string;
  matchedReceipts: Receipt[];
  categoryBreakdown?: { category: string; count: number; total: number }[];
  pendingExcludedCount: number;
  unit: string;
}

export type FilterTab = 'all' | 'needs_review' | 'auto_accepted' | 'excluded';

export type WorkspaceView =
  | 'intake'
  | 'processing'
  | 'workspace'
  | 'blocked_gate'
  | 'report_preview'
  | 'export_success';
