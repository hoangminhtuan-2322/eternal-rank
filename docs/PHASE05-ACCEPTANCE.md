# Phase 05 — Progression & Idle — v0.4.0 technical acceptance

**PASS — development acceptance, not production release (2026-12-03).**

## Evidence
- Previous main CI #16 run 47046935857: 63/63 PASS.
- CI #17 (0f908a3, run 47048127088): 45/45 unit and build/audit passed. Regression: PostgreSQL LEAST ignored NULL for missing progression row, incorrectly showing level 100. Fixed explicit CASE for absent row, added level-one assertion. New reward/idle test passed in #17; browser not reached.
- CI #18 (75a1645c5582ca89dfdae83b36cfd26eec63304d, run 47048346856): 45 unit + 13 PostgreSQL integration (parent and subtests) + 13 Chromium/API = 71/71, all stages SUCCESS, audit 0 vulnerabilities reported. Browser suite 2.0m.
- CI #19 (eb75c49e9869f2e5aab151e95e2ca8e178fdf609, run 47049235792, job 144056650948): 47 unit + 14 PostgreSQL integration (parent and subtests) + 13 Chromium/API = 74/74, zero failures or skipped tests, locked install, audit 0 vulnerabilities reported, TypeScript and builds SUCCESS. Additional tests cover successful realm/rebirth API transactions, duplicate revision, cross-owner isolation, abandonment, mastery caps and gates. No executable application code changed since #18. Browser suite 2.0m.
- Exact CI #19 commit promoted to main via non-force fast-forward from bf0cde7 (3 commits ahead, 0 behind); verified main ref before documentation update.
- Evidence: https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47049235792

## Scope and verified behavior
Level 1–100 cumulative XP thresholds and caps; four attributes, 3 points per level, derived power and combat bonuses; class, weapon, skill mastery; four realm promotions and optional rebirth with preserved assets; three sequential hunt/idle unlocks; durable server-owned rewarded battle state, terminal reward transaction, single source ledger, concurrent duplicate battle and idle claim tests; 20-hour offline fixture capped at 720 minutes (2160 XP and 1440 Gold in Origin); claim and stop, no reward on abandonment; cross-account battle and idle access rejected; same revision cannot spend twice or rebirth twice. Successful realm/ rebirth API tests use a seeded high-level fixture on disposable PostgreSQL, not a full natural grind. Actual winning reward integration uses seeded near-victory state and genuine final-hit simulation. Existing no-reward training modes preserved. Browser verifies progression panel, locked idle, hunt reload/abandon, bilingual and mobile viewport. Full successful claim/ascend/rebirth browser UI journey not independently tested. Migration 001 → 002 preserves a seeded legacy character and is repeatable; runtime role cannot delete ledger or alter old character gold. No test disabled to pass.

## Remaining production gates
No live Neon migration, no Render changes, no deployment, no paid dependencies or services added; only disposable CI PostgreSQL. GitHub Actions remaining allowance and actual billing not visible. Main branch protection not enforced, procedural promotion only. Need production backup/restore/migration rehearsal, measured 50-player concurrent load, storage retention/archival, stronger bot resistance, physical devices and complete economic balance. Fixed reward values, XP curve, 5 initial realms and 100-rebirth cap provisional; broader long-term scope remains in charter. No claim of exhaustive security or gameplay tests; npm audit point-in-time. Existing Phaser bundle size and punycode warnings remain. No shop, market or equipment ownership yet. Phase 06 not started. 

This documentation-only acceptance update does not change tested executable code or tests.
