# Brand acceptance — local Chromium check

Baseline: 34a12620d9e0b8ed1b59c55cb753a4423545ee86.
The Web startup stylesheet lacked its own margin reset and border-box sizing. Before React or main CSS loaded, Chromium measured a 632px document at a 320×568 viewport. The revised CSS removed the overflow.

Local Chromium/Playwright (offline static HTML with the exact approved WebP embedded and CSS inlined, no React runtime): five Web viewport cases (320×568, 360×640, 768×1024, 1440×900, 2560×1440) and two Desktop splash viewport cases (420×280, 630×420) passed: decoded image width 768, reduced-motion animation disabled, document fits viewport. Desktop CSP was adapted only in the local test harness for the embedded data URI; this is not an Electron CSP/runtime test. A new production-build Playwright regression test is included but not executed.

The repository is private. Account-level Actions compute and storage balance is not exposed by the connected GitHub tooling; no new cloud job was triggered. No merge, deploy, DB change or paid service. Full application build, full browser suite, Windows packaging and actual Windows taskbar/game verification remain pending.
