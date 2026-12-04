# U5 — Gameplay Evolution (player-facing tactical and quest UX)

Base: U4 commit b197fad9a496e424b345773731a00fc72fdce350.
Scope: client-only player guidance. Existing server rules, quests, progression, economy, rewards, combat authority and database are unchanged.

- Bilingual tactical readout in practice and rewarded spatial arenas. Shows nominal weapon reach, distance, possible pillar obstruction, low HP, dodge readiness, recovery and skill/mana hints. Hazard membership calls the existing shared dangerContains function. Hints are conservative, based on the last snapshot; they do not guarantee a hit or safe path, nor issue commands.
- Stale snapshots (over 2 seconds) and expired deadlines suppress active recommendations and dodge-ready advice. Existing network and action paths remain unchanged.
- Recent combat recap de-duplicates at most 24 server events, not whole-battle statistics. No stored or fabricated damage/rewards.
- Quest status filters and claimable counts operate within the selected quest group, including prior-period backlog. Existing claim button and authorization remain unchanged.
- Compact responsive static styling; no new dependencies, polling or persistent storage.

## Local acceptance
Node 22.16.0: 36 passing standalone algorithm tests (31 inherited + 5 U5), zero failed or skipped. TypeScript 5.8.3 strict, nine standalone presentation modules, passed. No full React/Phaser build, browser interaction or server integration was run.

## Mandatory release gates
All unresolved U2–U4 gates remain open. See [U4 acceptance record](U4-BOSS-SKILL-EVOLUTION.md) and [U3 acceptance record](U3-CHARACTER-EVOLUTION.md).
- [ ] Full dependency-backed typecheck and production build.
- [ ] Browser/HTTP regression suite, including practice/rewarded arena hints, circle/ring/cross warnings, reconnect, quest filters, claim/backlog, language switching, mobile layout and no unexpected API writes.
- [ ] Visual review of world, five bosses, three heroes, eight weapons, weather and accessibility.
- [ ] Profile CPU/GPU/RAM/FPS on actual Windows hardware.
- [ ] Verify free quotas and expense controls before CI or artifact upload.
- [ ] Produce and smoke-test Windows x64 portable ZIP with executable, runtime, checksum and downloadable artifact.
- [ ] Verify live HTTPS synchronization, recovery, health checks, release authorization and rollback.

Gameplay rules, new quests and economy balancing are outside this client-only increment; evaluate separately before any server changes. No CI run, merge, deploy, migration or paid resource creation authorized.
