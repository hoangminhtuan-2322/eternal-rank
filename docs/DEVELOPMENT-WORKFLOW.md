# Development workflow

- Use a dedicated development/fix branch for changes. Do not push untested executable changes directly to main.
- Run full locked install, security audit, typecheck/build, unit, database and browser tests on the exact candidate commit. Inspect failing logs; correct root causes. Never disable, skip or mask failing checks to obtain a green status.
- Promote to main only after successful CI for the exact candidate and verification that main has not moved unexpectedly. No force pushes or history deletion. Failed historical runs remain visible for transparency.
- Standard Linux runner only; use existing browser where available, bound execution time; no deployment, paid services, or unrelated repositories/database changes.
- A green CI is not a guarantee of absence of defects. Actual hardware, load, production security and visual acceptance remain separate gates.
