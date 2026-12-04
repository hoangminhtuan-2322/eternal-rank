# Phase 17 — Next-Gen Visual Overhaul

## Scope

- 17.1: Dark Fantasy UI and original static SVG introduction.
- 17.2: seeded, baked sanctuary and arena floor textures.
- 17.3: original procedural hero sprites, three training enemies, five boss appearances and eight weapon visuals.
- 17.4: confirmed-event combat trails, bounded impacts, reduced-motion handling.
- 17.5: local four-minute lighting cycle, clear/mist/rain selection, opt-in synthesized ambience. CI #73 hit its global browser timeout after 21 successful tests; CI #74 passed after bounded timeout alignment.
- 17.6: throttle decorative updates, suspend animated weather when offscreen, avoid idle movement allocation, cache unchanged ground telegraph graphics, apply FPS preference on arena mount, and add browser regression coverage for atmosphere and audio.

## Performance and accessibility

Exploration preserves the 30/60/120/display-rate choices. Arena uses the chosen limit at mount, capped at 30 in economy or reduced-motion mode. Both preserve existing gameplay rules and coordinates. Offscreen suppression applies to decoration, not the entire simulation. No new dependencies, downloaded assets, server endpoints or migrations. Existing arena texture replacement and scene destruction remain unchanged.

## Release gate

CI #65, #67, #69, #71 and #74 passed. The final branch requires a fresh complete CI run, including the new atmosphere test, before automatic-test acceptance. Physical-device FPS, CPU, GPU, RAM, audio quality and visual quality are not benchmarked by CI. No claim of measured performance improvement or unlimited FPS is made. A real browser/device visual review and profiling remain required before release. No merge, live migration, deployment or paid resource provisioning is part of this branch.
