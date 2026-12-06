# V9 local integration acceptance
Status: **not approved for release**. The V8-derived atlas remains experimental; do not publish it or use it as the default renderer.

## Safety boundaries
- Default build never loads directional art. The opt-in flag must be exactly `1`, and the browser host must be localhost, 127.0.0.1, or [::1].
- Copy or generate the atlas only in an isolated worktree. Do not commit generated PNG/JSON files to the release branch.
- Do not use production database credentials or a production API. The server supports an in-memory store when DATABASE_URL is absent.
- No CI, merge, deployment, workflow change or new billable resource is authorized by this document.

## Reproducible sequence (Linux shell, once dependencies are available)
From the repository root in a disposable checkout, using Node 22 and the lockfile:
```sh
npm ci
node tools/animation-v9/export-atlases.mjs apps/client/public/directional-v9
ER_ATLAS_DIR=apps/client/public/directional-v9 node --experimental-strip-types --test tools/animation-v9/playback.test.mjs
ER_ATLAS_DIR=apps/client/public/directional-v9 node --experimental-vm-modules --test tools/animation-v9/view.test.mjs
VITE_ER_DIRECTIONAL_ATLAS=1 npm run build -w @eternal/client
env -u DATABASE_URL -u ER_SERVE_CLIENT -u RENDER_EXTERNAL_URL CLIENT_ORIGIN=http://localhost:5173 npm run test:browser
```
The existing browser suite uses reduced motion by default; it is a regression check, not atlas visual acceptance. Also run an isolated Chromium session with reduced motion disabled and the game settings enabled; check both exploration and combat at 30/60 FPS, with and without the flag, and capture actual footage and frame timing. Test missing atlas files, corrupted metadata, a non-class weapon, guard, skills, reconnect and scene reset. Repeat with the flag off. Confirm gameplay and server authority are unchanged. Remove generated assets after testing; never promote them merely because unit tests pass.

## Remaining gates
- Full dependency install, TypeScript/Phaser build and real browser gameplay have not been completed.
- Unit tests for the adapter mock engine ports; they do not prove Phaser's actual loader or rendering behavior.
- Artwork is still V8-derived low-poly, not approved final RPG art.
- Atlas playback is discrete: eight directional selections, walk/run, idle, class-weapon attack and dodge. It does not yet provide continuous planted-foot IK, in-game action crossfades, turn clips, or all weapon types. Existing painted rig remains the fallback; no claim of zero foot slide in rendered gameplay.
- Texture memory estimates exclude GPU overhead, CPU-side copies, other artwork and the retained painted rig. The prototype preloads scene-specific actions, not lazy loading/eviction.
- A confirmed zero-cost build environment and an approved visual/runtime acceptance are required before any release.
