# Phase 06 — Shop & Economy — v0.5.0 technical acceptance

**PASS — development acceptance, not production release (2026-12-03).**

## Evidence
- Previous main CI #20: 74/74, SUCCESS.
- CI #21 (e4f6a24, run 47052408916, job 144067346134): 50 unit + 15 PostgreSQL integration + 14 Chromium/API = 79/79. Initial eight-rarity candidate passed.
- CI #22 (1cf3ef9, run 47053327982, job 144070449636): 53 + 15 + 14 = 82/82, ten-rarity catalog.
- CI #23 (cb1ac96, run 47054655803, job 144074895218): 82/82, Eternal conditional rarity changed to 0.001%.
- CI #24 (a266c7a3eeb4cc98d21e11d29059b6d03b60b2d0, run 47055626705, job 144078126965): SUCCESS, 53 unit + 16 PostgreSQL integration (parent/subtests) + 15 Chromium/API = 84/84, zero failed or skipped. Locked install, npm audit (0 vulnerabilities reported), TypeScript and builds succeeded. Browser suite 2.2m; successful purchase/enhancement/sale/lost-response recovery test 15.1s.
- Exact tested commit promoted to main by non-force fast-forward from 5fa3973, four commits ahead and zero behind; main ref verified. Candidate contains only the test CI workflow, no deployment workflow.
- Evidence: https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47055626705

## Accepted scope
94 templates: 80 weapons across eight families, ten armor variants, two relics and two materials. Six NPC shops, 120 gear instances, stack cap 999, one equipped item per weapon/armor/relic slot. Gold only, no paid advantage. Deterministic enhancement to +10; 40% NPC resale with no enhancement refund. Gear bonuses apply to rewarded hunts, prior practice preserved. Owner-selected ten rarity tiers (Common through Eternal): conditional equipment roll percentages 44.5, 27, 15, 8, 3.5, 1.5, 0.4, 0.08, 0.019, 0.001. Exhaustive 100,000 bucket checks, one Eternal bucket. Not per kill; no live loot generation. NPC purchase availability is unchanged, including Eternal.

Migration v1→2→3 and repeat on disposable PostgreSQL, legacy EXP/Gold preserved. Shared progression row lock, atomic Gold/materials/gear/ledger, unique request ID and revision check, cross-owner isolation, invalid input, origin checks, concurrent same/distinct requests, slot replacement, bag/stack/wallet caps, +10 cap, rollback on insufficient crystals, durable replay after restart, ledger deletion denied. Browser performs real transactions on a test-only seeded 1000 Gold account, discards successful purchase response, reloads and retries exact ID. Final assertions: 703 Gold, four ore, one crystal, zero gear, eight receipts. No public Gold grant added. Session storage contains one pending command per character/API origin; no credentials. Losing storage may lose the pending intent, but replay of known ID remains idempotent on server.

## Remaining gates
No Neon migration, no Render modification, no deployment, no paid dependencies or services added. GitHub billing and remaining free runner allowance not visible; standard runner only. Main branch protection not enforced. No live loot, crafting, marketplace/player trades, deterministic acquisition protection or boss loot tables yet. Eternal still sold at NPC; acquisition restrictions not requested or implemented. Prices, economic inflation and long-term balance are provisional. Real devices, 50-player concurrency, retention, backup/restore, production security and migration rehearsal still pending. Existing Phaser bundle warning (1488.02 kB minified / 342.08 kB gzip) and punycode deprecation remain. Expected PostgreSQL permission and constraint violations in negative tests are not failing checks. Phase 07 not started.

This documentation-only update does not change the tested executable code or tests.
