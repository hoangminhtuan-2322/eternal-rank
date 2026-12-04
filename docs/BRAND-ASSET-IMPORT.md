# Official source crest import — pending binary transfer

The approved 1254×1254 RGBA PNG must be preserved byte-for-byte in branding/eternal-rank-original.png. The supplied asset bundle also contains a 768×768 lossless WebP (Lanczos resize) and a seven-resolution ICO (16–256). No redesign or recoloring. The existing web header, favicon, initial HTML, account modes and packaged desktop splash reference the existing WebP path; window and executable icons reference the ICO path.

On feature/brand-experience-polish, extract the supplied bundle outside the repository and run:
    node scripts/import-brand-assets.mjs <extracted asset folder>
    node scripts/import-brand-assets.mjs --check
The import validates all three SHA-256 values before copying and rejects any other branch. Inspect the three asset paths before committing. The script does not commit, push or deploy. No new dependencies.

Local asset verification and import script tests (temporary Git repository, valid import, wrong branch and tampering rejection) passed. Binary transfer to GitHub has not occurred; the branch still uses its older assets until the import is completed. Browser CI, real Windows packaging and visual taskbar checks remain pending. Do not merge or deploy before acceptance. Check GitHub Actions free quota before triggering CI.
