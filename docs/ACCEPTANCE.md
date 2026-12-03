# Phase 01 acceptance — v0.0.1

## Evidence
- Foundation CI #1, commit 58f045e, run 47029162094: 9/9 unit, dependency install, both TypeScript checks, Vite production build, Fastify HTTP/CORS success. Initial curl connection retry was transient and recovered.
- Foundation CI #2, commit f77c263, run 47029541346, job 143990695819: 9/9 unit and 4/4 production Chromium/API tests passed; audit reported 0 vulnerabilities. actions checkout/setup-node upgraded to v5; Node 20 actions deprecation warning no longer observed. A third-party punycode deprecation warning remains non-blocking.
- Initial JS 412.64 kB gzip -> 72.00 kB gzip (82.55% smaller initial chunk); separate Phaser chunk 340.46 kB gzip. Overall JS size is nearly unchanged; no claim of measured speed or FPS.
- Lockfile recovered from 56 complete ordered log chunks (50,083 characters of compact JSON) from successful CI #2, parsed, validated package integrity metadata and public npm resolved origins. It is committed with formatting only; CI now uses npm ci.

| Criterion | Evidence / gate |
|---|---|
| Isolated private repository, VI/EN, confirmed constraints | PASS CI #1/#2 |
| Pure game rules, catalog, health contract | PASS 9/9 CI #2 |
| TypeScript and production build | PASS CI #2 |
| Phaser first frame, VI/EN switch, desktop and mobile layout | PASS Chromium CI #2 |
| API outage/retry, HTTP health, allowed/foreign origin, 404 | PASS Chromium/API CI #2 |
| Dependency audit | 0 vulnerabilities reported CI #2; repeat on locked CI |
| Reproducible install | package-lock.json committed; latest npm ci workflow must pass |
| Final gate | Foundation CI must finish SUCCESS on the commit containing the lockfile; all stages must pass |
| Neon/auth, game features, 50-user load test, actual device performance | Not part of foundation; not claimed |
| Deployment | Not authorized; not attempted |

Phase 01 is accepted only when the final gate has a successful observed result. Check the latest commit's Actions run rather than assuming success from this file. No real accounts, database provisioning or production deployment in phase 01.

## Follow-up (not blockers for foundation)
Phaser vendor chunk remains >500 kB uncompressed; optimize in engine/graphics phase without suppressing warning. Third-party deprecation notice is not a failed test. Chromium automated coverage is not a physical device or full cross-browser/load test. A zero-vulnerability npm audit does not guarantee security. Account billing/remaining free CI minutes must be confirmed by account owner if there is uncertainty; never enable paid usage.

Phase 02 design constraints are recorded in PHASE02-DESIGN.md. Only begin implementation after the foundation gate passes and a new free Neon project can be safely provisioned. No deploy without explicit approval.
