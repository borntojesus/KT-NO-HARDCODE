# Merge review 2026-12-25

## Ninth review: `origin/mac/offload-r16-kt-no-hardcode-164011` (1785743)

Independent review on `mac/offload-vr16-kt-no-hardcode-164642` (2026-12-26). Focus: the last unit of work,
b59a7e6 (report column inside a string), 2346b1c (quote the whole colour call) and 1785743 (per-rule and suppressed
counts). Most of the author's claims hold. Reports in `.tsx` and `.astro` point at the class or literal. That
covers quoted, unquoted and template `class`, `class:list` object keys and inline `style`. Escapes (`\u0020`,
`&amp;`, a line continuation) fall back to the string start. The text and JSON summaries count our disable comments
and ignore other rules' comments. Exit codes are unchanged. Two defects in 2346b1c are fixed on this branch.

### Defects fixed here

1. **Distinct long colour calls merged into one finding** (2346b1c). `no-color-literal` deduped hits by message
   text, and the text is cut at 48 characters. So two different calls in one string that share the first 45
   characters produced one report, and the second hardcoded colour was never shown. Fix: dedupe by the full source
   span. Test: `test/report-location.test.js` (two `rgba(...)` calls, two findings with their columns).
2. **Quadratic paren scan** (2346b1c). `callEnd` scanned to the end of the string for every colour call. A string of
   N unclosed calls took O(N²): 20000 × `rgb(` took 1 s, 50000 took several seconds. Fix: one stack pass
   (`closingParens`) gives the same pairing in linear time. Tests in `test/shared-colors.test.js`: nested/unclosed
   pairing stays the same, and 50000 unclosed calls finish under 1 s.

Both new tests fail on 1785743 and pass with the fix.

### Verdict

MERGE: yes, with the fixes from this branch. Without them: no, because 2346b1c silently drops a real finding when
two long calls share a prefix.

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 293/293 on 1785743, 296/296 with the fixes.
- `node --check` on every `src/`, `bin/` and `test/` file: clean. No type check, lint script or build exist (plain ESM).
- `--strict fixtures/good` exits 0, `fixtures/bad` exits 1. `git merge-tree` against `origin/main`: clean.
  1785743 contains `mac/offload-vr15-kt-no-hardcode-150448`.
- By hand, RuleTester with `astro-eslint-parser`: columns for `class="..."`, `class=flex-[2px]`, ``class={`...`}``,
  `class:list` keys, `style="color: #fff"`, and the `&amp;` fallback are all correct.

### Nits (not blocking)

- Suppressed stylelint findings come from `r._postcssResult.stylelint.disabledWarnings`, a private field. If a
  stylelint major drops it, the count silently becomes 0 (no crash). `test/cli-counts.test.js` would catch that.
- `<!-- stylelint-disable-next-line -->` before an inline `style` in `.astro` does not suppress the finding. This
  is a stylelint/postcss-html limitation that existed before this branch.
- Two distinct colour calls in one string are now two findings; before 2346b1c they were one `rgb()`. Counts on
  consumers may rise a little.

### Not verified

- CI on GitHub (not rerun). Windows. A real consumer run comparing `suppressed` with a grep of disable comments.

### Merge order

1. `mac/offload-vr16-kt-no-hardcode-164642` into `main` (contains r16 1785743, vr15 and all earlier branches).
   Do not merge older branches separately.
2. Bump `version` (0.2.0 suggested), tag, push the tag. The owner does this; a tag is never moved.

## Eighth review: `origin/mac/offload-r15-kt-no-hardcode-150003` (505fa08)

Independent review on `mac/offload-vr15-kt-no-hardcode-150448` (2026-12-26). Focus: the last unit of work,
5aa07fb (`test/cli-source-errors.test.js`) and 505fa08 (`test/consumer-configs.test.js`). Only test files changed.
The author's claims hold: an unparseable JS/TS or CSS file fails the run (`parse-error` / `CssSyntaxError`, exit 1),
our own disable comments work while comments about other plugins do not produce findings, and the README consumer
setup (`eslint.config.mjs` with `configs.recommended`, `.stylelintrc.json` extending `no-hardcode/stylelint`)
respects `noHardcode.allow` and the default token folders.

