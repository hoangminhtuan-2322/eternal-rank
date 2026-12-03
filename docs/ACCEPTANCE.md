# Phase 01 acceptance — v0.0.1

| Check | Status |
|---|---|
| Isolated local source tree | PASS |
| Confirmed constraints and VI/EN key parity | PASS (unit) |
| Pure game rules and planning weapon catalog | PASS (unit) |
| Health response contract | PASS (unit, not HTTP) |
| Dependency installation | BLOCKED locally: npm registry DNS EAI_AGAIN; CI to verify |
| Lockfile generation and dependency audit | Pending |
| Full TypeScript check + Vite build | Pending CI |
| Browser rendering and Phaser startup | Pending |
| Fastify local HTTP and CORS smoke test | Pending CI |
| GitHub remote + CI | Repository access confirmed; verify commit and run |
| Neon connection and live database | Deferred to phase 02 |
| Deploy | Not authorized, not attempted |

Do not mark phase 01 accepted until dependency install, build, smoke test and CI pass. Before phase 02, secure invite redemption, transactional account limit, Argon2id or equivalent secure password hashing, session cookies, migration strategy and quota check must be specified. Before production deployment, request explicit owner approval. No real account data in phase 01.
