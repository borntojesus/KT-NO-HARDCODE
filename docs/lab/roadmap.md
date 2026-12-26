# Roadmap: next 10 steps (from the audit)

1. Merge `mac/fix-false-positives`, run `pnpm test`, tag `v0.1.1`.
2. Add CI (F1).
3. Make skipped `.astro` visible, non-zero by default or `--strict` (F2).
4. Anchor default ignores to the package root (F3).
5. Fix spaced `#123` false positives with RuleTester cases (F4).
6. Warn on bad `noHardcode` config and parser import errors (F6, F2).
7. Reject unknown CLI flags, add `--version` (F9).
8. Merge the runbook branch and write the Vue/Svelte gap into the README (F8, F13).
9. Narrow `tenant*` default allow after checking real consumer names (F7).
10. Measure consumer install weight, decide on peer dependencies (F10), and add an ESLint 9 CI job (F11).

Built 2026-12-25: step 7 (unknown flags rejected, `--version`) and `--format github` annotations (from ideas.md). Steps 3 (partly: warning on stderr) and 4 (anchored ignores) are on this branch; the rest is open.

Third pass 2026-12-25: `--format json` built (ideas.md). Baseline file and autofix remain open; both need a consumer sample or an owner call.

Fourth pass 2026-12-25: step 2 done. `.github/workflows/ci.yml` runs `pnpm test`, requires `fixtures/bad` to fail and `fixtures/good` to pass. Not run on GitHub yet (needs a push to main or a PR); the ESLint 9 job (step 10) is still open.

Fifth pass 2026-12-25: step 1 merged (without the tag). `mac/fix-false-positives` (e13ca90) merged into this branch; the `src/cli.js` conflict kept per-package configs from that branch and `--format text|github|json`, `--version` and unknown-flag checks from this one. `pnpm test` 210/210, `fixtures/bad` exits 1, `fixtures/good` exits 0. Tag `v0.1.1` still needs the owner.

Fifth pass 2026-12-25: step 8 done. Runbook branch (9d0a27a) merged with its `shared-*` tests; stale runbook lines (exit code 2, silent config fallback, no CI, unmerged branches) corrected against the code. The Vue/Svelte gap was already in the README. `pnpm test` 222/222.

Fifth pass 2026-12-25: step 3 done as opt-in. `--strict` exits 1 when `.astro` scripts/markup are skipped (stderr reason, `::error` with `--format github`); `--format json` adds `skipped`. Default exit code unchanged, so no consumer CI changes; making `--strict` the default is still an owner call (F2). `lint:fixtures` now runs with `--strict`. Open: F4, F5, F7, F10/F11 (ESLint 9 job), F14, tag.

Sixth pass 2026-12-25: three audit items closed, none needed an owner call.
- F14: symlinked files and directories are followed once (real-path guard against loops and double reports, broken links warn on stderr).
- F5: `createRecommended({ cwd })` / `createAstroConfig({ cwd })` now set ESLint `basePath` to the package root, so a monorepo root config can hold one entry per package. Before, the package's `allow`/`ignore` globs were resolved against the monorepo root and never matched (test proves it on the old code). The import-time `configs.*` stay as they were (named ESM exports cannot be lazy) and are documented as cwd-bound.
- Step 10, ESLint 9 part (F11): CI matrix `eslint: ["10", "9"]`; locally the full suite passes on ESLint 9.30.0 and 9.39.5. ESLint 9.0 to 9.29 reject `basePath`, so the `cwd` form needs 9.30+ (README says so).
Open: F4 (spaced `#1234`), F7 (`tenant*`), F10 (peer dependencies, install weight), `--strict` as default (F2), tag `v0.1.1`; the matrix has not run on GitHub yet.

Seventh pass 2026-12-26: the open items (F4, F7, F10, `--strict` default, tag) all need the owner, so this pass deepened the main CLI flow instead. Exit codes did not change.
- A path named on the command line that a glob excludes prints `note: <path> not checked: matches <default|noHardcode.> <ignore|allow> glob "..."` on stderr. Before this, the run printed only "ok, 0 file(s) checked" (the merge review nit).
- The `.astro` warning, the `--strict` line and the `::error` annotation now say whether `astro-eslint-parser` is missing, installed but failing to load, or loaded without `parseForESLint`. Before this, they always said "install" (the merge review nit). `importFromProjectDetailed` and `resolveAstroParserInfo` were added, and the old functions are unchanged.
- Empty runs: a named file of an unlinted type (`.md`) gets a note. A run that checks nothing and has no note to explain it warns `no files to check in <paths>`.
- Measured, not built: running ESLint and stylelint in parallel. 600 files take about 0.5 s wall time, so there is nothing to gain.

Eighth pass 2026-12-26: the open items (F4, F7, F10, `--strict` default, tag) still need the owner, so this pass deepened the main CLI flow again. Exit codes did not change.
- ESLint findings point at the literal or class inside the string (`p-[13px]` in a long `className` was reported at the string's first character). Strings whose source holds escapes still report at their start.
- `no-color-literal` messages quote the whole call (`rgb(0_0_0)`, cut past 48 characters) instead of `rgb()`.
- Escape hatches are counted (ideas.md): the summary says how many findings disable comments hid, per rule; JSON adds `suppressed` and `suppressedCounts`; a failing text run adds `by rule:`. stylelint's count comes from its internal result (`_postcssResult.stylelint.disabledWarnings`), which a stylelint major could rename; the count would then read 0, the run is unaffected.