### Verdict

MERGE: yes. No code defects found, so no code changed on this branch; only this document was updated.

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 277/277 on 505fa08.
- `node --check` on every `src/`, `bin/` and `test/` file: clean. No type check, lint script or build exist (plain ESM).
- `--strict fixtures/good` exits 0, `fixtures/bad` exits 1. `git merge-tree` against `origin/main`: clean.
  505fa08 contains `mac/offload-vr14-kt-no-hardcode-130835` (with the 5817354 fix).
- Mutation check, so the new tests are not vacuous (each change turned exactly one test red, then reverted):
  removing `noHardcode.allow` from the consumer, moving the token file out of `tokens/`, dropping our
  `eslint-disable-next-line`, and making the broken CSS valid.
- By hand in a temporary project: parse errors in `.mjs`, `.cjs`, a BOM-prefixed `.ts`, and an unclosed rule in an
  `.html` `<style>` block are all reported and fail the run. A broken `.scss` file and a broken Vue `<template>` are
  not reported, which matches the README (`.scss` is not linted, Vue gets only `<style>` checked).

### Nits (not blocking)

- The consumer test links the repo into `node_modules` with a symlink, so it would need a junction or admin rights
  on Windows. CI is Linux.
- The stylelint consumer test reads JSON from `stderr || stdout`, which tolerates either stream across stylelint majors.

### Not verified

- CI on GitHub (not rerun). Windows. A broken `.astro` frontmatter with the parser installed (the parser is not
  installed in the temporary project, so the CLI skipped the script and said so).

### Merge order

1. `mac/offload-vr15-kt-no-hardcode-150448` into `main` (contains r15 505fa08, vr14, r14 and all earlier branches).
   Do not merge older branches separately.
2. Bump `version` (0.2.0 suggested, as in the seventh review), tag, push the tag. The owner does this; a tag is never moved.

## Seventh review: `origin/mac/offload-r14-kt-no-hardcode-130549` (67ba6c3)

Independent review on `mac/offload-vr14-kt-no-hardcode-130835` (2026-12-26). Focus: the last unit of work,
67ba6c3 (first-run hints on stderr: token-file `allow` entry plus one fix line). The author's claims hold: hints go
to stderr only in `--format text`, stdout and exit codes are unchanged, the path is relative to the nearest
`package.json`, and the suggested entry makes the rerun pass (also for Next.js paths `[locale]`, `(site)`, `{a}`,
`a!b`, `x*y`, checked by hand).

### Verdict

MERGE: yes, with the fix from this branch (5817354). Without it: no, because the hint can tell a user to allow a
file that has a real finding.

### Defects found and fixed

- The token-file check looked only at whether the finding's line starts with `--name:`. A line such as
  `--gap: #fff; color: #000;` passed, so a stylesheet with a plain `color: #000` was called a token file and the
  hint said to allow it, hiding that finding. Fix: the file is parsed with postcss and each finding must sit inside a
  custom property declaration (start to end), which also covers a value on the next line (`--x:\n  #fff;`).
  Test: "does not call a line with a custom property and a plain declaration a token file", fails on 67ba6c3.
