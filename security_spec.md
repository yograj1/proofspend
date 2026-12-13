# ProofSpend Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{uid}`, `/users/{uid}/settings/{settingId}`, `/users/{uid}/receipts/{receiptId}`, and `/users/{uid}/reports/{reportId}` belongs strictly to `uid == request.auth.uid`. Cross-user reads, queries, creates, updates, and deletes are unconditionally denied.
2. **Email Verification Enforcement**: Every Firestore read and write requires `request.auth != null && request.auth.token.email_verified == true`. Unverified email/password accounts cannot read or mutate any private financial data at the database layer.
3. **Master Gate**: Subcollection access under `/users/{uid}/...` requires the parent `/users/{uid}` profile document to exist (`exists(/databases/$(database)/documents/users/$(uid))`).
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `id`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Terminal Report Immutability**: Finalized export audit records in `/users/{uid}/reports/{reportId}` have `status == 'finalized'` and cannot be updated once written.
6. **Zero Shadow Fields & Bounded Volumes**: Every create enforces `keys().hasAll(...)` and `keys().hasOnly(...)`; every update enforces `affectedKeys().hasOnly(...)`; every string and array enforces `.size()` limits to prevent storage exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read**: `GET /users/userA` with `auth = null`.
2. **Unverified Email Write**: `CREATE /users/userA/receipts/r1` with `auth = { uid: 'userA', token: { email_verified: false } }`.
3. **Cross-User Receipt Read**: `GET /users/userA/receipts/r1` with `auth = { uid: 'userB', token: { email_verified: true } }`.
4. **Cross-User List Scrape**: `LIST /users/userA/receipts` with `auth = { uid: 'userB', token: { email_verified: true } }`.
5. **OwnerId Spoofing on Create**: `CREATE /users/userA/receipts/r1` with `{ ownerId: 'userB', ... }` as `userA`.
6. **Shadow Field Injection (Privilege Escalation)**: `CREATE /users/userA` with `{ uid: 'userA', ..., isAdmin: true, role: 'superadmin' }`.
7. **Update Shadow Field Injection**: `UPDATE /users/userA` adding `{ isAdmin: true }`.
8. **Client-Forged Timestamp**: `CREATE /users/userA/receipts/r1` with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`.
9. **Immutable Owner Transfer on Update**: `UPDATE /users/userA/receipts/r1` changing `ownerId` or `createdAt`.
10. **Path ID Poisoning**: `CREATE /users/userA/receipts/invalid$$id..with/junk` or >128 chars.
11. **Oversized String Value Poisoning**: `UPDATE /users/userA/receipts/r1` with `merchant` string > 200 chars or `flags.size() > 20`.
12. **Terminal Finalized Report Tampering**: `UPDATE /users/userA/reports/rep1` modifying `confirmedTotal` after `status == 'finalized'`.
