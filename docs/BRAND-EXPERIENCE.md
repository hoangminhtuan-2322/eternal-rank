# Brand experience polish (review branch)
- Original WebP and ICO assets unchanged; reused for startup, account modes and desktop resources.
- Web startup is initial HTML only, replaced by React without a fixed waiting delay. Reduced-motion support.
- Account changes are presentation only; no request/session/authentication logic changes.
- Windows splash is local, isolated, sandboxed and not on the taskbar. Reveal the game on ready, failure, second instance or 10-second fallback. Existing remote game origin, persistent game session and navigation restrictions are retained.
- Stable Windows AppUserModelID, existing window and executable icon.
- Added desktop unit assertions and browser branding test. Full browser and Windows packaging verification still required before merge/deploy. No new dependencies, databases, paid services or production changes.
