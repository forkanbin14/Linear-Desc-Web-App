# Firestore Security Specification

## 1. Data Invariants
1. `/users/{userId}` documents store PII (`email`) and profile metadata belonging exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Unauthenticated requests and unverified email accounts (`email_verified != true`) cannot read, list, create, update, or delete any document anywhere in the database.
3. Collection-wide `list` queries on `/users` are strictly denied to prevent PII enumeration.
4. Immutable identity fields (`uid`, `email`, `emailVerified`, `createdAt`) cannot be forged on `create` or altered on `update`.
5. `createdAt` and `updatedAt` must match `request.time` (`serverTimestamp()`), preventing backdating or future-dating.
6. Every string field enforces `.size()` bounds synchronized verbatim with `firebase-blueprint.json` to prevent resource exhaustion and Denial of Wallet payloads.
7. All unknown or shadow keys (e.g., `role`, `isAdmin`, `isVerified`) are rejected via `hasAll` / `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/userA`.
2. Authenticated non-owner `get` on `/users/userB` (PII isolation breach attempt).
3. Authenticated user `list` query on `/users` collection (PII scraping attempt).
4. Unverified email user (`email_verified: false`) `create` on `/users/userA`.
5. Path ID poisoning (`create` on `/users/invalid.id$123`) violating `^[a-zA-Z0-9_\-]+$`.
6. Identity spoofing (`create` on `/users/userA` with `uid: "userB"` or mismatched `email`).
7. Ghost/shadow field injection on `create` (`isAdmin: true` or `role: "admin"`).
8. Client-spoofed timestamp on `create` (`createdAt: new Date(0)` instead of `request.time`).
9. Missing required field on `create` (omitting `emailVerified` or `name`).
10. Resource exhaustion string > maxLength (`bio` > 600 chars or `avatarDataUrl` > 320,000 chars).
11. Immutable field mutation on `update` (`email` or `createdAt` altered during profile save).
12. Unauthorized field update with shadow key on `update` (`affectedKeys` containing `isAdmin` or `uid`).
