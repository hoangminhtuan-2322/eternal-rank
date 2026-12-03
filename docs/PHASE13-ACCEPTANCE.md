# Phase 13 — candidate
Prior main CI #47 passed 152/152. Full exact-commit CI required before main promotion. No live migration or deployment.

CI #48 156/156 (97 unit,37 PostgreSQL,22 browser); audit 0, build passed. Hardened session recheck under admin lock, SQL functions authenticate live session hash and reject null reason/value; direct audit insertion and invite issuance/revocation privileges removed. Added deterministic DB-lock race coverage and anomaly fixtures. Full exact-commit CI required.

CI #49 (0c8bcc685baf6826f30e6f299e220eec9d5226e1, run 47231515657): 97/97 unit and build passed; migration 011 failed with SQLSTATE 42601 because the invitation hash regex was truncated during source editing, leaving an unterminated quoted string. Browser did not run. Corrected to exact length 64 and rejection of any character outside lowercase hexadecimal; no permissions, test assertions, or auth restrictions removed. Full fresh CI required.
