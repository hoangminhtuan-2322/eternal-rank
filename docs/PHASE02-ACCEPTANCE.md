# Phase 02 — v0.1.0 acceptance

Status: technical foundation accepted for subsequent development; not a deployed or production-approved release.

## Evidence (2026-12-03)
- Phase 01 final CI 47029921959 succeeded before phase 02.
- Phase 02 CI #4, commit a5dc06b, run 47034869173: dependency resolution and audit succeeded; four TS18046 errors in the Fastify error handler blocked the build. Fixed unknown-error narrowing and committed the generated package-lock.json.
- Phase 02 CI #5, commit 1314103043f8c3ae849ebc858224e967e395c95a, run 47035035761, job 144008989935: completed SUCCESS. Locked npm ci, audit (0 vulnerabilities reported), both TypeScript checks and production build passed. 9 unit tests + 9 Node PostgreSQL integration tests (parent plus 8 subtests) + 5 Chromium/API tests passed, none failed. Tests run on an isolated disposable PostgreSQL 17 service, not the live Neon database.
- Integration checks: idempotent migration, one-time admin bootstrap, password hashing and verification, least privilege, login and generic invalid credentials, secure cookie flags, origin guard, invitation issuance/redeem/reuse/expiry/revoke, duplicate rollback, admin authorization, server-owned initial stats, unique character and persistence, session rotation/revocation/expiry/suspension, rate limits, unavailable DB, concurrent shared invite and final slots (49/50/51).
- Browser: actual admin invites a player, register/login, character creation, reload persistence, player cannot see admin action, switch language and logout; previous Phaser, desktop/mobile, API recovery and HTTP/CORS regression tests pass.

## Dedicated Neon project
- Organization plan confirmed Free before and after provisioning. Project eternal-rank (snowy-scene-98961509), Singapore aws-ap-southeast-1, PostgreSQL 17, branch main (br-old-moon-bierjsnp), database eternal_rank. Fixed 0.25 CU min/max, 1 GiB logical size limit. Custom suspend timeout was rejected on Free; provider default retained. No plan upgrade or payment configuration.
- Applied the exact tested migration 001_accounts.sql plus advisory lock in one transaction (23 statements). Verified 7 tables, migration version 1, capacity used=0, users=0, characters=0, invites=0.
- Created dedicated eternal_runtime login with read-only public-schema scope and membership in restricted eternal_app NOLOGIN role. Verified a real SQL connection as eternal_runtime; membership in eternal_app true, neon_superuser false, migration SELECT true, username INSERT true, user role UPDATE false, character Gold UPDATE false. No secrets stored in source or CI. Runtime owner credentials must never be used by the game server.
- No actual admin/player or invitation created on live Neon; test fixtures were only on ephemeral CI database. No app server connected to live Neon with deployed configuration. No hosting created, no deploy.

## Gate and remaining pre-production work
| Check | Result |
|---|---|
| Prior phase gate | PASS |
| Dedicated free database | PASS |
| Locked install and audit | PASS |
| Unit/TypeScript/build | PASS |
| PostgreSQL integration | PASS |
| Browser account flow/regression | PASS |
| Live migration and restricted role connection | PASS |
| Secure live admin bootstrap, production connection and HTTPS/proxy | Deferred until authorized deployment |
| Backup/restore drill, real-device and 50-concurrent-user load tests | Pending before production player data |
| Password recovery/admin reset and production proxy/rate-limit hardening | Pending before production release |
| Deployment | Not authorized; not attempted |

Acceptance is for phase 02 development, not production readiness. Known non-blocking build warning: Phaser vendor chunk remains larger than Vite default threshold. npm audit result does not guarantee absence of vulnerabilities. No GitHub billing-minute visibility; standard Linux runners used, no paid service enabled. The last executable code was validated in CI #5; subsequent documentation-only acceptance commit intentionally skips CI to conserve minutes.

## Decisions
Admin occupies one of 50 account slots; suspended accounts retain their slots. No account deletion or reuse. Three starter classes (Berserker, Ranger, Elementalist), initial level 1 and EXP/Gold 0. Usernames ASCII normalized lowercase, character names NFC; passwords 12–128 characters. Scrypt N=32768/r=8/p=3 with bounded concurrent work; server-side IP rate limits per process. Single-use invites and sessions expire after 7 days. HttpOnly/SameSite Lax, Secure in production, strict origin check for mutations, hashed session/invite secrets. Direct parameterized pg queries chosen for explicit transactional control; no ORM required at this phase. Same-origin production reverse proxy required. No gameplay reward mutation API until server-authoritative combat phase.

All live writes were scoped to the new eternal-rank project. No writes/deletes to old project IDs or old repositories, no Render changes.
