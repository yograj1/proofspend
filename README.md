# ProofSpend

**Turn scattered receipts into verified, reconciled, multicurrency expense reports.**

ProofSpend is a full-stack, AI-powered multicurrency receipt intelligence and financial reconciliation web application designed for freelancers, startups, small teams, students, club treasurers, and event organizers who need trustworthy, auditable expense reports from international receipts.

---

## 1. Project Overview

Handling expenses across countries usually breaks down in three places: manual data entry from paper/PDF receipts in different languages, inaccurate currency conversions using today's rate instead of the transaction date, and silent arithmetic or duplicate errors buried inside spreadsheets.

ProofSpend solves this by combining **two-pass schema-constrained Gemini vision extraction** with **real historical ECB exchange rates (Frankfurter API)** and a **deterministic, decimal-safe financial validation engine** where humans remain in control of every financial decision.

---

## 2. Core Design & Product Principles

1. **Accuracy over AI theatrics** — Unreadable fields remain blank (`missing`) instead of being guessed.
2. **Evidence over assumptions** — Every extracted field carries an individual confidence badge, numeric score, and verbatim source snippet.
3. **Human verification over blind automation** — Flagged receipts cannot silently enter finalized totals; the finalization gate enforces resolution.
4. **Deterministic code arithmetic** — Zero LLM math. All sums, conversions, and reconciliations use scaled integer / BigInt arithmetic (`src/lib/money.ts`).
5. **Real historical FX** — Exchange rates are fetched per transaction date from Frankfurter (`https://api.frankfurter.dev/v1/`) with zero hardcoded fallbacks.
6. **Full auditability** — Every human edit, Pass B selection, manual FX override, and exclusion is logged with timestamps and original AI values.

---

## 3. Architecture & System Flow

```
Browser SPA (React 19 + TypeScript + Tailwind v4 + localStorage)
   │
   ├── Multi-file Intake (JPG/JPEG/PNG/PDF, <=10 MB, <=20 files, SHA-256 hash)
   │
   ├── POST /api/extract-receipt ──▶ Express Server ──▶ Gemini API (gemini-4-hydrogen)
   │                                                    Two-pass parallel structured JSON
   │
   ├── GET  /api/fx              ──▶ Express Server ──▶ Frankfurter v1 API (ECB historical)
   │                                                    In-memory cache, strict ISO/date validation
   │
   ├── Deterministic Validation Engine (src/lib/validation.ts + src/lib/money.ts)
   │     ├── BigInt/scaled-int currency math & rounding
   │     ├── Subtotal + Tax + Charges - Discount reconciliation
   │     ├── Exact (SHA-256), Likely (merchant+date+total), & Similar (±1 day) duplicates
   │     └── User-defined spending policy checks
   │
   ├── POST /api/ask             ──▶ Express Server ──▶ Gemini AST Parser (zero math)
   │                                                    Executed locally by src/lib/ledger.ts
   │
   └── Export Engine (src/lib/exportReport.ts)
         ├── CSV (RFC-4180 + formula-injection neutralization)
         └── PDF (jsPDF verified report with FX provenance & category breakdowns)
```

---

