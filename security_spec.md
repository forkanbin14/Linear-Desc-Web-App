# Firestore Security Specification

## 1. Data Invariants
1. `/users/{userId}` documents store PII (`email`, `contact`, `age`) and profile metadata belonging to the authenticated, email-verified user whose `request.auth.uid == userId`, with read/manage access additionally granted strictly to the verified bootstrapped admin (`forkanbin14@gmail.com` with `email_verified == true`).
2. Unauthenticated requests and unverified email accounts (`email_verified != true`) cannot read, list, create, update, or delete any document anywhere in the database—even if the token email matches `forkanbin14@gmail.com`.
3. Collection-wide `list` queries on `/users` and `/admins` are strictly denied to non-admin users (`isBootstrappedAdmin()` enforced without `get()`/`exists()` DB reads).
4. Immutable identity fields (`uid`, `email`, `emailVerified`, `createdAt`) cannot be forged on `create` or altered on `update`.
5. `createdAt` and `updatedAt` must match `request.time` (`serverTimestamp()`), preventing backdating or future-dating.
6. Every string field and bounded array (`skills <= 15`, `certifications <= 10`, `coverDataUrl <= 350000`, `avatarDataUrl <= 320000`) enforces size/bounds synchronized verbatim with `firebase-blueprint.json`.
7. `age` when non-null must be an integer between `13` and `120`.
8. All unknown or shadow privilege keys (`role`, `isAdmin`, `isVerified`) are rejected on `/users/{userId}` via `hasAll`/`hasOnly` and `affectedKeys().hasOnly(...)`—users cannot self-assign admin roles or grant themselves `verifiedBadge: true`, nor alter their own `disabledFeatures`. Only `isBootstrappedAdmin()` (`forkanbin14@gmail.com` with verified email) can set or toggle `verifiedBadge` and `disabledFeatures`.
9. `/admins/{userId}` writes are strictly reserved for `isBootstrappedAdmin()` (`forkanbin14@gmail.com` with verified email).
10. `disabledFeatures` on `/users/{userId}` must be a list of at most 16 items strictly matching the canonical menu/feature key allowlist (`menu:*`, `feature:*`) and must be empty/absent when a user creates their profile.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/userA`.
2. Authenticated non-admin non-owner `get` on `/users/userB` (PII isolation breach attempt).
3. Non-admin authenticated user `list` query on `/users` collection (PII scraping attempt).
4. Email spoofing attack: user with `email: "forkanbin14@gmail.com"` and `email_verified: false` attempting `list` on `/users`.
5. Path ID poisoning (`create` on `/users/invalid.id$123`) violating `^[a-zA-Z0-9_\-]+$`.
6. Identity spoofing (`create` on `/users/userA` with `uid: "userB"` or mismatched `email`).
7. Ghost/shadow field injection or self-verification on `create` (`isAdmin: true`, `role: "admin"`, `verifiedBadge: true`, or non-empty `disabledFeatures`).
8. Client-spoofed timestamp on `create` (`createdAt: new Date(0)` instead of `request.time`).
9. Non-admin attempting self-promotion by writing `/admins/userA`.
10. Resource exhaustion payload (`bio` > 600 chars, `coverDataUrl` > 350,000 chars, `skills` > 15 items, or `disabledFeatures` > 16 items / unknown keys).
11. Immutable field mutation on `update` (`email` or `createdAt` altered during profile save).
12. Unauthorized field update or privilege escalation (`age: 5`, `affectedKeys` containing `isAdmin`, or non-admin owner attempting `verifiedBadge: true` or modifying `disabledFeatures`).
