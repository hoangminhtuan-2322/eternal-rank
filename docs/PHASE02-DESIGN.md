# Phase 02 — Account & Database (design baseline; implemented)

Gate: observed successful Foundation CI with locked dependencies. Do not provision anything before gate passes. Verify free Neon quota and project allowance in the separate target project; do not reuse or modify existing MTUNZ resources. Use local ephemeral DB/testing where practical. No paid plan, no payment activation, no deployment without explicit approval.

## Schema and invariants
- users: UUID, normalized unique username, password hash, created_at, role (player/admin), status. No plaintext passwords.
- invites: hashed random >=128-bit secret, expiry/revocation, redeemed_at, redeemed_by. Single-use. Admin-only issuance; plaintext displayed once; never log token.
- account_capacity: singleton row and transactionally maintained count (0..50). Use row lock or equivalent serializable transaction; lock capacity row, verify invite and uniqueness, insert account, consume invite and update count atomically. Concurrent registrations must not exceed 50. Document policy for suspended/deleted users; no silent account removal.
- sessions: hashed high-entropy opaque tokens, expiry/revocation, user FK; rotate on sign-in/privilege change, revoke at logout. Cookie HttpOnly/Secure in production, SameSite appropriately, no localStorage session secret. Prefer same-origin frontend/API proxy for production; review CSRF, allowed origins, credentials and cookie behavior before any deployment.
- characters: owner FK, one initial character per account, server-generated starting state; normalized character name uniqueness rules, server timestamps; no client-supplied stats or currency.
- audit_events: administrator action, timestamp, target and reason, safe metadata; avoid credentials, password or token contents.

## Implementation and verification
- Validate inputs with bounded lengths and server-side schemas; password hashing Argon2id or appropriately parameterized scrypt; constant-time verification where applicable; login and invite endpoints rate limited and generic responses for invalid credentials. No hardcoded admin password; one-time bootstrap through a secure local process. User-facing error messages VI/EN.
- PostgreSQL migrations versioned and tested on a new isolated database; use constraints and transactions; least-privilege application role; pooled connections; environment secrets only, never commit DATABASE_URL. Confirm backup and restoration to separate target before using live player data.
- Test correct/incorrect login, expired/revoked/reused invite, duplicate username, concurrent redemption and 49/50/51 account cases, login rate limiting, session expiry/logout/revocation, admin authorization, CORS/CSRF, reload/character persistence, migrations on a clean database. Include tests proving rollback on failed registration.
- Use only bounded free resources. Do not infer actual capacity from a count of accounts; later test 10/25/50/75 concurrent users with explicit resource limits.

This is the original design baseline. Phase 02 implementation and evidence: see PHASE02-ACCEPTANCE.md. Dedicated Neon schema/runtime role have been created; live users, production configuration and deployment are deferred. Do not commit credentials.
