# Phase 16 — Private Beta readiness

## Capacity and recovery rehearsal

The existing limit counts the owner account. The rehearsal creates one owner and 49 invited players, all with characters, then attempts a 51st registration with a valid unused invitation. CI runs the preparation and recovery checks against a disposable PostgreSQL 17 service. Its load sample runs three waves of 50 simultaneous loopback HTTP requests across account, progression and leaderboard pages. It reports p95 and maximum latency for that run.

The workflow makes a private temporary PostgreSQL archive and restores it into another database in the same disposable cluster. It verifies capacity, account and character rows, progression, invitations, audit records and migration versions. It also exercises session and unused-invite invalidation and verifies a fresh login. The archive is removed after the step. Same-cluster recovery reuses the existing database roles. A separate hosted recovery still needs those roles, grants and connectivity verified.

## Verified CI result

[CI #63](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47247916891) passed on commit `b132b85779667b33f16885364cdd485503945863`. Results include 99 unit, 39 PostgreSQL integration and 22 Chromium/HTTP checks, plus the separate beta capacity and recovery step. Run #63 accepted 49 invite registrations with the owner already present and rejected account 51. The 150 loopback requests returned HTTP 200, with p95 of 189 ms and a maximum of 201 ms on this runner. The archive restored successfully and the recovery checks passed.

## Hosting preflight

Checked on December 4, 2026 (UTC+7).

- Render workspace `mtunz` has an existing `mtunz` service and no ETERNAL RANK service. A beta service must be separate. Render Free runtime hours, bandwidth and build usage are measured at the workspace level. Confirm remaining allowance and billing controls before creating a service. See [Render Free limits](https://render.com/docs/free).
- The dedicated Neon `eternal-rank` Free project in Singapore runs PostgreSQL 17. A read-only check as `eternal_runtime` confirmed its `eternal_app` membership and that it has no superuser privilege. Schema history contained only v1. The application readiness endpoint expects v11, so the target must be rehearsed and migrated with separate approval before beta traffic.
- The client build with `VITE_API_URL=/` produced relative API and health URLs. The serving setup still needs to route the built client, `/api`, `/health` and `/ready` through one HTTPS origin. Verify secure-cookie login and the exact allowed origin on the approved host before inviting any players.

## Same-origin beta build

Deploy the Git branch after review. Build with `npm ci --include=dev && VITE_API_URL=/ npm run build`, use Node 22, and start with `npm run start -w @eternal/server`. Set `ER_SERVE_CLIENT=1` and `NODE_ENV=production`. On Render, the server uses `RENDER_EXTERNAL_URL` as the exact origin unless `CLIENT_ORIGIN` is set. Configure `DATABASE_URL` with the restricted runtime role through the hosting secret configuration. Keep schema owner credentials out of the web service. Disable automatic deploys.

The single origin serves the built entry page, its generated assets, `/api`, `/health` and `/ready`. Verify `/ready`, HTTPS login, persistence and recovery before issuing invitations. The same-origin build was exercised in local Chromium. The Neon rehearsal branch was upgraded from v1 to v11 and the restricted role validated there.

[CI #64](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47250934072) passed 161 checks and the separate capacity and PostgreSQL recovery rehearsal. Local Chromium exercised same-origin login and character persistence across reload against PostgreSQL 17, and the HTTP injection test verified secure cookie flags. The hosted rehearsal reached schema v11. The Neon main branch remained at v1 with zero accounts. The Render workspace payment-method status was still unverified, so no live service was created.

## Invitation and rollout order

1. Obtain approval for the specific environment and deploy. Confirm HTTPS, the exact client origin, a restricted runtime database role, and free-tier usage limits and budget controls.
2. Verify readiness and a backup restore in the approved environment before issuing any invitations. Assign a maintainer to monitor API errors, latency, database connections and resource usage.
3. Start with a small cohort. Ask testers to cover invitation, login, character creation, reload, and their normal gameplay paths. Record browser/device, steps, expected and actual behavior, and approximate time. Keep credentials and invite links out of issue reports.
4. Expand in batches up to 50 total accounts, including the owner, after checking errors, latency and service quotas for the previous batch. Pause issuance and investigate if registration, persistence, or healthy resource usage cannot be verified.
5. If recovery is required, pause writes, restore into a separately verified database and validate user and progression data before switching the application. Invalidate restored sessions and unused invites before reopening.

The rehearsal has a synthetic workload and no WAN, real devices, live traffic or hosted database. A passed run is evidence for preparation. Live acceptance requires an approved deployment and results from the real cohort.
