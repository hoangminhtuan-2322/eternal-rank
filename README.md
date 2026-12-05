# EXTERNAL RANK 1.0.0

Private Anime Fantasy online RPG, VI/EN, 50 total accounts, no automatic deploy. The official release candidate includes invitation-only registration, cookie sessions, administrator invitation management, persistent characters, updated game artwork and single-use password recovery codes. Solo training, spatial combat, durable progression, idle rewards, inventory, NPC shops, solo dungeons, server-owned loot, quests and sequential tower floors are implemented; asynchronous PvP, marketplace and six global ranking boards are implemented; crafting remains a future phase.

## Local development
Node 22 LTS. Run npm ci, npm run check. For a disposable local Postgres 17 database set DATABASE_OWNER_URL (owner only) and run npm run db:migrate. Create a runtime LOGIN role with membership in eternal_app, no owner/superuser powers, and set DATABASE_URL to its connection string. Production URLs must use TLS. Keep all secrets in untracked .env; see .env.example. Never share owner credentials with application server.

Bootstrap the first administrator once using npm run db:bootstrap with DATABASE_OWNER_URL, BOOTSTRAP_USERNAME and a strong password supplied via protected stdin; never put a real password in shell history, repository, chat or CI logs. Use a password manager or secure local prompt to supply stdin. Admin counts toward the 50 accounts. No live admin is initialized by CI.

Run npm run dev:server and npm run dev:client in separate terminals. Open http://localhost:5173. API /health indicates process status; /ready checks schema access. Without DB configuration account requests return unavailable. For production use the approved same-origin service with HTTPS, secure cookies and origin configuration. The 1.0.0 candidate requires schema 12. See the [release checklist](docs/OFFICIAL-RELEASE-READINESS.md) for verification and rollout.

## Tests
npm run check; npm run audit:dependencies. npm run test:db requires a fresh disposable loopback Postgres database named eternal_test (never a real database). CI uses an isolated PostgreSQL service and separate browser DB with disposable fixture credentials, not Neon. Browser tests run against production build with Chromium. See docs/PHASE02-ACCEPTANCE.md. Existing foundation evidence remains in docs/ACCEPTANCE.md.

