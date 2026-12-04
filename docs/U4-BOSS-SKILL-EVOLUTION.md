# U4 — Boss & Skill Evolution

Base: U3 commit 65c0a04c25868d7b4a1e886f71c03cf3002fd863.
Scope: client spatial-combat presentation only. All existing gameplay, server APIs, rewards, database, WebP art and authoritative danger geometry are unchanged.

- Five boss-specific motion and upper-body halo profiles (leaf, fang, shard, bolt, eye). A single 128x128 generated halo texture per active boss is reused; old halo texture is removed when boss ID changes. Colors are baked rather than depending on WebGL tint in Canvas.
- Phase transitions respond to recent authoritative phase events, bounded to 600ms; impact response and breathing are visual scale only. No camera shake or full-screen flash.
- Eight weapon-specific skill envelopes control growth, fade, angle and travel; reuse existing effect textures and layers. Low/reduced motion suppress secondary layers; economy impact effects use simpler geometry.
- Guard against zero-length dodge vector; continuous halo angle across 12-second boundary.
- Local regression: Node 22.16.0, 31 passing algorithm tests (26 inherited + 5 U4). TypeScript 5.8.3 strict check of eight standalone presentation modules. No integrated Phaser or Windows build performed.

## Unresolved release gates (inherited from U2/U3)
See [U3 acceptance record](U3-CHARACTER-EVOLUTION.md); all outstanding gates remain open.
- [ ] Full dependency-backed TypeScript and production build.
- [ ] Browser/HTTP regression, all game modes and U2 environment render checks.
- [ ] Actual visual review of all five bosses, three heroes and eight weapons, phase transitions, hit/guard/dodge/skill effects, Canvas fallback, hazard readability, economy and reduced motion.
- [ ] Profile CPU/GPU/RAM/FPS on real Windows hardware. No performance claims from pure math tests.
- [ ] Verify free quotas and expense controls before CI or artifact upload.
- [ ] Produce and smoke-test a Windows x64 portable ZIP with EXE and runtime, checksum and downloadable artifact.
- [ ] Verify live HTTPS synchronization, recovery, health checks, deployment approval and rollback.

No merge, deploy, database migration or paid resource creation performed for U4.
