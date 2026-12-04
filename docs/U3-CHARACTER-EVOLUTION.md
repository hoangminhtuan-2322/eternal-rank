# U3 — Character Evolution: implementation and release gates

Base: U2 commit 01df823c64fc60cb5228a62c42cab919836bf4d0.
Scope: client presentation only. Existing WebP artwork, gameplay, API and database remain unchanged.
- Three class-specific gait/bob profiles; eight weapon presentation profiles, using the previous U1 strike curve.
- Guard brace and hit reaction derive from authoritative events. No change to combat reach, damage, cooldown, rewards or hitboxes.
- A cached 96x96 class crest behind the shoulders is created only in detailed combat mode, visible on skill or guard. Existing exploration weapons counter-sway. Procedural fallback armor has additional engravings; the primary WebP armor artwork has not been replaced.
- U2 terrain, lighting, weather, parallax and performance changes are inherited.

Local algorithm acceptance: Node 22.16.0, 26 tests (22 U1–U2 + 4 U3); TypeScript 5.8.3 strict check of seven standalone presentation modules. These checks are not a full client or desktop build.

## Mandatory unresolved release gates (including U2)
- [ ] Full dependency-backed TypeScript check and production build, including Phaser integration.
- [ ] Browser/HTTP regression suite, including all existing game modes and weather/lighting/render checks.
- [ ] Visual review of all three heroes and eight weapons, guard, skill, dodge, impact and reduced-motion/economy modes. Review crest layering, visibility and fallback artwork.
- [ ] Profile CPU/GPU/RAM/FPS on actual Windows hardware at supported settings; no performance guarantee based on arithmetic tests.
- [ ] Confirm free quotas/cost controls before any CI build or artifact upload.
- [ ] Produce and smoke-test a Windows x64 portable ZIP including EXE and Electron runtime, publish checksum and retain downloadable artifact.
- [ ] Verify live HTTPS synchronization and recovery, deployment authorization, health checks and rollback readiness before release.

No merge, deployment, production migration, or paid resource creation authorized by this stage.