## Acceptance evidence
[CI #5 — passed](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47035035761): 23/23 across unit, PostgreSQL integration and Chromium/API tests; audit 0 vulnerabilities; locked install and build passed. Dedicated Neon migration v1 applied and restricted runtime SQL connection verified; no live players. See docs/PHASE02-ACCEPTANCE.md for evidence, limitations and production gates.

## Exploration preview
The new Origin Sanctuary is a local, non-rewarding playable preview. Focus the game area and use WASD/arrow keys or hold direction controls on touch devices. Settings support FPS limit, Canvas economy, and reduced motion. Existing account and invite features remain in the same application. Logged-in saved character data is displayed in the HUD; position and preview HP/Mana are not server-authoritative gameplay. No new dependencies or paid assets. See docs/PHASE03-DESIGN.md and docs/PHASE03-ACCEPTANCE.md.

Phase 03 CI #10: 35/35 passing checks; see docs/PHASE03-ACCEPTANCE.md. Subsequent work uses separate branches.

## Active training arena
After signing in and creating a character, select one of eight loaned weapons and one of three practice opponents. Use 1–5 or on-screen actions. Server time, damage, AI and cooldowns are authoritative; no EXP/Gold or permanent combat stats. Sessions are memory-only. See docs/PHASE04-DESIGN.md. Phase 04 is technically accepted; no deployment.

## Spatial Phaser training
Open Map Combat after creating a character. Select a weapon and opponent, click/tap the map or use WASD/arrow steps; keys 1–3 attack, skill and guard. Server validates movement and aim and simulates projectiles, pillars, enemy pursuit and damage. Map mode uses a separate memory-only practice encounter, no EXP/Gold. It is not open-world multiplayer combat. Phase 04 is technically accepted; no deployment.

Phase 04 [CI #15](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47046342767): 63/63 checks passed. See docs/PHASE04-ACCEPTANCE.md for test evidence and remaining production gates.

## Progression and Idle
Separate rewarded map hunts persist server-owned battle state and atomically grant EXP, Gold, mastery and zone unlocks. Profile, attributes, realms, optional rebirth and capped idle claims use migration 002. Run migrations only against an isolated local/test database at this stage. Existing training modes remain reward-free. See docs/PHASE05-DESIGN.md; technically accepted; not deployed.

Phase 05 CI #19: 74/74 checks passed. See docs/PHASE05-ACCEPTANCE.md. Migration 002 has been tested only on disposable PostgreSQL; do not apply it to live Neon without the owner's separate approval.

## NPC economy
94 item templates, 10 rarities, 6 shops, inventory, weapon/armor/relic equipment, ore/crystal and guaranteed enhancement +10. All purchases use earned Gold; no paid features. Migration 003 adds inventory and append-only transaction receipts. Test migration only on isolated PostgreSQL; no live migration or deployment. See docs/PHASE06-DESIGN.md.

Phase 06 [CI #24](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47055626705): 84/84 checks passed. Ten rarities; Eternal conditional equipment-drop chance 0.001% (not active loot generation). See docs/PHASE06-ACCEPTANCE.md. Migrations 002 and 003 remain unapproved for live Neon. No deployment.

## Dungeon and loot
Rewarded hunt now offers monster loot and five sequential solo dungeons. Each dungeon has three rooms, final boss with three HP phases and telegraphed hazard shapes. Victory awards inventory items through the same atomic reward transaction. Migration 004 adds boss clear history; test only on disposable PostgreSQL. No live migration or deployment. See docs/PHASE07-DESIGN.md.

Phase 07 [CI #27](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47063438618): 98/98 checks passed. Five dungeons, three rooms, three boss phases, ten loot rarities, Eternal 0.001% conditional equipment drop chance. See docs/PHASE07-ACCEPTANCE.md. No live migration or deployment.

## Quest and tower
30 bilingual quests (10 main, 8 side, 6 daily, 6 weekly), server-confirmed lifetime and UTC period counters, retained earned backlog, atomic quest claims. Sequential 100 floors, boss every tenth, first-clear rewards and durable clear records. Migration 005 additive tables and historical counters; isolated PostgreSQL only. See docs/PHASE08-DESIGN.md. Technically accepted; not deployed.

Phase 08 [CI #31](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47071194018): 112/112 checks passed. New increasing XP curve, no gameplay level cap (technical safe-integer bound remains), optional rebirth from Lv100. Ten rarities; Eternal 0.001% conditional gear drop. See docs/PHASE08-ACCEPTANCE.md. Migrations 002–006 remain unapproved for live Neon. No deployment.

## PvP
Opt-in asynchronous turn-based duels against player snapshots controlled by AI, separate power/normalized ratings, server-selected opponents, durable round frames and participant-only replay. Migration 007 is additive. No live multiplayer, prizes, deployment or live migration. See docs/PHASE09-DESIGN.md.

Phase 09 [CI #36](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47075713232): 125/125 checks passed. Opt-in asynchronous power and balanced arenas, durable ratings and replay; not live multiplayer. See docs/PHASE09-ACCEPTANCE.md. No live migration or deployment.

## Marketplace
Equipment and whole-lot ore/crystal player sell listings, exact-template/upgrade buy orders, 24-hour equipment auctions and targeted equipment direct sale. Gold-only escrow, 5% tax, persistent item/Gold inbox, request receipts and price history. Migration 008 additive; disposable PostgreSQL only. See docs/PHASE10-DESIGN.md. No live migration or deployment.

Phase 10 [CI #40](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47113192786): 134/134 checks passed. Equipment and ore/crystal lots, durable escrow and receipts, 5% Gold tax, concurrent NPC/market safety. See docs/PHASE10-ACCEPTANCE.md. No live migration or deployment.

## Leaderboard
Six bilingual all-time and UTC weekly boards, player profiles, four completed weeks of derived Hall of Fame, authoritative current power and durable weekly peak. Migration 009 additive. See docs/PHASE11-DESIGN.md. No live migration or deployment.

Phase 11 [CI #43](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47137010155): 142/142 checks passed. Six all-time/weekly boards, character profiles and four completed weeks of derived Hall of Fame; 50-character capacity and rebirth retention verified. See docs/PHASE11-ACCEPTANCE.md. No live migration or deployment.

## Season & Event
Consecutive 30-day seasons, separate season score, final-seven-day festival, normalized turn-based shared-HP community boss, durable season archives and cosmetic-only claims/vanity. No progression reset. Migration 010 additive; isolated PostgreSQL only. See docs/PHASE12-DESIGN.md. No live migration or deployment.

Phase 12 [CI #46](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47151528965): 152/152 checks passed. Full 3600-HP community boss defeated through 36 real API raids by 18 test characters, multi-season cosmetic retention and immutable archives verified. See docs/PHASE12-ACCEPTANCE.md. No live migration or deployment.

## Admin Dashboard
Owner, moderator and aggregate-only auditor; account moderation and session revocation, invitation inventory, append-only administrative audit, read-only economic/activity/season overview and review signals. No asset or score editing endpoints. Migration 011 additive; disposable PostgreSQL only. See docs/PHASE13-DESIGN.md.

Phase 13 [CI #51](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47236562508): 158/158 checks passed. See [Phase 13 technical acceptance](docs/PHASE13-ACCEPTANCE.md) for the verified scope. No live migration or deployment.

## Graphic Overhaul
Origin Sanctuary and the spatial arenas use revised lighting, terrain, character details and dungeon accents. Hazard telegraphs remain on the ground layer. See [Phase 14 design](docs/PHASE14-DESIGN.md).

Phase 14 [CI #58](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47243654163) and [CI #59](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47243658537) each passed 158/158 checks. See [Phase 14 technical acceptance](docs/PHASE14-ACCEPTANCE.md).

## Security & Optimization
API response protections, bounded request receipt and quieter request logs are in place. The client responds to graphics preference changes and skips redundant view updates. See [Phase 15 technical acceptance](docs/PHASE15-ACCEPTANCE.md) and [design notes](docs/PHASE15-DESIGN.md).
