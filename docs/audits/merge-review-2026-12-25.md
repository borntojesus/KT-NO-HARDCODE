# Merge review 2026-12-25

Branch reviewed: `origin/mac/offload-pass3-kt-no-hardcode-060007` (merged with current `origin/main`, no conflicts).

## Verdict
MERGE: yes. No defect found, so no code was changed.

## What the owner gets
- CLI: `--version`, `--format github|json`, unknown flags and missing paths exit 2 (documented exit codes 0/1/2).
- Folders named `build`, `out`, `public` are skipped only at the package root and in `apps/*`, `packages/*`; source folders like `src/components/build` are now linted.
- Warnings (stderr) for unreadable package.json, non-array `allow`/`ignore`, and a failed parser load.
- README, roadmap/ideas and an audit doc updated; no new dependencies, no secrets, no migrations.

## Checked by running
- `pnpm test`: 144/144 pass. `fixtures/bad` exits 1, `fixtures/good` exits 0.
- Manual: nested `a/public/x.js` is linted when `a` is the target, as documented.
- Tests do assert behaviour (exit codes, annotation format, parsed JSON, ignore anchoring).

## Remaining risks
- Behaviour change for consumers: a nested `public/`, `build/` or `out/` below the package root (e.g. `web/public/*.js`, vendored scripts) is now linted and may produce new findings in CI. Pin the tag and run once per consumer, or add `noHardcode.ignore`.
- The `.astro` "parser missing" notice moved from stdout to stderr (exit code unchanged); scripts that grep stdout for it will miss it.
- README now says ESLint 9 is untested (was "works with 9 and 10"); only a wording change.

## After merge
- Bump `version`, tag `vX.Y.Z`, push the tag (never move a tag). No deploy or migration.
- Owner decision: whether to roll the new default ignore to consumers right away.
