# Official source crest — imported and verified

Commit 1b322072af9660b806d427ecbe12872099054729 imports the approved 1254×1254 RGBA PNG, 768×768 lossless WebP, and seven-size ICO. The original PNG is byte-identical to the user's supplied file. All three Git blob IDs and SHA-256 values were verified against the approved bundle by reading the committed files back from GitHub. The existing importer can verify them with node scripts/import-brand-assets.mjs --check.

The web header, favicon, boot HTML, account modes and desktop splash share the WebP. The window and executable icons use the ICO. No new dependencies, no auth/game/DB changes.

Local Node 22 tests: exact committed desktop source and test blob hashes matched; desktop unit test 1/1 passed. Import and verification passed in an isolated local Git repository; tampered ICO was rejected. No hosted CI started, no merge or deploy. Full browser CI, Windows packaging, visual taskbar inspection and online connectivity remain release gates; free quota has not been verified.
