# Phase 14 — Graphic Overhaul

## Rendering

Origin Sanctuary uses a painted twilight palette, a textured causeway, a shrine seal and river details. Existing character classes have distinct ornaments on their chibi sprites. The spatial arena uses stone tiles, pillars, seals and accent colors from the five existing boss definitions. Actors and pillars sort by ground position. Telegraphs use the existing hazard coordinates and shape on the floor below actors.

Both scenes render static scenery into canvas textures during setup. The spatial scene replaces its floor texture only when the dungeon accent changes and releases the previous floor texture. Sanctuary continues to use the saved quality, FPS limit and reduced-motion settings. The spatial arena continues to use Canvas and its existing frame limit.

The work is limited to client rendering. Scene coordinates, server combat rules, collisions, items, rewards and persisted data are unchanged. Art is generated locally by code and uses no external asset downloads.

## Verification

Local checks passed on the graphics change: 97 unit tests, TypeScript and production build, and nine Chromium/HTTP tests for exploration, graphics quality, reduced motion, mobile layout and foundation behavior. A separate local Chromium smoke check rendered all five dungeon accents, restored the training palette after switching back, checked floor texture cleanup and sampled the danger band and safe center of a ring telegraph.

GitHub Actions runs the full suite against a disposable PostgreSQL service. Physical GPU performance and mobile device measurements remain unverified. No deployment or live data migration is part of this phase.
