# U7 — Windows portable preparation

Base: U6 d9f66a213ea7f4417e05c39b1cabf75d9c7da506. Single-parent commits only; no merge.
- Reused the three approved brand blobs from feature/brand-experience-polish: original PNG 6758c8377593df16ee51a993eac6fb98d07a6745, WebP 25eb11255a727f44d066d1daf7ef009ebeec0091 and ICO 95de3a2c71b2c520a1bcb1aca560e2f286842c38. No replacement logo.
- Branded local splash, Windows app ID, icon, single instance, F11, Ctrl+R, isolated persistent game session, separate ephemeral splash session. Origin-only game navigation, blocked popups/webviews, sandbox and no Node integration.
- Recovery for HTTP error pages, renderer exits, 90s timeout, closing during connection, overlapping retries. Explicit retry; no automatic replay of gameplay mutations.
- Packaging uses pinned Electron/rcedit SHA-256 values, verifies three brand assets, includes runtime and patches executable icon. The workflow prepares package checksum and one-day artifact retention. No executable produced here.
- Offline smoke mode uses an isolated nonpersistent partition, denies remote requests and permissions, loads the packaged splash, then reveals a uniquely titled window only after document load. It is not offline gameplay or live-login verification.
- Local Node.js 22.16.0 desktop mock tests: 11 passed, zero failed/skipped. Both tested files' Git blob hashes match the committed versions (main 87297409a780a94e7606140bb407b6128c73507b; test 27a3eae4d1607635bb6183e41cf3be0587974fe4). Prior U1-U6 algorithm tests are inherited but were not rerun in this increment.

## Build and release gates
- [ ] Confirm actual Actions remaining quota, artifact storage and no paid overage. Include the general CI workflow that may also run on a push. Neither quota nor Windows runtime is accessible locally (GitHub Releases DNS resolution failed).
- [ ] Default branch currently has no desktop workflow; workflow_dispatch cannot be relied upon there. An opt-in push route exists only on the U7 branch and requires an explicit approved-build commit marker. Do not use it until free budget is verified and authorized. All preparation commits use [skip ci].
- [ ] Run actual Windows packaging and offline launch, verify embedded EXE icon, checksum and retained artifact; review unsigned EXE/SmartScreen behavior.
- [ ] Full integration and disposable DB/browser regression gates from [U6](U6-REALTIME-PERFORMANCE.md), visual performance review and multi-device synchronization remain outstanding.
- [ ] Confirm actual server release and approval before any live deployment; existing Electron shell loads the currently deployed HTTPS game, not the un-deployed U7 web client. Internet is required. Portable means no separate runtime installation; Windows profile data still uses the normal Electron persistent partition.
- [ ] Verify security and runtime support before release, perform authorized live login/gameplay checks and confirm recovery/rollback.

No CI build initiated, production traffic, database migration, merge or deployment performed in this increment. No source-only archive offered as a runnable application.
