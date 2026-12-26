# Runbook: KT-NO-HARDCODE

Sources: this repo (`package.json`, `README.md`, `CLAUDE.md`, `src/`, `test/`), read 2026-12-25. Anything not found in the repo is marked unknown.

## What it is and how it runs

A library plus CLI, not a service. No server, no port, no database, no secrets.

- ESLint plugin (`no-hardcode/eslint`), stylelint config (`no-hardcode/stylelint`), CLI `no-hardcode` (`bin/no-hardcode.js`, `src/cli.js`).
- Plain ESM JS, no build step. Node >= 22.5, pnpm 11 only (`packageManager: pnpm@11.5.2`).
- Runs inside the consumer's CI or locally: `pnpm exec no-hardcode [paths]`. Exit 0 = clean, 1 = problems found, 2 = usage error (unknown flag or `--format`) or path not found (`src/cli.js`). `--format github|json` and `--version` exist.
- Config: `"noHardcode": { "allow": [...], "ignore": [...] }` in the nearest `package.json` of the linted project. Lists are merged after the defaults in `src/shared/config.js`; broken JSON or a non-array `allow`/`ignore` falls back to defaults with a warning on stderr. Each linted file uses its nearest `package.json` (a nested package found while walking, or named next to a path of an enclosing package, adds its globs to those of the packages above it), and a file reached by overlapping paths is linted once. A named path that a default or project glob excludes prints `note: <path> not checked: matches ... glob "..."` on stderr (exit code unchanged), and a named file of an unlinted type (`.md`) gets the same note. A run that checks nothing without such a note warns `no files to check in <paths>`; both keep exit code 0, so "0 file(s) checked" is never silent.

## Where it is deployed

Nothing is deployed. It is consumed as a git dependency: `pnpm add -D "no-hardcode@github:borntojesus/KT-NO-HARDCODE#vX.Y.Z"` (repo `github.com/borntojesus/KT-NO-HARDCODE`, public on purpose per CLAUDE.md). Not published to npm (no publish config in the repo; unknown otherwise). CI: `.github/workflows/ci.yml` runs `pnpm test` and the two fixture checks (not yet seen running on GitHub at time of writing). Which consumers pin which tag: unknown, not recorded here.

## Health check

```sh
pnpm install
pnpm test
node bin/no-hardcode.js fixtures/good   # must exit 0
node bin/no-hardcode.js fixtures/bad    # must exit 1
```

`pnpm test` = `node --test "test/*.test.js"`. The `shared-*` tests need no installed dependencies; the rest need `pnpm install`.

## How to tell it is broken

- Consumer CI fails with a parse error or crash instead of a rule message: CLI reports `parse-error` rule ids for fatal ESLint messages.
- `fixtures/good` exits 1 (false positive) or `fixtures/bad` exits 0 (rule stopped firing).
- `.astro` files skipped: the CLI prints a warning on stderr when `astro-eslint-parser` is not installed in the project or fails to load, and names the case (not installed, fails to load, no `parseForESLint`) so the fix is clear; only `<style>` blocks are checked then. With `--strict` the run exits 1 instead.
- A suddenly noisy consumer after a tag bump: the consumer is pinned to a tag, check what changed between tags.

## How to restore

- Consumer side: pin the previous tag in its `package.json`, reinstall.
- Here: `git revert` the bad commit and cut a new tag. Never move or re-point an existing tag (CLAUDE.md): consumers pin by tag.
- Release: bump `version`, commit, `git tag vX.Y.Z`, push the tag.
- No data to restore.

## Known traps (from CLAUDE.md)

- stylelint resolves relative `ignoreFiles` against the config file's dir (inside `node_modules`), so default and project globs are joined to the project root (a bare `/**/tokens/**` would also match folders above the project).
- `customSyntax` is passed as the imported `postcss-html` module, not a string.
- `astro-eslint-parser` only has an `import` export: use `src/shared/resolve.js`, not `require.resolve`.
- `typescript` is pinned `~6.0` because `typescript-eslint` 8 supports TypeScript < 6.1.
- Object keys are checked on purpose (clsx/cn/class:list keys are class strings).
- In `.astro` an inline `style="color:#fff"` is reported twice by the CLI (harmless).
- `configs.recommended`/`configs.astro` read the `package.json` nearest to `process.cwd()` at import; monorepos use `createRecommended({ cwd })`, which sets ESLint `basePath` to that package.
- Symlinks are followed with a real-path guard (no loops, no double reports); broken links warn on stderr.
- `build`, `out` and `public` are ignored only at the package root and in `apps/*`, `packages/*`; deeper folders with those names are linted.

## Related services

None referenced in the repo. Consumers are fleet projects installing it via git dependency; the list is unknown.
