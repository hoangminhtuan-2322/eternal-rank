# Phase 09 — candidate
Prior main CI #32 passed 112/112. Arena candidate requires full locked CI on exact commit. No main promotion or live migration/deployment yet.

CI #33: audit 0, 78/79 unit; Elo draw returned negative zero instead of canonical zero. Fixed result normalization (including zero-point abandonment); no test relaxed or disabled. Full CI required.

CI #34: 79/79 unit, audit 0, TypeScript TS2339 on rejected-result status. Fixed using explicit discriminated transaction result; added distinct concurrent matchmaking, actual power victory, immutable snapshots, rating window and third-party replay denial test. Full CI required.

Additional hardening: correct participant-relative result labels (defender sees inverse win/loss and opponent abandonment/expiry), regression test, and real API test exercising five-match daily cap across both modes and roles plus capped defender exclusion. Full exact-candidate CI required.
