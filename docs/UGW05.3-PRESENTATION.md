# UGW05.3 — presentation and measurement candidate

Baseline #124: 32 FPS each, rAF P95 50/49.9 ms; same two-context low-quality Chromium workload. No CPU/RAM, foot contact or actual POST_RENDER baseline exists.

Changes: unit-length bounded angular turns across eight directions, peer idle heading retention, same heading for strike and rig to avoid opposing flips, 45ms monster scale/angle smoothing including charge recovery, immediate alpha and reduced-motion behavior. Existing artwork is unchanged; no new directional sprite set. Dodge remains normal server-authoritative WASD escape, not a new dash or invulnerability. Existing ground-contact solver and combat timing unchanged.

Local pure tests: motion-polish.test.mjs 3/3 and strict module TypeScript. Integrated browser changes require build and runtime verification. New opt-in loopback-only POST_RENDER telemetry: fps, percentiles and consecutive planted contact slip samples. It observes solved world positions, not subjective visual quality. Chromium CPU counters for matching process IDs and Linux RSS from /proc, sums may include shared pages; not total host/server CPU/RAM, not peak RSS. New measurements are not comparable to an absent baseline. Browser instrumentation adds overhead.

Next: with explicit CI approval, run both new unit files, build and original UGW04 runtime gate, same limits and no artifact/cache upload. Keep all assertions, compare rAF and FPS with #124, collect UGW05_INPUT_ACK, UGW05_POST_RENDER and UGW05_BROWSER_RESOURCES. Separate baseline/profiling needed for defensible CPU/RAM comparisons and real visual evaluation. No CI or production changes in this commit.
