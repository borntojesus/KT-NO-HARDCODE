# Pains

| Pain | Current workaround | How this solves it |
| --- | --- | --- |
| A literal like `bg-[#0d8275]` ships and the theme cannot change it | Manual review, grep | `no-color-literal` / `no-arbitrary-tailwind` fail CI with file:line |
| Each repo configures its own lint, drifts | Copy-pasted ESLint rules (assumption) | One package, same result everywhere (CLI ignores project configs) |
| Token files must hold literals | Per-file disables | `allow` / `ignore` in `package.json`, default token globs |
| Lint is too strict on valid token maths | Disable comments | `isTokenOnlyValue` accepts `var()`, `calc`, `clamp` |

Open pains of the tool itself (from the audit): false positives on `#1234` in copy (F4), the broad `tenant*` allow glob (F7). Fixed since: CI (F1), skipped `.astro` (F2, opt-in `--strict`), deep ignores (F3), monorepo configs (F5), symlinks (F14).
