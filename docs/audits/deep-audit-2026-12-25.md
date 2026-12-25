# Deep audit: KT-NO-HARDCODE (2026-12-25)

Scope: the code on `main` (4 commits, last 2026-12-20), README, CLAUDE.md, tests, fixtures. Read-only audit; nothing was installed or run (no `node_modules` in this worktree), so every finding is from reading the code. Line numbers are from `main` at 4742cf6.

## Summary

1. A library plus CLI, not a service: no auth, no secrets, no database, no network, no root UI. Those audit areas do not apply (see "What I could not check").
2. The real risks are silent false negatives: the CLI can exit 0 while files were never checked (F2, F3, F4, F9).
3. There is no CI in the repo, so the lint of the fleet's lint is never run automatically (F1).
4. Three unmerged branches already fix or document several things (list below). Merge `mac/fix-false-positives` first.
5. 14 findings: 0 critical, 4 high/medium impact, the rest low. One small docs fix (stale status date in CLAUDE.md) was applied on this branch; the rest stays in this report.

## Already in a branch (not repeated as new findings)

| Topic | Branch | Evidence |
| --- | --- | --- |
| CLI used only the first target's `package.json`; later targets in other packages got the wrong allow/ignore | `origin/mac/fix-false-positives` (e13ca90) | `src/cli.js` `createProject` per package root |
| A file named on the command line bypassed `ignore` | same | `lintProject` applies `ignored(rel)` to every file |
| `.astro` files counted twice in "N file(s) checked" | same | `checked` formula (main `src/cli.js:154`) |
| Duplicate `isTokenFontFamily` in ESLint rule and stylelint plugin | same | new `src/shared/fonts.js` |
| `url(#id)` flagged by `color-named`/`function-disallowed-list` as colour | same | `src/stylelint/index.js` |
| Escaped spaces, wrapped expressions, nested var fallbacks in Tailwind values | same | `src/shared/tailwind.js`, tests |
| Runbook, tests for shared config/colors/resolve | `origin/mac/offload-rel25-kt-no-hardcode-012400` | `docs/runbook.md`, `test/shared-*.test.js` |
| Merge-ready note (201 tests reported green, claimed by that note, not re-run here) | `origin/mac/offload-q25-mergeready-kt-no-hardcode-222327` | `docs/merge-ready-2026-12-25.md` |

## Top 5 to do first

1. F2: make a skipped `.astro` script/markup pass visible (non-zero exit or `--strict`), because CI is green while code is unchecked.
2. F3: stop `**/build/**`, `**/out/**`, `**/dist/**`, `**/public/**` from hiding real source folders with those names.
3. F1: add CI (`pnpm install --frozen-lockfile && pnpm test && pnpm lint:fixtures`).
4. F4: fix standalone `#123` / `#1234` / `#123456` flagged as hex colours in copy such as "Order #1234".
5. Merge `mac/fix-false-positives`, then cut `v0.1.1` (the new behaviour reaches consumers only after a tag).

## Findings

| # | Impact | Effort | Finding |
| --- | --- | --- | --- |
| F1 | High | S | No CI workflow; tests never run automatically |
| F2 | High | M | `.astro` skipped silently, exit 0 |
| F3 | High | M | Default ignore globs match nested source folders |
| F4 | Medium | S | Standalone `#123`-style text flagged as a colour |
| F5 | Medium | M | ESLint configs built at import time from `process.cwd()` |
| F6 | Medium | S | Config errors swallowed silently |
| F7 | Medium | S | Default allow glob `tenant*` too broad |
| F8 | Medium | M | Vue/Svelte/HTML scripts and `.scss/.less/.mdx` not linted, undocumented |
| F9 | Low | S | Unknown CLI flags ignored, no `--version`, `--format json` fails oddly |
| F10 | Low | M | Hard `dependencies` on eslint, stylelint, typescript (pinned `~6.0.3`) |
| F11 | Low | S | "Works with ESLint 9 and 10" is untested and no peer range declared |
| F12 | Low | M | Test gaps: exit code 2, astro-skipped path, bad config, mixed packages |
| F13 | Low | S | Docs vs reality: stale status date, missing DEPLOY.md, exit code 2 undocumented |
| F14 | Low | S | Symlinked files and directories silently skipped |

## Details

