# Phase 16 — Private Beta readiness

## Capacity and recovery rehearsal

The existing limit counts the owner account. The rehearsal creates one owner and 49 invited players, all with characters, then attempts a 51st registration with a valid unused invitation. CI runs the preparation and recovery checks against a disposable PostgreSQL 17 service. Its load sample runs three waves of 50 simultaneous loopback HTTP requests across account, progression and leaderboard pages. It reports p95 and maximum latency for that run.

The workflow makes a private temporary PostgreSQL archive and restores it into another database in the same disposable cluster. It verifies capacity, account and character rows, progression, invitations, audit records and migration versions. It also exercises session and unused-invite invalidation and verifies a fresh login. The archive is removed after the step. Same-cluster recovery reuses the existing database roles. A separate hosted recovery still needs those roles, grants and connectivity verified.

## Invitation and rollout order

1. Obtain approval for the specific environment and deploy. Confirm HTTPS, the exact client origin, a restricted runtime database role, and free-tier usage limits and budget controls.
2. Verify readiness and a backup restore in the approved environment before issuing any invitations. Assign a maintainer to monitor API errors, latency, database connections and resource usage.
3. Start with a small cohort. Ask testers to cover invitation, login, character creation, reload, and their normal gameplay paths. Record browser/device, steps, expected and actual behavior, and approximate time. Keep credentials and invite links out of issue reports.
4. Expand in batches up to 50 total accounts, including the owner, after checking errors, latency and service quotas for the previous batch. Pause issuance and investigate if registration, persistence, or healthy resource usage cannot be verified.
5. If recovery is required, pause writes, restore into a separately verified database and validate user and progression data before switching the application. Invalidate restored sessions and unused invites before reopening.

The rehearsal has a synthetic workload and no WAN, real devices, live traffic or hosted database. A passed run is evidence for preparation. Live acceptance requires an approved deployment and results from the real cohort.