## 4. Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (`Hubot Sans`, `Commissioner`, `Fragment Mono` tabular numerals)
- **Backend**: Node.js + Express (`server.ts`) hosting API proxies and Vite dev middleware
- **AI SDK**: `@google/genai` (server-side only, `gemini-4-hydrogen`, schema-constrained JSON output)
- **Historical FX**: [Frankfurter API v1](https://api.frankfurter.dev/) (European Central Bank reference rates)
- **PDF Export**: `jsPDF`
- **Persistence**: Browser `localStorage` with quota recovery (no login required; receipts stay in the local browser session)
- **Testing**: Node built-in test runner (`node:test` via `tsx --test`)

---

## 5. Key Features

- **Multi-File Receipt Ingestion**: Drag-and-drop or select up to 20 receipts (`JPG`, `JPEG`, `PNG`, `PDF`, 10 MB each) with explicit error banners, per-file independent processing stages, retry, and removal.
- **Two-Pass AI Extraction**: Parallel Pass A & Pass B extraction surfaces numeric confidence scores, verbatim source snippets, original scripts (e.g., Devanagari, accented French, Japanese), and date disagreements (`Use Pass B`).
- **Historical Multicurrency Conversion**: Fetches real historical rates by transaction date via `/api/fx`. Explicitly flags `RATE_DATE_ADJUSTED` on weekends/holidays and `NO_RATE` when unavailable, with an auditable Manual Rate override dialog.
- **Validation & Duplicate Detection**: Flags exact SHA-256 hash matches, likely duplicates, ±1 day similar receipts, subtotal/tax arithmetic mismatches, missing required fields (tax remains optional), and partial/unreadable scans.
- **User-Defined Spending Policies**: Configure toggleable rules for category limits, daily caps, and restricted keywords that raise warnings without altering financial totals.
- **Live Spending Summaries**: Collapsible category distribution bars, original currency groups, and daily spending charts updated immediately as receipts are edited.
- **Grounded "Ask About Spending" Q&A**: Natural-language questions are parsed into structured query filters and executed in code with clickable receipt citations and explicit refusals for external policy or forecast questions.
- **Finalization Gate & Verified Exports**: Blocks export until unresolved items are confirmed or excluded, then generates reconciled CSV and PDF reports with identical totals.

---

## 6. Project Directory Structure

```
/
├── server.ts                       # Express server (/api/extract-receipt, /api/fx, /api/ask)
├── index.html                      # Entry HTML with ProofSpend metadata & Google Fonts
├── src/
│   ├── App.tsx                     # End-to-end batch orchestration & state
│   ├── types.ts                    # Shared domain interfaces
│   ├── index.css                   # ProofSpend Stitch design system tokens
│   ├── data/sampleBatch.ts         # Curated 8-receipt multicurrency sample batch
│   ├── lib/
│   │   ├── money.ts                # Decimal-safe BigInt / scaled-integer monetary math
│   │   ├── validation.ts           # Arithmetic reconciliation, duplicate & policy checks
│   │   ├── ledger.ts               # Totals, FX lookup client, deterministic Q&A engine
│   │   ├── exportReport.ts         # CSV & jsPDF report generators
│   │   ├── storage.ts              # localStorage persistence & SHA-256 file hashing
│   │   └── proofspend.test.ts      # Automated unit test suite
│   └── components/
│       ├── TopBar.tsx              # Sticky command bar & live confirmed total
│       ├── EmptyIntake.tsx         # Landing upload dropzone & sample batch loader
│       ├── ProcessingView.tsx      # Per-file extraction pipeline monitor
│       ├── ReceiptLedger.tsx       # Desktop table & mobile card ledger
│       ├── ReceiptInspector.tsx    # Split-pane & mobile sheet editor + audit trail
│       ├── SpendingSummaryPanel.tsx# Live category & daily spend breakdown
│       ├── AskDrawer.tsx           # Grounded Q&A drawer & refusal state
│       ├── DuplicateModal.tsx      # Side-by-side duplicate comparison
│       ├── SupportingDialogs.tsx   # Exclude, Manual Rate, Clear All & Policies dialogs
│       ├── BlockedGateView.tsx     # Unresolved finalization checklist
│       ├── ReportPreviewView.tsx   # Verified report preview
│       └── ExportSuccessView.tsx   # Post-download confirmation screen
```

---

## 7. Environment Setup

Copy `.env.example` to `.env` and configure your Gemini API key:

```bash
GEMINI_API_KEY="your-gemini-api-key"
PORT=3000
```

- `GEMINI_API_KEY` is read strictly on the Express backend (`server.ts`) and never exposed to client bundles.
- No API key is required for the Frankfurter exchange-rate API (`https://api.frankfurter.dev/`).

---

## 8. Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

For a production build:

```bash
npm run build
NODE_ENV=production npm start
```

---

## 9. Running Automated Tests

Run the deterministic finance, validation, duplicate, policy, Q&A, and CSV reconciliation unit test suite:

```bash
npx --yes tsx --test src/lib/proofspend.test.ts
```

Run TypeScript static type checking:

```bash
npm run lint
```

---

## 10. API Reference

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Health check and Gemini configuration status |
| `/api/fx?from=EUR&to=INR&date=2026-11-12` | `GET` | Fetches historical ECB exchange rate from Frankfurter with caching and weekend/holiday `dateAdjusted` metadata |
| `/api/extract-receipt` | `POST` | Validates file MIME & size (<=10 MB) and executes parallel two-pass `gemini-4-hydrogen` structured receipt extraction |
| `/api/ask` | `POST` | Parses a natural-language spending question into a structured query AST (or explicit refusal) with zero LLM arithmetic |

---

## 11. Monetary Math & Currency Rules

- All currency totals, differences, and FX multiplications use scaled integer / `BigInt` arithmetic in `src/lib/money.ts`.
- Zero-decimal currencies (`JPY`, `KRW`, `VND`, `CLP`, `ISK`) round to whole units; standard currencies round half-away-from-zero to 2 decimals.
- Original receipt amounts and currencies are preserved permanently; changing the target report currency re-fetches real historical rates from `/api/fx` and recomputes converted totals cleanly.

---

## 12. Validation & Reconciliation Rules

- **Required fields**: Merchant, transaction date, total, and 3-letter ISO currency. Tax is optional and never blocks finalization.
- **Arithmetic reconciliation**: Checks `subtotal (or line-item sum) + tax + otherCharges - discount` against printed total, respecting currency tolerance and tax-inclusive receipts.
- **Duplicates**: Flags `EXACT_DUPLICATE` (SHA-256 hash), `LIKELY_DUPLICATE` (same merchant, date, currency, total), and `SIMILAR_RECEIPT` (±1 calendar day).

---

## 13. Security & Data-Handling Notes

- **Secret isolation**: `GEMINI_API_KEY` stays strictly server-side in `server.ts`.
- **Upload enforcement**: Allowed MIME types (`image/jpeg`, `image/png`, `application/pdf`) and 10 MB size limits are validated both on the client and server.
- **SSRF protection**: `/api/fx` validates 3-letter ISO currency codes and strict `YYYY-MM-DD` dates with regex before constructing Frankfurter URLs.
- **CSV safety**: All exported CSV cells neutralize leading `=`, `+`, `-`, `@`, tab, and carriage-return characters to prevent spreadsheet formula injection.
- **Session privacy**: Receipt data is stored locally in browser `localStorage` and can be wiped at any time via **Clear all**.

---

## 14. Known Limitations

- Frankfurter provides ECB reference currencies (~30 major currencies). Unsupported currencies or future transaction dates are flagged honestly as `NO_RATE` so the reviewer can enter an audited manual rate.
- Browser `localStorage` has a ~5 MB quota; if large raw image data exceeds storage quota, ProofSpend retains all structured financial fields and audit trails while pruning raw base64 payloads.
- PDF text rendering uses standard Latin PDF fonts (`Helvetica`); non-Latin scripts (such as Devanagari or Japanese) are fully preserved in UTF-8 CSV exports and in the web UI.

---

## 15. Demo Walkthrough

1. Click **Load sample batch (8 receipts)** (or upload your own JPG/PNG/PDF receipts).
2. Inspect **Café de Flore**: review the `TOTAL_MISMATCH` and `AMBIGUOUS_DATE` warnings, click **Use Pass B: 2026-12-11** (which automatically fetches the live historical Frankfurter rate), inspect the audit history, and click **Accept & confirm**.
3. Open **Ask spending**: run *"How much did we spend on Travel?"*, click a cited receipt, and try *"Are any receipts against company policy?"* to observe the grounded refusal state.
4. Click **Finalize report** while items remain pending to see the **Blocked Gate**, compare the **JR East Tokyo** duplicate side by side (**Keep A · Exclude B**), confirm the Hindi receipt, and enter the **Verified Report Preview**.
5. Download both **CSV** and **PDF** reports and confirm identical totals.

---

## 16. License

Apache-2.0