- The allow entry was printed as `"${path}"`, so a file name with `"` or `\` gave invalid JSON. Fix:
  `JSON.stringify`. Test: "hints a multi-line custom property and prints valid JSON for an odd file name", fails on 67ba6c3.

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 268/268 on 67ba6c3, 270/270 with the fix.
- `node --check` on every `src/`, `bin/` and `test/` file: clean. No type check, lint script or build exist (plain ESM).
- `fixtures/bad` exits 1 (one hint line on stderr, findings on stdout), `--strict fixtures/good` exits 0.
  `git merge-tree` against `origin/main`: clean.
- By hand: run from a subdirectory (`cd src/sub && no-hardcode .`) prints `allow it in ../../package.json` with the
  entry relative to the package root, which is right.

### Nits (not blocking)

- The hint prints a whole `"noHardcode": { "allow": [...] }` object; a project that already has `allow` must add the
  entry, not replace the key. The README wording is clear enough.
- Only `.css` files get the token-file hint; `.astro`/`.vue` `<style>` blocks with `:root` tokens do not.

### Not verified

- Windows paths in the hint. CI on GitHub (not rerun).

### Merge order

1. `mac/offload-vr14-kt-no-hardcode-130835` into `main` (contains r14 67ba6c3, vr13, r13 and all earlier branches).
   Do not merge r14 alone.
2. Bump `version` (0.2.0 suggested: new stderr output, JSON `skipped` key, changed `cwd` meaning), tag, push the tag.
   The owner does this; a tag is never moved.

## Sixth review: `origin/mac/offload-r13-kt-no-hardcode-115036` (70f8592)

Independent review on `mac/offload-vr13-kt-no-hardcode-115540` (2026-12-26). Focus: the last unit of work,
a5fa385 (stylelint default token globs anchored to the project root) and 70f8592 (nested package `noHardcode`
from a monorepo root, one report per file across packages). Both author claims hold: the `tokens/app` and
nested `allow` cases reproduce on main and are fixed.

### Verdict

MERGE: yes, with the two fixes from this branch. Without them: no, because a5fa385 makes the shareable stylelint
config lint token files in any project whose path contains a glob character, and 70f8592 lets a second named
path undo the root's `ignore`.

### Defects found and fixed

- a5fa385 joined the raw project root into every `ignoreFiles` glob. A checkout at `.../my[app] (old)/` turned
  the root into a glob class and group, so `src/tokens/t.css` and user `allow` files were linted by stylelint
  (`color-no-hex`) when the config is used directly (`extends: "no-hardcode/stylelint"`). Main ignored them.
  The CLI was not affected (it filters first). Backslash escaping does not work: stylelint turns `\` into `/`
  before micromatch. Fix: metacharacters in the root are escaped as one-character classes (`[(]`).
  Test: "skips token files of a project whose path has glob characters", fails on 70f8592.
- 70f8592 gave each named target only its own package chain. With root `ignore: ["packages/*/src/gen/*.ts"]`,
  `no-hardcode .` skipped `out.ts`, but `no-hardcode . packages/ui` (and the reverse order) linted and reported
  it. Fix: a target also gets the globs of every other named target's package that contains it, and the "not
  checked" note looks at that whole chain. Named alone, a nested package still uses only its own `package.json`.
  Test: "applies the root's ignore globs when the root and a nested package are both named, in any order".

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 261/261 on 70f8592, 263/263 with the fixes.
- `node --check` on every `src/` and `bin/` file: clean. No type check, lint script or build exist (plain ESM).
- `fixtures/bad` exits 1, `--strict fixtures/good` exits 0. `git merge-tree` against `origin/main`: clean.
- By hand: nested `allow` for CSS plus nested `tokens/` from the root (only `b.css` reported); broken nested
  `package.json` falls back to defaults with a warning.

### Not verified

- Windows paths for the escaped stylelint globs. CI on GitHub (not rerun).
- Editors that load the stylelint config with an unrelated `process.cwd()` now anchor the defaults there, not
  anywhere. With cwd `/` it is the same as before; other cwds were not tried.
- Nits, pre-existing: a broken nested `package.json` warns twice (CLI and ESLint config each read it). A symlinked
  directory into another package is linted with the linking package's globs.

### Merge order

1. This branch (`mac/offload-vr13-kt-no-hardcode-115540`) into `main`. It contains r13 and everything reviewed
   before it, so `mac/offload-r13-...` and `mac/offload-vr12-...` must not be merged separately.
2. Bump `version` to 0.1.1, tag `v0.1.1`, push the tag. The owner does this, and a tag is never moved.

## Fifth review: `origin/mac/offload-r12-kt-no-hardcode-103928` (7010647)

Independent review on `mac/offload-vr12-kt-no-hardcode-104655` (2026-12-26). Focus: the last unit of work,
676a323 (note naming the glob that excluded a named path), 2d1e95b (astro parser missing / broken / invalid
in warnings) and 7010647 (empty-run warning, note for unlinted file types). Exit codes unchanged, as claimed.

### Verdict

MERGE: yes, with the fix from this branch. Without it: no, because 676a323 can tell a user that a directory
was "not checked" while the same run lints it and reports problems in it.

### Defect found and fixed

- 676a323 matched a named directory as `<rel>/` against the globs and printed the note on any match. A glob can
  match the directory path without matching the files below it, and a named directory is walked anyway. With
  default config, `no-hardcode src/theme/tokens-v2` printed `not checked: matches default allow (token files)
  glob "**/theme/tokens*"` and then reported `a.css: Disallowed hex color` with exit 1. Same with a user ignore
  glob like `**/legacy/`.
- Fix: directory notes are decided after all walks, and only printed when nothing below the directory (by found
  path or real path) was collected. Naming a directory twice (`src src/theme/tokens-v2`) does not produce a false
  note either. File notes were already exact (same globs as `addFile`).
- Test: "does not say a directory is skipped when its files are still linted". Fails on 7010647, passes now.

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 255/255 on 7010647, 256/256 with the fix.
- `node --check` on every `src/`, `bin/`, `test/` file: clean. No type check, lint script or build exist.
- `fixtures/bad` exits 1, `--strict fixtures/good` exits 0. `git merge-tree` against `origin/main`: clean.
- By hand: named token dir gets the note and exit 0; `README.md` gets the "`.md` files are not linted" note; an
  empty dir gets the `no files to check` warning; JSON stdout stays parseable with notes on stderr.

### Not verified

- CI on GitHub and ESLint 9 (not rerun). The `broken` and `invalid` astro parser cases only through the
  author's tests, not with a real broken install.
- Pre-existing, not changed here: a directory glob such as `**/legacy/` skips the folder when its parent is
  walked, but not when the folder itself is named. Whether a named folder should obey it is an owner call.
- The empty-run warning lists all targets, also the ones that were explained by a note. Cosmetic.

### Merge order

1. This branch (`mac/offload-vr12-kt-no-hardcode-104655`) into `main`. It contains r12, the r11 fix from
   vr11 (b90fca9) and everything before it, so `mac/offload-r12-...` and `mac/offload-vr11-...` must not be
   merged separately.
2. Bump `version` to 0.1.1, tag `v0.1.1`, push the tag. The owner does this, and a tag is never moved.

## Fourth review: `origin/mac/offload-r11-kt-no-hardcode-084204` (c1e046c)

Independent review on `mac/offload-vr11-kt-no-hardcode-084505` (2026-12-26). Focus: the last unit of work
over `origin/main`: 14cdfd7 (excluded symlinks no longer hide targets), 86c6241 (drop `isTokenFontFamily`
re-export), 17c65a0 and c1e046c (docs).

### Verdict

MERGE: yes, with the fix from this branch. Without it: no, because 14cdfd7 made the walk exponential.

### Defect found and fixed

- 14cdfd7 replaced the global "directory already walked" guard with a per-branch ancestor set. That fixed
  the hidden-target bug, but now every distinct path to a directory is walked. A ladder of directory links
  (each `dN` has `a` and `b` linking to `dN+1`) took 4.3 s at depth 12, 10.7 s at 14, 50 s at 16, and depth 18
  did not finish; on `main` the same tree is linear. Repos with link farms would hang CI.
- Fix: `project.covered` remembers real directories whose walk excluded nothing, and those are not walked
  again (every real file below them is already claimed). An entry excluded by a `**/...` glob that matches its
  bare name (`dist/`, `node_modules/`, `*.tokens.ts`) is excluded under every path, so it does not mark the
  directory incomplete; without that rule a `dist/` in each level brought the blow-up back (47.9 s at depth 16).
  Depth 16 now takes 0.3 s; the three hidden-target tests from 14cdfd7 still pass.
- Test: "a ladder of directory links is walked once per real directory" (depth 20 with `dist/` and
  `a.tokens.ts` in every level, 30 s timeout). It fails on c1e046c and on the first half of the fix, passes now.

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 242/242 on c1e046c, 243/243 with the fix.
- `node --check` on every `src/`, `bin/`, `test/` file: clean. No type check, lint script or build exist.
- `fixtures/bad` exits 1, `--strict fixtures/good` exits 0.
- `src/brand/tokens -> ../components` with the bad file one level deeper (`components/ui/Bad.tsx`): reported.
- 86c6241: nothing imports `isTokenFontFamily` from the rule file and the rule file is not in `exports`;
  `./stylelint-plugin` still re-exports it. Safe.

### Not verified

- CI on GitHub and ESLint 9 (not rerun on this branch). Editors.
- Directories reached through several paths where a path-dependent glob (`{build,out,public}/**`, a user
  glob without a leading `**/`) drops something are still walked once per path. That needs both a link farm
  and such a glob inside it; no realistic layout was found, but it is not bounded.

### Merge order

1. `mac/offload-vr11-kt-no-hardcode-084505` into `main` (contains r11 c1e046c plus this fix). Do not merge r11 alone.
2. Bump `version` and tag (owner; never move a tag).

## Third review: `origin/mac/offload-feat10-kt-no-hardcode-232211` (ac8dc51)

Independent review on `mac/offload-verify10-kt-no-hardcode-072247` (2026-12-26). Focus: the last unit of
work, 1d1a17b (symlinks, F14), 18d9015 (`createRecommended({ cwd })` basePath, F5), ac8dc51 (ESLint 9 CI job, F11).
Everything before 2a5e49e was covered by the second review below.

### Verdict

MERGE: yes, with fix 14cdfd7 from this branch. Without it: no, because 1d1a17b let a symlink hide a real
hardcoded colour (a false "ok").

### Defect found and fixed

- Symlink dedup ran before the `allow`/`ignore` filter, and the directory loop guard was global. A link
  under an allowed path that is walked first claimed the real file or directory, then was dropped as
  allowed, so the target was never linted. Reproduced: `src/a.tokens.ts -> components/Bad.tsx` and
  `src/brand/tokens -> ../components` both gave "ok, 0 file(s) checked", exit 0, with `#ff0000` in
  `Bad.tsx`. Same with a file link under a user `ignore` glob.
- Fix (14cdfd7): excluded paths are dropped before they claim a real path; the loop guard only tracks the
  ancestors of the current branch. Three tests in `test/cli-symlinks.test.js`: fail 3/3 on ac8dc51, pass after.

### Checked by running

- `pnpm install --frozen-lockfile`, `pnpm test`: 239/239 on ac8dc51, 242/242 with the fix.
- `node --check` on all `src/`, `bin/`, `test/` files: clean. No type check, lint script or build exist (plain ESM JS).
- `fixtures/bad` exits 1, `pnpm run lint:fixtures` (`--strict fixtures/good`) exits 0.
- ESLint 9 in a scratch copy (`pnpm add eslint@^9.30`, resolved 9.39.5): 242/242, `fixtures/bad` exits 1.
- Break attempts that held: mutual directory links `a/lb -> ../b`, `b/la -> ../a` terminate (1 file, 0.4 s);
  loops to an ancestor, broken links, and the monorepo `basePath` tests behave as the author said.

### Not verified

- The CI matrix on GitHub (nothing pushed to main, no PR). ESLint 9.0 to 9.29 not rerun here.
- Editors (VS Code ESLint) with the per-package `cwd` config.
- Pathological symlink graphs: a directory reachable through many links is now walked once per path
  (files are still checked once), which costs time on big link farms.

### Risks for consumers

- `createRecommended({ cwd })` / `createAstroConfig({ cwd })` now need ESLint 9.30+ (`basePath`), and files
  outside that package are no longer matched by that entry. Anyone who relied on one `cwd` entry for the whole repo must add one entry per package.
- The CI job mutates `package.json`/lockfile with `pnpm add` on the ESLint 9 leg; harmless on a runner, never commit from it.

### Merge order

1. `mac/offload-verify10-kt-no-hardcode-072247` into `main` (it contains feat10 ac8dc51 plus fix 14cdfd7, and
   all earlier branches: feat8, verify8, feat5, check4, pass3, `fix-false-positives`, runbook). Do not merge
   feat10 alone.
2. Bump `version` to 0.1.1 (or 0.2.0, since `cwd` changed meaning), tag, push the tag. The owner does this; tags are never moved.

## Second review: `origin/mac/offload-feat8-kt-no-hardcode-150415` (fe4eaac)

Independent review on `mac/offload-verify8-kt-no-hardcode-155835`. Focus: the last unit of work,
fe4eaac `--strict`, plus a sanity pass over de17a45 (step 1 merge) and 500d651 (step 8 merge).
The base, `mac/offload-feat5-kt-no-hardcode-073244` (909f97b), already contains the earlier reviewed work.

### Verdict

MERGE: yes. No defect was found in `--strict` or the JSON `skipped` field. I added two
regression tests and no production code changed.

### Checked by running

- `pnpm install --frozen-lockfile`, then `pnpm test`: 227/227 on fe4eaac, 229/229 with the two new tests.
- `node --check` on every `src/`, `bin/` and `test/` file: clean. The repo has no type check, no
  lint script and no build step (plain ESM JS), so none of those ran.
- `pnpm run lint:fixtures` (now `--strict fixtures/good`, which has `Hero.astro` and the parser installed): exit 0.
  `--strict fixtures/bad`: exit 1.
- Manual break attempts in temporary projects:
  - An `.astro` file under `noHardcode.allow` with `--strict` is not counted as skipped (exit 0).
  - A parser that is installed but throws on import counts as skipped, so `--strict` exits 1. Now covered by a test.
  - Several packages at once with JSON output: `skipped` adds up across packages and the exit is 1. stdout stays valid JSON because the reason goes to stderr.
  - `--strict --format github`: one `::error title=no-hardcode --strict::` line, exit 1.
  - Problems plus skipped files: the problem list and summary print, exit 1.
  - `--format --strict` is rejected as an unknown format with exit 2. Now covered by a test.

### Nits (not blocking)

- When the parser is installed but fails to load, the `--strict` hint still says "install
  astro-eslint-parser". The `cannot load ...` line just before it gives the real reason.
- The CI step "Bad fixtures must fail" does not pass `--strict`. That does not matter, because the bad fixture already fails on its findings.
- Naming an allowed file directly is skipped silently ("0 file(s) checked", exit 0). This predates the branch.

### Risks for consumers

- With `--format json`, the output now has a `skipped` key. Consumers that check the exact JSON shape will notice the new key; added keys are normally safe.
- `--strict` is opt-in, so the default exit codes stay the same. Whether to make it the default is still the owner's decision (F2).
- The earlier risks from the first review still apply: nested `public/`, `build/` and `out/` folders are now linted, and the `.astro` warning goes to stderr.

### Merge order

1. `mac/offload-feat8-kt-no-hardcode-150415` (fe4eaac) into `main`. It already contains feat5, check4, pass3,
   `fix-false-positives` and the runbook branch, so those must not be merged separately.
2. Optionally `mac/offload-verify8-kt-no-hardcode-155835` on top (two tests and this document).
3. Bump `version` to 0.1.1, tag `v0.1.1`, push the tag. The owner does this, and a tag is never moved.

## First review: `origin/mac/offload-pass3-kt-no-hardcode-060007`

Merged with `origin/main` at the time, no conflicts. Verdict MERGE: yes, no code changed.
`pnpm test` 144/144. Risks noted: nested `public/`, `build/` and `out/` folders are now linted, the `.astro` parser
notice moved to stderr, and the README wording on ESLint 9 changed.
