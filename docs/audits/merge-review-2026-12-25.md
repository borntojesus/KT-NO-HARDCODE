# Merge review 2026-12-25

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
