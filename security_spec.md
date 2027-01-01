# Security Specification — Kavling-RMD Firestore Rules

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every workspace (`/users/{userId}`), kavling record (`/users/{userId}/kavlings/{kavlingId}`), and payment receipt (`/users/{userId}/payments/{paymentId}`) is strictly owned by `userId` (`ownerId == request.auth.uid`), with verified email required (`request.auth.token.email_verified == true`).
2. **Parent Existence (Master Gate)**: A kavling record cannot be created unless its parent `/users/{userId}` exists and belongs to the authenticated user. A payment receipt cannot be created unless both `/users/{userId}` and the referenced `/users/{userId}/kavlings/{kavlingId}` exist.
3. **Strict Schema & No Shadow Fields**: Every write validates exact allowed keys via `hasAll` / `hasOnly` and validates exact types, string max lengths matching `firebase-blueprint.json`, positive numeric bounds, and date regex patterns (`^[0-9]{4}-[0-9]{2}-[0-9]{2}$`).
4. **Immutability & Temporal Integrity**: `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create and update.
5. **Path Variable Hardening**: Every document ID (`userId`, `kavlingId`, `paymentId`) matches `^[a-zA-Z0-9_\-]+$` with max length 128.
6. **PII Protection**: Owner phone numbers (`phone`) and user `email` are strictly readable only by the workspace owner (`userId == request.auth.uid`) or verified admin (`bahrudinkf@gmail.com`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read**: `GET /users/u1/kavlings/k1` with `auth: null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant PII Read**: `GET /users/u1/kavlings/k1` as `u2` -> `PERMISSION_DENIED`.
3. **Unverified Email Spoof**: `CREATE /users/u1` with `email: "bahrudinkf@gmail.com"`, `email_verified: false` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: `CREATE /users/u1/kavlings/k1` as `u1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: `CREATE /users/u1/kavlings/k1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Oversized ID Poisoning**: `CREATE /users/u1/kavlings/<200-char-id>` -> `PERMISSION_DENIED`.
7. **Orphan Payment Without Kavling**: `CREATE /users/u1/payments/p1` referencing non-existent `kavlingId: "ghost"` -> `PERMISSION_DENIED`.
8. **Negative Payment Amount**: `CREATE /users/u1/payments/p1` with `amount: -500000` -> `PERMISSION_DENIED`.
9. **Malformed Date String**: `CREATE /users/u1/payments/p1` with `date: "17/12/2026"` (not `YYYY-MM-DD`) -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: `UPDATE /users/u1/payments/p1` modifying `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Client-Forged Timestamp**: `CREATE /users/u1/kavlings/k1` with `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> `PERMISSION_DENIED`.
12. **Value Poisoning on Update**: `UPDATE /users/u1/kavlings/k1` setting `status: "hacked"` or `ownerName: <1000-char string>` -> `PERMISSION_DENIED`.
