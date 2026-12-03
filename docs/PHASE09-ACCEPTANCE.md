# Phase 09 — PvP & Arena — v0.8.0 technical acceptance

**PASS — development acceptance, not production release (2026-12-03).**

## Evidence
- Previous main CI #32 (run 47071976065, job 144133423184): 112/112 success.
- CI #33 (0c845d7, run 47074229698, job 144141150956): 78/79 unit; Elo draw returned negative zero. Fixed canonical zero; no test relaxed or disabled.
- CI #34 (378f913, run 47074428558, job 144141844585): 79/79 unit, TypeScript TS2339 on rejected-result status. Fixed explicit discriminated transaction result and added power victory, simultaneous distinct start, snapshot, rating window and privacy test.
- CI #35 (844520f62662225733695686cab686ce6556d5e4, run 47075086076, job 144144106184): 79 unit + 26 PostgreSQL integration (parent/subtests) + 18 Chromium/API = 123/123. Browser PvP 6.8s, suite 2.1m. Identified participant-relative result display issue; fixed win/loss and opponent-abandon/expiry labels, plus daily cap test.
- CI #36 (ba8ee1cf06f6c1160dee7f6453b4bfb88ecbfb93, run 47075713232, job 144146290255): 80 unit + 27 PostgreSQL + 18 Chromium/API = 125/125 success, no failed or skipped tests; locked install, npm audit 0 reported vulnerabilities, TypeScript and both builds passed. Browser PvP 7.4s, suite 2.2m. New cross-mode/role daily cap and capped defender exclusion tests passed.
- Exact CI #36 commit promoted by non-force fast-forward from 567bf8833f3e099aaecd61cbe59155c5798271ed (4 commits ahead, 0 behind). Verified main ref. Only test CI workflow present.
- Evidence: https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47075713232

## Accepted scope
Opt-in asynchronous tactical duels against server-owned AI representations of actual player snapshots, separate power and balanced ratings. Power uses progression/equipment/class/selected weapon; balanced equalizes combat stats. Not live multiplayer. Simultaneous attack/skill/guard, mana/cooldown, 24-round bound, 10-minute deadline, immutable snapshots, participant-only versioned replay, 20 recent history entries and bilingual UI. Elo initial 1000, K24, rating window +/-400; no Gold/EXP/item grants. Server selects nearest eligible opponent with random tie-break. Five daily matches across both modes and both roles, one unordered pair per mode/day, one active match per participant. Expired/abandoned challenger loses up to 12 without defender gaining points; no inactivity decay; opted-in offline defense can change rating. Results displayed from own perspective.
Migration 007 adds profiles and match history; transactional advisory lock, unique request and pair/day constraints, sequence validation, atomic rating and terminal receipts; expiry preserved when ordinary command rejected. Tested actual power win, normalized duel completion, third-party replay denial (including admin without participation), server restart, duplicate start/turn/terminal, distinct concurrent matching, invalid requests, cooldown, timeout, opt-out, pair/rating window and daily cap both roles/modes. Tests use only disposable PostgreSQL; browser opts in, matches, uses skill, reloads, abandons, checks separate rating and replay. No changes to XP curve, gameplay level cap policy or ten rarity weights including Eternal 0.001%.

## Remaining gates
No live Neon migration, Render changes, deployment, new paid dependencies or services activated. Standard GitHub runner used; actual billing/free allowance not visible. Main protection not enforced, procedural exact-commit gate. Real-time PvP architecture documented but transport and spatial/live duel not implemented. Caps and Elo are provisional; collusion and weak defense cannot be eliminated by current controls; future anomaly detection, admin review, seasons and global leaderboard. Replay is recorded turns, not video. No 50-player concurrent load, physical-device validation, long-term PvP balance, history retention or complete production security tests. Existing Phaser bundle size and punycode warnings remain. Backup/restore and migrations 002–007 require separate approval before live use. Phase 10 not started.

Documentation-only update; executable code and tests unchanged.
