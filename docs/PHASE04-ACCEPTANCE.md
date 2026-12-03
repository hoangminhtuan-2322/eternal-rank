# Phase 04 — Combat & Weapon — v0.3.0 technical acceptance

**PASS — development acceptance, not production release.**

## Verified evidence (2026-12-03)
- CI #12 (ca13d4e, run 47040460854): 45/45 initial training checks passed.
- CI #13 (97ce5fe, run 47041732265): 32 unit + 11 database + 10/11 browser tests passed. Keyboard skill/Mana assertion failed. Fixed one pending explicit user intent during polling; retained Mana UI check and added actual skill response assertion.
- CI #14 (560bd0b, run 47046209882): 39/39 unit tests passed; TypeScript TS2339 in strict spatial command parser blocked build. Fixed type narrowing without relaxing validation.
- CI #15 (709305917043c45f070a02d88639f29ef9d561c2, run 47046342767, job 144046933824): SUCCESS. 39 unit + 12 PostgreSQL integration (parent and subtests) + 12 Chromium/API tests passed, zero failures. Browser suite 1.3 minutes, active combat 30.3s, spatial map 7.6s. Locked npm ci, dependency audit (0 vulnerabilities reported), TypeScript and both builds passed.
- Exact tested commit promoted to main by non-force fast-forward from 9fa6e8e. Comparison before update: 4 commits ahead, 0 behind. Main ref verified after update.
- Evidence: https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47046342767

## Accepted scope
- Existing account, invitation, localization, exploration and graphics regression tests.
- Eight loaned weapon families, three starter classes, three enemies, damage types, attack timing, mana, cooldowns, guard and outcomes.
- Authenticated timed training and separate Phaser spatial arena: movement, AI, projectile swept collision, pillar obstruction, direction, attack recovery, dodge/guard, bounded simulation; code-authored weapon visuals and damage feedback.
- Server-authoritative movement target validation, session ownership, strict action shape, sequence/replay checks, rate limits, no client-selected damage or rewards. Browser verifies all eight legacy active-arena weapon effects, keyboard skill consumes Mana, and Phaser movement/projectile damage/skill/mobile layout. Spatial unit tests cover all weapon families. No claim of exhaustive visual testing for each Phaser weapon.
- Disposable PostgreSQL CI service only. No live Neon schema or data changes, no Render changes, no paid dependencies or external assets, no deployment.

## Remaining production gates / limitations
- Training sessions are memory-only, 120-second battles, no durable battle result, no EXP/Gold or equipment ownership. Separate solo arena, no open-world combat or real-time multiplayer. Controls are click/tap target or keyboard step movement, aim uses last server snapshot. Renderer Canvas capped at 30 FPS; no measured physical device FPS. Original procedural art, not final skeletal animation or professional illustration.
- Polling and authentication DB overhead, 50-concurrent-player load, production security, backup/restore and actual device UX still need testing. No claim of complete cheat prevention. npm audit is point-in-time.
- Main branch protection not enforced; promotion workflow is procedural. No visibility into GitHub account billing/remaining CI allowance; standard Linux runner only. No paid resource activated by this work.
- Phase 05 progression and reward ledger not started. Before adding rewards, require server-owned durable results, transactional/idempotent reward application and isolated migration testing; no deployment without owner approval.

This documentation-only acceptance update does not change tested executable code or tests.
