# Phase 13 — Admin Dashboard — v0.12.0 technical acceptance
Prior main CI #47 passed 152/152. Full exact-commit CI required before main promotion. No live migration or deployment.

CI #48 156/156 (97 unit,37 PostgreSQL,22 browser); audit 0, build passed. Hardened session recheck under admin lock, SQL functions authenticate live session hash and reject null reason/value; direct audit insertion and invite issuance/revocation privileges removed. Added deterministic DB-lock race coverage and anomaly fixtures. Full exact-commit CI required.

CI #49 (0c8bcc685baf6826f30e6f299e220eec9d5226e1, run 47231515657): 97/97 unit and build passed; migration 011 failed with SQLSTATE 42601 because the invitation hash regex was truncated during source editing, leaving an unterminated quoted string. Browser did not run. Corrected to exact length 64 and rejection of any character outside lowercase hexadecimal; no permissions, test assertions, or auth restrictions removed. Full fresh CI required.

## CI #51 — passed on December 4, 2026 (UTC+7)

[CI #51](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47236562508) passed on commit `9eb9f61396c03060db078151ed6861339f1b1b05`. All 158 checks passed (97 unit, 39 PostgreSQL integration including the parent suite, and 22 Chromium/HTTP). The locked install, TypeScript/build checks and dependency audit passed; the audit reported zero vulnerabilities.

CI #50 reached the PostgreSQL integration suite after migration 011 succeeded. Its audit-pagination case expected more than 50 events without seeding enough. CI #51 provisions 51 invitation events through the authorized SQL function in the disposable database, then verifies ordered rows, cursor boundaries, full coverage and that the response omits the tested invitation token and hash.

The integration run verified the 50-account list, owner/moderator/auditor permissions, session revocation during concurrent actions, audited suspension and restoration, invitations, runtime audit write restrictions, economic totals and six review signals. Chromium verified suspension/restoration, audit display and the delegated auditor view. The dashboard provides read-only gameplay and economic monitoring. Account and invitation actions are limited to authorized roles.

The tested commit was fast-forwarded to `main` from `15c0f1975f91a6d93ee25ea057242787550b2c60`. This is development acceptance. CI used disposable PostgreSQL only. No deployment, live Neon migration or paid resources were provisioned.