### F1 High, S: no CI
Evidence: no `.github/` directory in the tree (`ls -a`); `package.json:23-26` defines `test` and `lint:fixtures` but nothing runs them. Impact: a broken rule ships as a tag and breaks every consumer's CI at once. Fix: `.github/workflows/ci.yml` running `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm lint:fixtures`, `node bin/no-hardcode.js fixtures/bad; test $? -eq 1`. Per fleet default use `runs-on: [self-hosted, homelab]`. Not applied: runner choice is a decision. Check: push a branch, the workflow is green; break a rule on purpose, it goes red.

### F2 High, M: skipped `.astro` still exits 0
Evidence: `src/cli.js:88-94` prints a notice to stdout and continues when `astro-eslint-parser` is missing; `src/cli.js:159` then prints `ok` and returns 0. Also `src/shared/resolve.js:35-37` returns `null` on any import error, so a broken parser install produces the same misleading "install astro-eslint-parser" text. Impact: a project with `.astro` markup and no parser gets a green CI with the markup unchecked. Fix: write the notice to stderr; exit 1 unless `--allow-skip-astro` is passed (or only warn and add `--strict`); in `resolve.js` log the caught error message. Check: add a test with a temp project holding a `.astro` file and no parser, expect non-zero.

### F3 High, M: default ignores hide real folders
Evidence: `src/shared/config.js:17-20,23` (`**/build/**`, `**/dist/**`, `**/out/**`, `**/public/**`), applied by `src/cli.js:33` to every directory. `src/components/build/Card.tsx` or `src/features/out/Panel.tsx` is skipped without a message. README lists the defaults but not that they match at any depth. Impact: silent false negatives, the worst failure for a lint. Fix: anchor build output names to a package root (`dist/**`, `build/**`, `out/**`, `public/**` relative to the package root, which `lintProject` already knows) and keep `**/node_modules/**`, `**/.git/**`, `**/.next/**` deep. Check: fixture with `src/build/Bad.tsx` containing `#fff` must exit 1.

### F4 Medium, S: `#123` in copy is a colour
Evidence: `src/shared/colors.js:18`. The lookbehind excludes word characters and `#&/.-$@` but not whitespace, and 3, 4, 6 and 8 digit runs are all valid hex. `"Order #1234"`, `"Ticket #404"`, `"Invoice #123456"` match. README says `issue#123` is fine (glued), not the spaced form. Not fixed by `mac/fix-false-positives` (that diff only changes a comment in this file). Impact: false positives in UI copy push people to `eslint-disable`. Fix options: require a letter a-f in the digits when preceded by whitespace and followed by end of word, or skip when the string is clearly prose. This changes which strings fail, so it needs a decision. Check: RuleTester cases for `"Order #1234"` valid and `"#abc"` invalid.

### F5 Medium, M: configs built at import time
Evidence: `src/eslint/index.js:91-94` top-level `await resolveAstroParser()` and `createRecommended()` with `process.cwd()`. Importing the plugin walks `node_modules` and reads `package.json` of whatever directory ESLint was started in. Impact: in a monorepo started from the root, the root's `noHardcode` key is used for every package; editor integrations with another cwd lose `allow`/`ignore`. Fix: document `createRecommended({ cwd })` as the supported path and keep `configs.*` only as a convenience, or compute them lazily. Check: test running ESLint with cwd at a package subfolder.

### F6 Medium, S: config errors are swallowed
Evidence: `src/shared/config.js:56-58` (invalid `package.json` falls back to defaults without a message) and `:60` (`"allow": "src/x"` as a string becomes `[]`). Impact: a typo in `noHardcode` makes the project's `allow` list vanish; the result is stricter output with no explanation, or ignores that stop applying. Fix: warn on stderr with the key name and path. Check: unit test with a string `allow` expects a warning.

### F7 Medium, S: `tenant*` allow glob
Evidence: `src/shared/config.js:8` `**/tenant*.{css,ts,js,json}` exempts any file whose name starts with `tenant`, for example `tenant-switcher.ts`. Impact: a whole file is exempt from all rules. Fix: narrow to `tenant.*`, `tenants.*`, `tenant.tokens.*` or document it. Decision needed on which names fleet projects really use (unknown). Check: RuleTester/CLI fixture `tenant-switcher.ts` with `#fff` must fail.

