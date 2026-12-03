# Phase 10 — candidate
Prior main CI #37 passed 125/125. Full locked CI and additional acceptance coverage required. No main promotion or live migration/deployment yet.

CI #38: 83/83 unit, 29/29 PostgreSQL, 17/19 browser. Marketplace browser passed. Quest setup login returned TRY_LATER (shared loopback 8/min login limit), following spatial login timed out. Domain fixtures for marketplace and quest now provision ordinary hashed-password accounts and real expiring DB sessions only in strictly guarded disposable browser DB, preserving capacity accounting, authenticated gameplay, real UI trade/claim/combat assertions. Existing account UI registration/login and DB rate-limit tests unchanged; no production auth or rate-limit modification, no retry/skip. Full CI required.
