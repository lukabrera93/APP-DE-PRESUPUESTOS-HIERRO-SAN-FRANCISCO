# Security Specification — Presupuestos

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}`, `/materials/{materialId}`, `/budgets/{budgetId}`, and `/budgets/{budgetId}/lines/{lineId}` document belongs to a single verified user (`request.auth.uid == ownerId` and `request.auth.token.email_verified == true`).
2. **Master Gate on Subcollections**: `/budgets/{budgetId}/lines/{lineId}` requires checking the parent `/budgets/{budgetId}` document via `get()` for `get`, `create`, `update`, and `delete` operations so orphaned or cross-user lines are impossible.
3. **Terminal State Locking**: Once a `/budgets/{budgetId}` document reaches `status == "confirmed"`, neither the budget document nor any of its `/lines/{lineId}` subcollection documents can be updated, added, or deleted.
4. **Immutable Identity & Creation Timestamps**: `ownerId`, `budgetId` (on lines), and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on update.
5. **Strict Schema & Bounds**: Every string has `.size()` bounds, numeric fields enforce valid types and ranges, document IDs match `^[a-zA-Z0-9_\-]+$`, and `stockShortages` is strictly bounded to `<= 50` strings.
6. **Zero Client-Delegated List Queries**: Every `allow list` rule enforces `resource.data.ownerId == request.auth.uid` directly without `get()` or `exists()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Unauthenticated user attempts `get` or `create` on `/materials/mat1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Authenticated user with `email_verified: false` attempts `create` on `/materials/mat1` -> `PERMISSION_DENIED`.
3. **Cross-User Ownership Spoof**: User A (`uid: "userA"`) attempts `create` on `/materials/mat1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: User A attempts `create` on `/materials/mat1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Oversized ID Poisoning**: User A attempts `create` at `/materials/${"a".repeat(200)}` -> `PERMISSION_DENIED`.
6. **Invalid ID Characters**: User A attempts `create` at `/materials/mat$1` -> `PERMISSION_DENIED`.
7. **Terminal State Bypass (Confirmed Budget Edit)**: User A attempts `update` on `/budgets/b1` (where `existing().status == "confirmed"`) to change `client` or revert `status` to `"draft"` -> `PERMISSION_DENIED`.
8. **Confirmed Budget Line Injection**: User A attempts `create` or `delete` on `/budgets/b1/lines/l1` when parent `/budgets/b1` has `status == "confirmed"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A attempts `create` on `/budgets/b1` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: User A attempts `update` on `/materials/mat1` changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Type Poisoning**: User A attempts `update` on `/budgets/b1` setting `stockShortages` to 60 items or `[123]` -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: User A attempts `list` on `/materials` without `where("ownerId", "==", "userA")` -> `PERMISSION_DENIED`.
