# U8 — Ultimate final acceptance (local checks only)

Base: U7 4fdb8b7fbddd38b9dbda941092d6e52e23b74937; U7 was 67 commits ahead and zero behind the 1.0.0 candidate 41239e7389f3f9ab89aca0fa5622e7a300c77fdf. Review included cumulative changed-file inventory, battle/session recovery, presentation integration, desktop launch, branding and CI packaging. This is not exhaustive dependency-backed verification.

## Corrections
- Reject active battle writes when the monotonic snapshot age exceeds two seconds, the local clock is invalid, or the battle deadline has elapsed; request a fresh read rather than replaying the command. Attack/dodge readiness also checks freshness. On visible/online resume, recheck even an idle arena, subject to the existing request gate and backoff.
- Handle HTTP 401 even when the response body is not valid JSON; do not treat such an authentication failure as an ordinary retryable network failure.
- Wire the existing approved WebP brand into the web header and favicon, with responsive sizing. No replacement artwork.
- Retarget the gated Windows packaging push route to feature/u8-final-acceptance. The approval marker is [u8-free-build-approved]; it is not an independent billing check. No approval marker or CI trigger used in these preparation commits.

## Local evidence
Node 22.16.0: 53 passing tests (42 standalone algorithm tests including the new freshness test, 11 desktop Electron mocks), zero failures or skips. TypeScript 5.8.3 strict: ten standalone modules passed. All 22 locally tested source/test files matched GitHub blob SHA. Existing npm test glob includes the new algorithm tests. No full React/Phaser build, dependency audit, browser, server integration or Windows executable test was performed.

## Release decision: BLOCKED
- [ ] Verify remaining free GitHub Actions runner and artifact allowance, with no paid overage; account for general CI as well as Windows job. No billing access established.
- [ ] Full locked dependency install, build, dependency audit, complete unit, disposable DB, browser and recovery regression. Registry dependencies unavailable locally; GitHub Releases DNS resolution failed again.
- [ ] Confirm real visual behavior and performance, all previous U2–U6 gates, including latency, stale session recovery, multi-device consistency, and controls during polling.
- [ ] Produce Windows x64 portable ZIP, actual offline launch, verify embedded icon, checksum, artifact retention and unsigned EXE behavior.
- [ ] Verify runtime security/support and actual live release/schema compatibility, approved deployment, HTTPS game login, recovery and rollback. The desktop loads the deployed game; un-deployed U8 gameplay is not included in the executable itself.

See U3–U7 acceptance records for outstanding details. No merge, deploy, production requests, migration, new paid resources or CI runs in this increment. Do not describe this as an accepted release or provide a source-only ZIP as a runnable application.
