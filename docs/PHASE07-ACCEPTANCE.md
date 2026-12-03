# Phase 07 — Boss & Dungeon — v0.6.0 technical acceptance

**PASS — development acceptance, not production release (2026-12-03).**

## Evidence
- Prior main CI #25 run 47058138745: 84/84 success.
- CI #26 (17ed7f6dea6c92b04817117fc854276005ec3a94, run 47062047876, job 144099683746): 60 unit + 18 PostgreSQL integration (parent and subtests) + 16 Chromium/API = 94/94 success. Locked install, audit 0 reported vulnerabilities, TypeScript/build passed. Dungeon browser test 6.6s.
- CI #27 (443d621922a0eb82a26b442c7fa68a145de958e5, run 47063438618, job 144104334967): 64 unit + 18 PostgreSQL + 16 Chromium/API = 98/98 success, zero failures or skipped tests, npm audit 0 reported vulnerabilities, both builds passed. Browser suite 1.8m; Dungeon browser test 7.0s. Fixed stale terminal hazard; added four tests for all five bosses' three-room combat via simulated normal movement and attacks, phase-specific telegraphs/dodge, projectile isolation on room transition, and gear eligibility/rarity boundaries.
- Exact CI #27 commit promoted to main via non-force fast-forward from 5d3327e (2 commits ahead, zero behind). Verified main ref after update. Only test CI workflow in repository.
- Evidence: https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47063438618

## Scope verified
Five solo dungeons with level and sequential clear gates; three rooms, three boss HP phases, circle/ring/cross server telegraphs, attack and movement, dodge, terminal timer and abandonment, no carryover shots across rooms. All five complete through simulated normal combat using strong synthetic bonuses; not naturally leveled characters or a balance validation. Terminal hazards cleared. Boss art procedural and shared arena; no parties or open-world dungeon maze.
Server crypto.randomInt loot and atomic durable receipt under the same progression lock. Rewarded UI requests loot-enabled hunts; old two-field hunt API remains reward-compatible without loot. Slime/wolf/sentinel equipment eligibility 20/30/40%, boss victory 100%. Ten rarity weights remain exactly [44500,27000,15000,8000,3500,1500,400,80,19,1] per 100000 eligible drops, Eternal 0.001%, no boss multiplier. No reroll on replay, no rewards at intermediate rooms or abandonment, stack/bag caps and explicit overflow losses. Integration verifies ownership, gates, concurrent final hits, one boss-clear/ledger record, overflow, normal hunt receipt and restart; browser fixture shortens run to near victory, then real final attack, warning, loot, reload, inventory and bilingual checks. Migration 001→004 and repeat on disposable PG17 only. Runtime cannot delete boss clear history. Existing NPC catalog including Eternal purchase availability unchanged.

## Remaining production gates
No live Neon migration, Render change, deployment, paid dependencies or paid services activated. GitHub billing and free allowance not visible. Main branch protection not enforced. No actual 50-player concurrent load, real mobile tests, full natural progression/clear journey, long-run economic balance or exhaustive security validation. Current prices, rewards, boss stats and loot eligibility are provisional. No mailbox/overflow recovery, crafting, multiplayer parties or final boss illustration. Phaser bundle size and punycode warnings remain. Migration 002–004 require separate owner approval and backup/restore rehearsal before live use. Phase 08 not started.

Documentation-only update; executable code and tests unchanged.
