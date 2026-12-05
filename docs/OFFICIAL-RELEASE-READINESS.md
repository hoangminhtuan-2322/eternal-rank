# ETERNAL RANK — Official release readiness

Release candidate: 1.0.0. The review target is 11 December 2026 (Vietnam time), subject to player acceptance and a verified rollout.

## Verified Beta baseline

| Check | Evidence |
| --- | --- |
| Approved build | `6491e83f917ab2031151a39df2ac90a1c3ec4ae1` on `main`, used as the automated-test baseline. [CI #78](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47323065512) passed, including capacity and database recovery rehearsal against disposable PostgreSQL. |
| Live Beta | [Render deploy](https://dashboard.render.com/web/srv-dc92nreq1p3s73ca1he0/deploys/dep-dc9dffs0916s738vfrhg) for commit `7a5d533` was Live at the 4 December check on the Free instance with `/health` configured and auto-deploy disabled. |
| HTTPS smoke | The homepage, its JavaScript and CSS, `/health` and `/ready` returned HTTP 200 on 4 December. Unauthenticated `GET /api/me` returned HTTP 401. The exploration canvas reached its ready state in desktop Chrome. |
| Previous deploy | [Render rollback reference](https://dashboard.render.com/web/srv-dc92nreq1p3s73ca1he0/deploys/dep-dc92oku7bikc739gqn70) at `7a5d533eb2f29620e14b16b7f06da99c535781f6`. The reference was verified in deploy history. |

## Verified candidate components

- [CI #86](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47360063970) passed on the artwork candidate, including PostgreSQL, Chromium and HTTP checks.
- [CI #87](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47364162202) passed after the account update, including six-character passwords, inline validation and one-time password recovery on schema 12 in disposable PostgreSQL.
- The read-only check on 4 December found live schema 11, zero registered player accounts and zero characters. Private Beta player acceptance is pending.

## Player acceptance

- [ ] Start with a small invited cohort. Keep the current 50-account limit, including the owner.
- [ ] Record a successful invite, registration, login, character creation, a battle and its rewards, and a reload plus a new login showing the expected saved progression on real accounts.
- [ ] Cover desktop and mobile, including the exploration controls and both VI and EN. Record the device, browser, build, time, expected and actual result for each failure.
- [ ] Resolve and retest any issue blocking sign-in, gameplay, or persistence. Keep tester credentials, personal details and invitation codes out of repository records.

## Hosting, recovery and publication

- [ ] Verify the final 1.0.0 candidate CI on its exact commit. Approve and apply the incremental migration 012 to the live Neon database before deploying 1.0.0. Confirm through the restricted runtime connection that `/ready` returns HTTP 200 after the deploy.

- [ ] Review actual Beta errors, latency and database connections after the cohort. Check remaining Render runtime, build and bandwidth allowances and Neon compute and storage in their dashboards before widening access. Retain the 0 VND spend limit.
- [ ] Confirm a backup can be restored into an isolated target within the approved free allowance. Verify the schema, account and character records, progression and runtime permissions there. Record the result before opening access.
- [ ] Record the exact release candidate commit, its passing CI, the approved target and the last good deploy in that target. Obtain owner approval before the production deploy or any access-policy change.
- [ ] Deploy the approved SHA, confirm Live, verify HTTPS, `/health`, `/ready` and an authorized gameplay smoke, then widen access in batches only as approved.

Revert an unhealthy app deploy to the last good build in the same target if it is compatible with the active schema. Recheck `/health`, `/ready` and an authorized login. For suspected data loss or a schema incompatibility, pause the rollout and follow the recovery steps in [Private Beta readiness](PHASE16-PRIVATE-BETA.md). An app rollback does not restore a database.
