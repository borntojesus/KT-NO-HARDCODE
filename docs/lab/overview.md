# KT-NO-HARDCODE: overview

**What:** a shared lint that fails the build when a component contains a colour literal, an arbitrary Tailwind value or a raw font family. Delivered as an ESLint plugin, a stylelint config and a CLI (`no-hardcode`). Source: `README.md`, `package.json`.

**For whom:** fleet projects that use design tokens (Next/Astro/Tailwind). Which projects consume it today is unknown (not recorded in the repo).

**State (2026-12-25):** version 0.1.0, 4 commits on `main`, not on npm, consumed as a git dependency by tag. No CI. Three unmerged branches exist (false-positive fixes, runbook and tests, a merge-ready note). See `docs/audits/deep-audit-2026-12-25.md`.

**Links:** repo `github.com/borntojesus/KT-NO-HARDCODE` (public on purpose). Related fleet pieces: design-token work under `KT-DESIGN-BRAIN` (assumption: it holds the token rules this lint enforces; not verified from this repo). Web Lab page: none found, `lab.yaml` absent here.

**Assumptions are marked "Assumption" in the other lab pages.**