### F8 Medium, M: file types not linted
Evidence: `src/cli.js:10-12,76-83`. `.vue`, `.svelte`, `.html` only go to stylelint (`<style>`), never to ESLint; `.scss`, `.less`, `.pcss`, `.mdx` are not picked up at all. README says "JS/TS/JSX/TSX/Astro" for ESLint rules but does not say Vue/Svelte scripts are out. Impact: unknown (depends on which fleet projects use Vue/Svelte; unknown). Fix: state the gap in README now; add `vue-eslint-parser`/`svelte-eslint-parser` support only if a consumer needs it. Check: grep consumers' extensions.

### F9 Low, S: flags
Evidence: `src/cli.js:46` treats any argument starting with `-` as ignored, so `--fix` or `--json` pass silently; `--format json` turns `json` into a path and exits 2 with "path not found: json". `bin/no-hardcode.js` has no `--version`. Fix: reject unknown flags with exit 2 and a usage line; add `--version`. Check: `no-hardcode --bogus` exits 2.

### F10 Low, M: dependency weight
Evidence: `package.json:44-52`. `eslint`, `stylelint`, `typescript` are hard dependencies, installed again in every consumer next to their own; `typescript ~6.0.3` can clash with consumers on newer TypeScript (impact unknown, not measured). Fix: measure install size in one consumer, then decide on peers for `eslint` and `typescript` while keeping the CLI self-contained. Check: `pnpm why typescript` in a consumer.

### F11 Low, S: unverified compatibility claim
Evidence: README "Works with ESLint 9 and 10 flat config"; no test runs ESLint 9 (`package.json:46` is `^10.15.0`), no `peerDependencies` for eslint. Fix: either add an ESLint 9 matrix job after F1 or soften the sentence. Check: CI job with `eslint@9`.

### F12 Low, M: tests worth adding
`test/cli.test.js` covers bad/good fixtures, single files and `--help` only. Add: exit code 2 for a missing path; `.astro` without parser (F2); nested `build/` folder (F3); invalid `package.json` and string `allow` (F6); two packages in one invocation (covered by the fix branch, keep it); a spaced `#1234` string (F4). `test/setup.js` is the right RuleTester base.

### F13 Low, S: docs against reality
- `CLAUDE.md` said "last commit 2026-11-15"; the last commit is 2026-12-20. Fixed on this branch.
- The task brief expects `DEPLOY.md`; none exists. Nothing is deployed (library); the runbook branch records this. Merge it.
- README does not document exit code 2 (`src/cli.js:67-68`) or that the `.astro` notice does not fail the run.
- The README Release section says `git push` without noting the fleet rule to check what is on the remote first.

### F14 Low, S: symlinks
Evidence: `src/cli.js:35` uses `Dirent.isFile()`, which is false for symbolic links. Impact: unknown (depends on consumer layouts). Fix: document, or `statSync` on symlinks. Check: fixture with a symlinked file.

## What is good and must stay

- Zero build, plain ESM, Node >= 22.5, pnpm only: nothing to break at release time.
- The CLI ignores the project's own ESLint/stylelint configs (`overrideConfigFile: true`, `src/cli.js:101-107`), so results are the same everywhere.
- Rules are small and each has RuleTester coverage (`test/no-*.test.js`); fixtures `good`/`bad` are checked through the real CLI.
- Token-aware arbitrary values (`isTokenOnlyValue`, `src/shared/tailwind.js:57-78`) avoid forcing people off `w-[var(--x)]`.
- Public repo with no private data; tags are immutable by policy.
- No secrets, tokens or env reads anywhere in `src/` or `bin/` (grep for `process.env`, `fetch`, `http` finds nothing in the files read).

## What I could not check

- Whether tests pass now: no `node_modules`, installs were forbidden. The merge-ready note claims 201 green tests on the fix branch; not reproduced.
- Which fleet projects consume which tag, and whether any of them hit F3, F4 or F7: unknown, no list in the repo.
- GitHub tag protection and repo settings: needs the GitHub UI or API.
- Authentication, authorisation, retries, observability, data migrations, root-path UI, live site: not applicable, there is no service, so no requests were made.
- Real install size and TypeScript clashes (F10): not measured.

## Fixes 2026-12-25

Checks run locally: `pnpm test` 140/140 green, `pnpm lint:fixtures` ok. No failing check before the change.

