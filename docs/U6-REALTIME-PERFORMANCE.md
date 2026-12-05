# U6 — Realtime & Performance: client recovery increment

Base: U5 commit 19af963ef8c83ae6ca4dc254a401e400a7a0eaaa.
Scope: client-side battle request serialization and account session recovery. No server authorization, rewards, API contracts, gameplay rules, database or deployment changes.

## Implemented
- Practice/rewarded arena: a synchronous single-request gate replaces the pending-intent queue. Initial read required; an uncertain response blocks further writes until the server supplies a fresh snapshot or GET confirms TRAINING_NOT_FOUND. HTTP 409 with authoritative snapshot remains supported. No automatic replay of POSTs.
- Automatic reconciliation uses existing GET endpoint and backoff 1/2/4/8/16 seconds after failures; visible active battles retain 500ms polling. Hidden scenes do not automatically poll. Unauthorized stops polling until explicit read. GET may advance a battle and finalize rewards under existing server rules; no new endpoint or client-awarded reward.
- Account: synchronous mutation lock and generation fence discard /me results started before a mutation or newer read. Recheck after mutation, network return, and first SSE error per disconnect episode; existing SSE origin, credential and server revocation rules unchanged. Invalid/empty JSON is treated as a network error. No automatic mutation retries or new credential storage.
- Tradeoff: action buttons are temporarily disabled during a polling request, and concurrent clicks are rejected, not queued. Account mutation completion requests a fresh profile. Actual latency/usability and net API load must be measured; no guarantee of exactly-once behavior across devices or of 100% real-time sync.

## Verified locally
Node 22.16.0: 41 standalone tests (36 inherited + 5 U6), all passed. TypeScript 5.8.3 strict check of ten standalone algorithm modules passed. These tests cover gate state transitions, stale read fences and inherited math; they do not execute React, Phaser, the database or live HTTP.

## Mandatory unresolved release gates
All U2–U5 release gates remain open; see [U5](U5-GAMEPLAY-EVOLUTION.md).
- [ ] Dependency-backed production build and full TypeScript check, complete existing unit, database rehearsal and browser/HTTP suite.
- [ ] Exercise lost POST response after server commit, reconnection, stale sequence, 401/404/429/503, no queued mutation, logout/login race, SSE revocation, multiple clients and hidden-window recovery in disposable test environment.
- [ ] Review all modes/visuals, keyboard/touch responsiveness during polling, and localized accessibility.
- [ ] Measure actual API load, FPS, CPU/GPU/RAM and session behavior on Windows; no measured system-wide performance gain claimed.
- [ ] Verify free quotas and expense controls before CI/artifact upload.
- [ ] Build and smoke-test Windows x64 portable ZIP including executable and runtime, checksum and downloadable artifact.
- [ ] Verify live HTTPS sync, recovery, health checks, rollout approval and rollback before production release.

No live traffic, CI trigger, merge, deployment, migration or paid resource creation performed in this increment.
