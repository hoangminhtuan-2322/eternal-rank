# Phase 01 acceptance — v0.0.1
Evidence baseline: Foundation CI #1 (run 47029162094, commit 58f045e) completed successfully on Node 22.23.5. Logs show 9/9 unit tests, both TypeScript checks, Vite production build and actual Fastify HTTP/CORS smoke. The first curl startup retry was transient and successful. The monolithic bundle was 1,713.03 kB (412.64 kB gzip); actions v4 emitted a Node runtime deprecation warning. These prompted lazy engine loading and actions v5. Browser checks and audit have been added but their results are pending until observed.

| Check | Status |
|---|---|
| Isolated repository and confirmed constraints | PASS baseline |
| Unit tests and VI/EN parity | PASS baseline 9/9 |
| npm install, TypeScript, Vite production build | PASS baseline |
| Fastify HTTP and CORS | PASS baseline |
| Browser tests: desktop, mobile, Phaser, language switch, retry | Pending new CI |
| Dependency audit and committed lockfile + npm ci | Pending new CI and lockfile review |
| Re-check latest commit | Pending |
| Live database | Deferred to phase 02 |
| Deployment | Not authorized, not attempted |

Phase 02 cannot start until latest code has passing reproducible CI, browser smoke and dependency audit (moderate or greater issues must be addressed). Before phase 02, secure invite redemption, transactional account limit, password hashing, session cookies, migrations and free quota check must be specified. No real account data in phase 01. Manual deployment approval always required.