Fixed (59f2847):
- F3: `build`, `out`, `public` ignores anchored to the package root (and `apps/*`, `packages/*`); `src/**/build` is linted again; test and README added.
- F2 (partial): the skipped-`.astro` notice goes to stderr as a warning; resolve errors are now logged instead of swallowed. Exit code unchanged.
- F6: invalid `package.json` and non-array `allow`/`ignore` print a warning on stderr.
- F9: unknown flags exit 2 with usage; `--version` added; tests for exit code 2.
- F12 (partial): tests for exit 2, unknown flag, nested `build/`.
- F13: exit codes and the Vue/Svelte/scss/mdx gap documented in README and `--help`.
- F8: gap documented only (no new parser support).

Rejected: none, all findings were real. F5, F10, F11, F14 not changed (design or measurement needed, low impact).

Needs the owner:
- F1: CI workflow (runner choice, `self-hosted homelab` vs GitHub-hosted).
- F2: exit non-zero when `.astro` is skipped (changes CI results for consumers).
- F4: how to treat `#1234` in prose (changes which strings fail).
- F7: narrowing the `tenant*` allow glob (needs real file names from consumers).
- Release `v0.1.1` tag and merging the other branches.

## Second pass 2026-12-25

Checked: merged `origin/mac/offload-fix25-kt-no-hardcode-041551` (clean), reread the diff, ran `pnpm install --frozen-lockfile`, `pnpm test` (140/140 before, 143/143 after), `pnpm lint:fixtures` behaviour (bad exits 1, good exits 0). The "140/140 green" claim in "Fixes" is confirmed; no regressions or wrong facts found, nothing reverted.

- Corrected: README claim "Works with ESLint 9 and 10" was untested (F11); now says ESLint 10 tested, 9 not (e47df21).
- Finished (e47df21): tests for `apps/*/build` vs `apps/*/src/build` and the non-array `allow` warning (F12 partial).
- Built: `--format github` (`::error` annotations), from `docs/lab/ideas.md`, with tests and README (e47df21) (roadmap line added).
- Needs the owner: F1 CI runner, F2 non-zero exit for skipped `.astro`, F4 spaced `#1234`, F7 `tenant*` glob, F10 peers, F14 symlinks (unmeasured), tag `v0.1.1`.

## Third pass 2026-12-25

- Proved by running: merged `origin/mac/offload-pass2-kt-no-hardcode-050727` (clean); `pnpm install --frozen-lockfile`, `pnpm test` 143/143 before, 144/144 after; `fixtures/bad` exits 1, `fixtures/good` exits 0; `--version`, unknown flag (2), missing/unknown `--format` (2), missing path (2), empty project (0), file name with `,` and `:` in a github annotation all behave as documented (no defects found).
- Fixed: nothing broken found; the old test that expected `--format json` to be rejected was updated.
- Built: `--format json` (single JSON document with per-rule counts) with test, README and ideas.md updated (third-pass commit, see git log).
- Still unproven: ESLint 9 compatibility, GitHub rendering of annotations on a real PR, install weight (F10).
- Needs the owner: unchanged from the second pass (F1 CI, F2 exit code for skipped `.astro`, F4, F7, F10, F14, tag `v0.1.1`).

## Sixth pass 2026-12-25

Checks run: `pnpm install --frozen-lockfile`, `pnpm test` 229/229 before, 239/239 after; `fixtures/bad` exits 1, `fixtures/good --strict` exits 0. In a scratch copy with ESLint swapped: 9.39.5 and 9.30.0 238/238, 9.29.0 219/238 (all failures are `Unexpected key "basePath"`).

- F14 fixed: CLI follows symlinks, each real file once, no loop on a link to an ancestor, broken links warn (`test/cli-symlinks.test.js`).
- F5 fixed for the supported path: `cwd` scopes the config with `basePath`; `test/eslint-monorepo.test.js` fails 3/3 on the previous code and passes after. `configs.*` remain built at import from `process.cwd()`, documented.
- F11 closed: ESLint 9 job in the CI matrix, README states tested versions and the 9.30 floor for `cwd`.
- Not verified: the CI matrix on GitHub (no push to main or PR from here); editors (VS Code ESLint) with the monorepo config.
- Needs the owner: F4, F7, F10, `--strict` default, tag `v0.1.1`. Note: a consumer on ESLint 9.0 to 9.29 that already passes `cwd` would now get a config error (unknown if any exists).
