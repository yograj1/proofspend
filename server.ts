import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const CATEGORIES = [
  'Travel',
  'Meals',
  'Lodging',
  'Office & Supplies',
  'Software & Subscriptions',
  'Utilities & Communication',
  'Entertainment',
  'Other',
] as const;

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// In-memory FX cache: `${date}|${from}|${to}` -> FxResult
interface FxResult {
  rate: number;
  requestedDate: string;
  effectiveDate: string;
  dateAdjusted: boolean;
  source: 'Frankfurter' | 'No conversion';
  fetchedAtUtc: string;
}

const fxCache = new Map<string, FxResult>();

async function fetchFrankfurterRate(from: string, to: string, date: string): Promise<FxResult> {
  const upperFrom = from.toUpperCase().trim();
  const upperTo = to.toUpperCase().trim();
  const nowUtc = new Date().toISOString();

  if (!/^[A-Z]{3}$/.test(upperFrom) || !/^[A-Z]{3}$/.test(upperTo)) {
    throw new Error('INVALID_CURRENCY: Currency codes must be 3-letter ISO 4217 codes.');
  }

  if (date !== 'latest' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('INVALID_DATE: Date must be YYYY-MM-DD or latest.');
  }

  if (upperFrom === upperTo) {
    return {
      rate: 1,
      requestedDate: date,
      effectiveDate: date === 'latest' ? nowUtc.slice(0, 10) : date,
      dateAdjusted: false,
      source: 'No conversion',
      fetchedAtUtc: nowUtc,
    };
  }

  const cacheKey = `${date}|${upperFrom}|${upperTo}`;
  const cached = fxCache.get(cacheKey);
  if (cached) return cached;

  // Reject future dates explicitly rather than silently substituting today's rate
  const todayUtc = nowUtc.slice(0, 10);
  if (date !== 'latest' && date > todayUtc) {
    throw new Error(
      `NO_RATE: Transaction date ${date} is in the future; historical Frankfurter rate is unavailable.`
    );
  }

  // Primary: Frankfurter v1 API (https://api.frankfurter.dev/v1/...)
  const url = `https://api.frankfurter.dev/v1/${encodeURIComponent(date)}?base=${encodeURIComponent(upperFrom)}&symbols=${encodeURIComponent(upperTo)}`;

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network timeout';
    throw new Error(`NO_RATE: Could not reach Frankfurter exchange-rate API (${msg}).`);
  }

  if (!res.ok) {
    throw new Error(
      `NO_RATE: Frankfurter did not return a ${upperFrom} → ${upperTo} rate for ${date} (HTTP ${res.status}).`
    );
  }

  const data = (await res.json()) as {
    amount?: number;
    base?: string;
    date?: string;
    rates?: Record<string, number>;
  };

  const rateVal = data?.rates?.[upperTo];
  if (typeof rateVal !== 'number' || !Number.isFinite(rateVal) || rateVal <= 0) {
    throw new Error(
      `NO_RATE: Frankfurter does not support ${upperFrom} → ${upperTo} conversion for ${date}.`
    );
  }

  const effectiveDate = data.date || date;
  const dateAdjusted = date !== 'latest' && effectiveDate !== date;

  const result: FxResult = {
    rate: rateVal,
    requestedDate: date,
    effectiveDate,
    dateAdjusted,
    source: 'Frankfurter',
    fetchedAtUtc: nowUtc,
  };

  fxCache.set(cacheKey, result);
  return result;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Historical FX lookup via Frankfurter (https://api.frankfurter.dev/)
  app.get('/api/fx', async (req, res) => {
    try {
      const from = String(req.query.from || '').trim().toUpperCase();
      const to = String(req.query.to || '').trim().toUpperCase();
      const date = String(req.query.date || '').trim();

      if (!from || !to || !date) {
        res.status(400).json({
          error: 'MISSING_PARAMS',
          message: 'from, to, and date query parameters are required.',
        });
        return;
      }

      const rateData = await fetchFrankfurterRate(from, to, date);
      res.json(rateData);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch exchange rate.';
      const status = message.startsWith('INVALID_') ? 400 : 404;
      res.status(status).json({ error: 'NO_RATE', message });
    }
  });

  // Two-pass schema-constrained receipt extraction via Gemini
  app.post('/api/extract-receipt', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
      };

      if (!fileName || !mimeType || !base64Data) {
        res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'fileName, mimeType, and base64Data are required.',
        });
        return;
      }

      const normalizedMime = mimeType.toLowerCase().trim();
      if (!ALLOWED_MIMES.has(normalizedMime)) {
        res.status(400).json({
          error: 'UNSUPPORTED_FORMAT',
          message: 'Only JPG, JPEG, PNG, and PDF files are accepted.',
        });
        return;
      }

      // Enforce 10 MB decoded size limit server-side
      const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
      if (estimatedBytes > MAX_UPLOAD_BYTES) {
        res.status(413).json({
          error: 'FILE_TOO_LARGE',
          message: 'File exceeds the 10 MB maximum upload limit.',
        });
        return;
      }

      const ai = getAiClient();
      const mediaPart = {
        inlineData: {
          mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
          data: base64Data,
        },
      };

      const passASchema = {
        type: Type.OBJECT,
        properties: {
          isReceipt: {
            type: Type.BOOLEAN,
            description:
              'False if the document is not a financial receipt or invoice (e.g., whiteboard notes, selfie, landscape).',
          },
          notReceiptReason: { type: Type.STRING, nullable: true },
          legibility: { type: Type.STRING, enum: ['clear', 'partial', 'unreadable'] },
          legibilityNote: { type: Type.STRING, nullable: true },
          language: {
            type: Type.STRING,
            nullable: true,
            description: 'Detected document language, e.g., English, French, Hindi, Japanese.',
          },
          paymentMethod: { type: Type.STRING, nullable: true },
          receiptNumber: { type: Type.STRING, nullable: true },

          merchant: {
            type: Type.STRING,
            nullable: true,
            description: 'Preserve exact original script without translating unless unreadable.',
          },
          merchantConfidence: { type: Type.STRING, enum: ['high', 'medium', 'low', 'missing'] },
          merchantScore: { type: Type.NUMBER, description: '0.0 to 1.0 calibrated confidence score.' },
          merchantEvidence: { type: Type.STRING, nullable: true, description: 'Verbatim text snippet from receipt.' },

          date: {
            type: Type.STRING,
            nullable: true,
            description: 'ISO 8601 date YYYY-MM-DD if readable; null if missing or unreadable.',
          },
          dateConfidence: { type: Type.STRING, enum: ['high', 'medium', 'low', 'missing'] },
          dateScore: { type: Type.NUMBER },
          dateEvidence: { type: Type.STRING, nullable: true },
          ambiguousDateNote: {
            type: Type.STRING,
            nullable: true,
            description: 'Explain if numeric date like 11/12/2026 is ambiguous between MM/DD and DD/MM.',
          },

          total: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Printed final total amount as a number, or null if unreadable.',
          },
          totalConfidence: { type: Type.STRING, enum: ['high', 'medium', 'low', 'missing'] },
          totalScore: { type: Type.NUMBER },
          totalEvidence: { type: Type.STRING, nullable: true },

          currency: {
            type: Type.STRING,
            nullable: true,
            description:
              '3-letter ISO 4217 code (EUR, USD, INR, JPY, GBP, etc.) ONLY if unambiguous. Null if bare "$" symbol without country/ISO code.',
          },
          currencyConfidence: { type: Type.STRING, enum: ['high', 'medium', 'low', 'missing'] },
          currencyScore: { type: Type.NUMBER },
          currencyEvidence: { type: Type.STRING, nullable: true },
          ambiguousCurrencySymbol: {
            type: Type.STRING,
            nullable: true,
            description: 'Set to "$" if bare ambiguous dollar symbol appears without ISO code.',
          },

          tax: { type: Type.NUMBER, nullable: true },
          taxConfidence: { type: Type.STRING, enum: ['high', 'medium', 'low', 'missing'] },
          taxScore: { type: Type.NUMBER },
          taxEvidence: { type: Type.STRING, nullable: true },

          subtotal: { type: Type.NUMBER, nullable: true },
          discount: { type: Type.NUMBER, nullable: true },
          otherCharges: { type: Type.NUMBER, nullable: true },

          lineItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                amount: { type: Type.NUMBER },
              },
              required: ['description', 'amount'],
            },
          },

          category: { type: Type.STRING, enum: [...CATEGORIES] },
        },
        required: [
          'isReceipt',
          'legibility',
          'merchantConfidence',
          'merchantScore',
          'dateConfidence',
          'dateScore',
          'totalConfidence',
          'totalScore',
          'currencyConfidence',
          'currencyScore',
          'taxConfidence',
          'taxScore',
          'lineItems',
          'category',
        ],
      };

      const passBSchema = {
        type: Type.OBJECT,
        properties: {
          merchant: { type: Type.STRING, nullable: true },
          date: {
            type: Type.STRING,
            nullable: true,
            description: 'Independent ISO date YYYY-MM-DD reading. Null if unreadable.',
          },
          total: { type: Type.NUMBER, nullable: true },
          currency: { type: Type.STRING, nullable: true },
          tax: { type: Type.NUMBER, nullable: true },
          legibility: { type: Type.STRING, enum: ['clear', 'partial', 'unreadable'] },
        },
        required: ['legibility'],
      };

      const [passARes, passBRes] = await Promise.all([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              mediaPart,
              {
                text: `You are Pass A of a strict financial receipt auditor inspecting "${fileName}".
Rules:
1. NEVER fabricate or guess missing, blurry, cropped, or unreadable fields. Return null and confidence "missing" (score 0) when unreadable.
2. Preserve merchant names in their exact original script (Devanagari, Japanese, accented French, etc.).
3. For each extracted field, include the verbatim source text snippet in its *Evidence field.
4. If a receipt shows a bare "$" symbol without country/ISO code (USD/CAD/AUD/SGD), return currency: null, currencyConfidence: "missing", and ambiguousCurrencySymbol: "$".
5. If a numeric date like 11/12/2026 is ambiguous between MM/DD and DD/MM, set dateConfidence: "low" and explain in ambiguousDateNote.
6. Extract readable line items, subtotal, tax, discount, other charges, language, payment method, and receipt number if printed.
7. Categorize into one of: ${CATEGORIES.join(', ')}.`,
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: passASchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              mediaPart,
              {
                text: `You are Pass B, an independent double-check verifier for "${fileName}". Independently extract merchant, ISO date (YYYY-MM-DD), total, ISO 4217 currency, tax, and legibility. Never fabricate unreadable values; return null when uncertain.`,
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: passBSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      ]);

      const passA = JSON.parse((passARes.text ?? '{}').trim());
      const passB = JSON.parse((passBRes.text ?? '{}').trim());

      res.json({ passA, passB });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Extraction failed.';
      res.status(500).json({ error: 'EXTRACTION_FAILED', message });
    }
  });

  // Grounded natural-language spending query parser (zero LLM arithmetic)
  app.post('/api/ask', async (req, res) => {
    try {
      const { question, targetCurrency, currentDate } = req.body as {
        question?: string;
        targetCurrency?: string;
        currentDate?: string;
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'EMPTY_QUESTION', message: 'Please enter a question.' });
        return;
      }

      const ai = getAiClient();

      const querySchema = {
        type: Type.OBJECT,
        properties: {
          intentType: {
            type: Type.STRING,
            enum: ['query', 'refuse'],
            description:
              'Return "refuse" for external company policy compliance questions, budget forecasts/predictions, tax legal advice, or external facts not in receipts. Return "query" for totals, counts, averages, min/max, category breakdowns, top merchant, missing tax, duplicate listing, pending review listing, or filtering over uploaded receipts.',
          },
          refusalTitle: { type: Type.STRING, nullable: true },
          refusalMessage: { type: Type.STRING, nullable: true },
          operation: {
            type: Type.STRING,
            enum: ['sum', 'count', 'avg', 'max', 'min', 'group_by_category', 'top_merchant', 'list'],
            nullable: true,
          },
          category: {
            type: Type.STRING,
            enum: [...CATEGORIES],
            nullable: true,
          },
          merchantQuery: { type: Type.STRING, nullable: true },
          originalCurrencyFilter: { type: Type.STRING, nullable: true },
          dateFrom: { type: Type.STRING, nullable: true, description: 'ISO YYYY-MM-DD inclusive start date.' },
          dateTo: { type: Type.STRING, nullable: true, description: 'ISO YYYY-MM-DD inclusive end date.' },
          missingTaxOnly: { type: Type.BOOLEAN },
          duplicatesOnly: { type: Type.BOOLEAN },
          pendingReviewOnly: { type: Type.BOOLEAN },
          useOriginalCurrency: { type: Type.BOOLEAN },
          interpretedSummary: {
            type: Type.STRING,
            description: 'Concise deterministic filter summary, e.g. "Operation: sum · Category: Travel · Currency: INR · Resolved receipts only".',
          },
        },
        required: [
          'intentType',
          'missingTaxOnly',
          'duplicatesOnly',
          'pendingReviewOnly',
          'useOriginalCurrency',
          'interpretedSummary',
        ],
      };

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Parse this user spending question into a structured query AST over an expense batch.
Target report currency: ${targetCurrency || 'INR'}
Reference date: ${currentDate || new Date().toISOString().slice(0, 10)}
Allowed categories: ${CATEGORIES.join(', ')} (Note: map "food", "dining", "lunch", "dinner", "restaurant" to "Meals"; map "hotel", "stay" to "Lodging"; map "flight", "taxi", "train", "uber", "transit" to "Travel").

Question: "${question.trim()}"

Strict Guardrails:
- NEVER compute numbers or totals.
- If the question asks whether receipts violate an external unconfigured company policy, asks for future budget forecasts/predictions ("Will we overspend next month?"), or asks about external facts not in receipts, set intentType: "refuse", refusalTitle: "Cannot answer policy or forecast questions", and refusalMessage: "ProofSpend does not store external company spending policies or predict future budgets. It only answers deterministic totals, counts, and filters over receipts in this batch."
- If the user asks about duplicates ("Are there duplicate expenses?"), set intentType: "query", operation: "list", duplicatesOnly: true.
- If the user asks which expenses are awaiting verification/pending review, set intentType: "query", operation: "list", pendingReviewOnly: true.
- If the user asks which receipts have missing tax information, set intentType: "query", operation: "list", missingTaxOnly: true.
- If the user asks which merchant received the most money, set intentType: "query", operation: "top_merchant".`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: querySchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to parse spending question.';
      res.status(500).json({ error: 'ASK_FAILED', message });
    }
  });

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProofSpend server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
