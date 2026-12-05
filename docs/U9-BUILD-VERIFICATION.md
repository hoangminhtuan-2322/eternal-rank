# U9 — Build and release verification (blocked pending budget)

Base: U8 9a5d3d753ff8322b8cfd942734256614b2fa20f1.
Scope: release pipeline only, no gameplay, data, server or runtime changes.

## Verified in this increment
- Re-ran all 53 U1–U8 local tests with Node 22.16.0: 53 pass, 0 fail, 0 skip. TypeScript 5.8.3 strict check of ten independent modules: passed. Local Git blob hashes of all 22 files agree with previously verified U8 hashes; U9 changes no tested source files.
- Local npm cache empty. DNS check for registry.npmjs.org failed and github.com timed out. No Electron Windows ZIP, rcedit or Wine found in inspected local paths. No full build or dependency audit possible here.
- Found that standalone desktop workflow could publish an artifact independently of full integration CI. Converted it to a reusable workflow and added a portable job with needs: check, exact U9 branch and explicit [u9-free-build-approved] push marker. The caller and callee use the same commit. No independent desktop push/dispatch trigger remains.
- Eight static workflow assertions passed: original check job unchanged; desktop steps unchanged; needs check; same-commit local workflow reference; branch and marker conditions; no standalone trigger; explicit boolean input; only workflow files changed before this record. Not an Actions execution or YAML/actionlint validation.

## Remaining gates
- [ ] Owner verifies remaining included Actions compute and artifact allowance and hard stop against paid overage. GitHub connector exposes no billing/quota read. The marker is only authorization, not a billing guard.
- [ ] Only after verification, trigger one approved U9 push without [skip ci]. General Linux check timeout 12 minutes; Windows packaging timeout 10 minutes; artifact retention one day. Account for other account usage and actual plan, not merely these job timeouts.
- [ ] Full dependency install, audit, build, existing tests, disposable PostgreSQL recovery, browser/HTTP checks. Only on success does portable job run.
- [ ] Actual Windows offline launch, embedded icon inspection, checksum, retained downloadable artifact, Windows real-device performance and signed/unsigned executable behavior.
- [ ] Live deployment/schema compatibility, multi-device sync, authorized release and rollback (not part of this increment). Desktop remains a shell for currently deployed game, requires Internet; local U9 code is not automatically deployed.

Release status: BLOCKED. No EXE generated, no source archive offered, no CI trigger, merge, deploy, production database migration or paid resource creation. All earlier U8 gates remain open.

## Owner authorization
Owner explicitly confirmed remaining included Actions compute and artifact quota and a stop against paid overage. Authorized one U9 CI execution, followed by portable packaging only after integration succeeds. No merge, deployment or live migration authorized. Actual billing settings have not been independently inspected by the connector.

## CI #100 follow-up
CI #100 passed 144 unit tests and npm audit (zero vulnerabilities), but client compilation failed on a missing JSX closing brace in account.tsx. Fixed at 6edf1bbc31d18658487b7beeafb32049b5cfbfca. Owner reconfirmed sufficient included Actions and artifact allowance with paid overage blocked, and authorized one new CI run. Integration must succeed before packaging. No production changes authorized.

## CI #101 follow-up
Run 47411095338 at 39c37236629c92c31f93c054e0d7543f0ecc98a8: npm audit found zero vulnerabilities; all 144 unit tests, full client/server build, 41 database integration tests, capacity/recovery rehearsal passed. Loopback sample 50 accounts / 150 requests, p95 277 ms. Browser suite 19/22 passed: dungeon final hit, progression abandon, quest/tower final hit remained active after UI clicks. No Windows job or artifact.
Likely contributor identified from client source: background GET toggled busy and could win the serialization gate, discarding a newly clicked action. Log did not contain per-click network traces; causality remains to be confirmed in browser CI.
Corrections: active verified polling leaves controls enabled; allow at most one fresh user intent that has not yet been transmitted behind an outstanding GET. Only send after verified response for the same active battle and sequence within 2 seconds, while visible and mounted. No POST replay, concurrent mutation, carry-over across battle/sequence, or queued write after failed/unauthorized read. Server rules and data unchanged.
Local regression: 55/55 (44 algorithm tests + 11 desktop mocks), ten standalone modules strict TypeScript passed; new helper and test blob hashes match local tested files. Browser progression test now deliberately holds a GET, clicks abandon, asserts no POST before releasing GET, then asserts terminal state and exactly one POST. All other browser assertions unchanged. New browser test and full integration not yet executed. All correction commits [skip ci]; a further CI run needs explicit owner approval and quota confirmation. Release remains blocked; no EXE.

## CI #102 authorization
Owner reconfirmed sufficient included Actions and artifact allowance with paid overage blocked and authorized exactly one new CI execution from 071585e7a98cb6902b8f09d4708e1ce9d69b64a6. Full integration must pass before Windows packaging. No merge, deployment or production migration authorized. Billing confirmation is owner-supplied, not independently verified.
