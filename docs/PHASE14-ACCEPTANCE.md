# Phase 14 — Graphic Overhaul technical acceptance

Accepted on December 4, 2026 (UTC+7). Phase 14 was promoted to `main` at the tested commit `f3bf515109600d2e18bb243ad0f0790484c4d826`.

| CI run | Event | Unit | PostgreSQL | Chromium/HTTP | Result |
| --- | --- | ---: | ---: | ---: | --- |
| [#58](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47243654163) | Push | 97 | 39 | 22 | 158/158 |
| [#59](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47243658537) | Pull request | 97 | 39 | 22 | 158/158 |

Both jobs passed TypeScript checks and the production build. The dependency audit reported zero vulnerabilities on both runs. Chromium covered the painted arena, graphics quality options, keyboard and pointer controls, reduced motion, dungeon combat, season play and mobile viewport layout.

[CI #56](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47242205365) reached the 240-second overall Playwright timeout after 20 browser checks passed. The season and spatial checks had yet to finish. CI now allows 285 seconds for the suite, within the Actions step's 300-second limit. Individual test limits and the serial worker configuration remain in place.

The [design notes](PHASE14-DESIGN.md) describe the scene assets and hazard rendering. Focused Chromium verification also covered switching through all five dungeon accents and releasing the previous floor texture. Physical device FPS remains unmeasured. The CI runs used disposable PostgreSQL. The phase included no deployment or live Neon migration.
