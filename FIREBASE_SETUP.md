# ProofSpend — Firebase Authentication & Firestore Setup Guide

ProofSpend uses **Firebase Authentication** (Google Sign-In and Email/Password) and **Cloud Firestore** with strict user-scoped Security Rules to protect all private receipt batches, spending policies, and finalized export logs.

---

## 1. Provisioned Firebase Project

This workspace is connected to your provisioned Firebase project via `firebase-applet-config.json`:

- **Project ID**: `advance-will-nsmzh`
- **Auth Domain**: `advance-will-nsmzh.firebaseapp.com`
- **Firestore Database ID**: `ai-studio-proofspend-2e8d4118-16dd-45dd-957e-4c7fb77dfc16`

> **Optional Environment Variable Overrides**: If you deploy ProofSpend against a different Firebase project, set the `VITE_FIREBASE_*` keys listed in `.env.example`.

---

## 2. Enable Email/Password Sign-In (Required One-Time Step)

Google Sign-In is enabled automatically during provisioning. To enable **Email/Password** registration, login, email verification, and password resets:

1. Open the [Firebase Console](https://console.firebase.google.com/project/advance-will-nsmzh/authentication/providers).
2. Navigate to **Authentication → Sign-in method**.
3. Click **Add new provider** (or select **Email/Password**).
4. Toggle **Email/Password** to **Enabled** and click **Save**.
5. (Recommended) Under **Authentication → Templates**, customize the **Email address verification** and **Password reset** sender name to **ProofSpend**.

Until Email/Password is enabled in the Firebase Console, users can sign in immediately with **Continue with Google**, and attempting email sign-in displays a helpful setup prompt instead of a raw error.

---

## 3. Authorized Domains & Google Sign-In

1. In Firebase Console, go to **Authentication → Settings → Authorized domains**.
2. Confirm that `localhost`, your AI Studio preview domain, and any custom production domain are listed.
3. ProofSpend uses `signInWithPopup` as the primary Google Sign-In flow (ideal inside preview frames and desktop browsers) and automatically offers a **"Continue with Google redirect"** fallback button if the browser blocks popups (`auth/popup-blocked`).

---

## 4. Firestore Schema & Security Rules

Security rules are defined in `firestore.rules` and deployed to your database (`ai-studio-proofspend-2e8d4118-16dd-45dd-957e-4c7fb77dfc16`).

### Collections

- `users/{uid}` — Verified user profile (`displayName`, `email`, `authProvider`, timestamps).
- `users/{uid}/settings/{settingId}` — User workspace batch name, reporting currency, and spending policies.
- `users/{uid}/receipts/{receiptId}` — Structured extracted receipts, FX provenance, flags, and audit history (raw base64 image payloads are never stored in Firestore).
- `users/{uid}/reports/{reportId}` — Immutable finalized CSV/PDF export audit records.

### Key Security Invariants

- **Default-deny catch-all**: Any path not explicitly listed is rejected.
- **Email verification enforced at the database layer**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
- **Strict UID isolation**: Users can only access documents beneath `users/$(request.auth.uid)` where `ownerId == request.auth.uid`.
- **Immutable export logs**: Finalized export reports in `users/{uid}/reports` cannot be modified or deleted by clients.

Review `firestore.rules` directly in your repository or in the Firebase Console before launching to external users.

---

## 5. Optional Demo Account Setup

ProofSpend never hardcodes passwords or bypasses authentication. If you want a one-click **"Sign in with demo account"** button on `/login` for hackathon judges or reviewers:

1. Create a verified test account in Firebase Authentication (e.g., `demo@proofspend.example`) and mark its email verified.
2. Add the credentials to your local `.env` or deployment environment:
   ```bash
   VITE_DEMO_EMAIL="demo@proofspend.example"
   VITE_DEMO_PASSWORD="YourStrongDemoPassword1"
   ```
3. Restart the app. When these variables are unset, ProofSpend shows a clean onboarding note directing reviewers to sign in with Google or register and click **Load sample batch (8 receipts)**.

---

## 6. Verification & Automated Test Commands

```bash
# Validate Firestore Security Rules with official Firebase ESLint plugin
npx eslint firestore.rules

# Run all ProofSpend unit tests (finance math, auth validation, and security rules invariants)
npx --yes tsx --test src/lib/proofspend.test.ts src/lib/authValidation.test.ts firestore.rules.test.ts

# Static TypeScript type checking
npm run lint
```
