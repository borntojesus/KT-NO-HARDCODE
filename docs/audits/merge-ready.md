# Merge ready: `mac/offload-r11-kt-no-hardcode-084204` (2026-12-26)

Base: `origin/mac/offload-verify10-kt-no-hardcode-072247` (17c65a0). `origin/main` (ac8dc51) is already an
ancestor, so merging it was a no-op ("Already up to date"), no conflicts.

## What this branch adds over `main`

- 14cdfd7 `fix(cli)`: a symlink under an allowed or ignored path no longer hides its real target from the lint.
  On `main` (ac8dc51) `src/a.tokens.ts -> components/Bad.tsx` gave "ok, 0 file(s) checked", exit 0, while
  `Bad.tsx` held `#ff0000`. Three tests in `test/cli-symlinks.test.js` cover it.
- 17c65a0 `docs(audit)`: third merge review in `docs/audits/merge-review-2026-12-25.md`.
- 86c6241 `refactor(eslint)`: removed the unused `isTokenFontFamily` re-export from
  `src/eslint/rules/no-raw-font-family.js` (left over from moving it to `src/shared/fonts.js`; not reachable through
  the package `exports` map, not imported anywhere).
- This file.

## What changes for the user

- CLI runs that used to pass because a symlink shadowed a real file can now fail with real findings. That is the fix
  working, not a regression.
- No API, flag, config key or exit-code change beyond that.

## Checks run on this branch (2026-12-26)

- `pnpm install --frozen-lockfile`: ok.
- `pnpm test`: 242/242 pass.
- `node --check` on every tracked `src/`, `bin/`, `test/` file: clean.
- `node bin/no-hardcode.js fixtures/bad`: exit 1. `pnpm run lint:fixtures` (`--strict fixtures/good`): exit 0.
- No type check, lint script or build step exist (plain ESM JS, no build), so none were run.

## Cleanup considered and not done

- `eslint-plugin-astro` devDependency is not imported by code or tests, but it is a declared optional peer and
  pnpm 11 installs peers anyway: removing it only changed lockfile versions, so it stays.
- Internal `export`s used only inside their module (for example `SKIP_ATTRIBUTES`) were left; harmless.
- Docs: `docs/runbook.md` and the CLAUDE.md gotchas overlap on purpose (operator vs agent audience); the two audit
  files are distinct reports. Nothing duplicated was removed.

## Risks

- From the earlier feat10 work already on `main`: `createRecommended({ cwd })` / `createAstroConfig({ cwd })` need
  ESLint 9.30+ (`basePath`) and only match files inside that package. Monorepos need one entry per package.
- A directory reachable through many symlinks is walked once per path (files are still checked once); slower on big
  link farms.
- The GitHub Actions matrix (ESLint 10 and 9) has not run on GitHub from this branch.

## Owner actions

1. Merge this branch into `main` (it contains everything in `main` plus the fix).
2. Bump `version` (0.1.1, or 0.2.0 because `cwd` changed meaning), commit, `git tag vX.Y.Z`, push the tag.
   Consumers pin by tag, so nothing changes for them until they bump.

## Rollback

- Before tagging: `git revert` the merge commit on `main`.
- After tagging: consumers pin back to the previous tag in `package.json`
  (`no-hardcode@github:borntojesus/KT-NO-HARDCODE#<old tag>`). Never move or delete a tag.
