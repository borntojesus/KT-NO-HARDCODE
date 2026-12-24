# Audience

| Segment | Evidence | Status |
| --- | --- | --- |
| Fleet developers and agents writing UI (Dmytro, offload runs) | CLAUDE.md: "Shared lint for the fleet", consumed by CI | Evidence |
| Client projects themed per tenant (tenant palette files are allowed by default: `src/shared/config.js:5-11`) | Default allow list names tenant files | Evidence of intent; which clients: unknown |
| Teams on Tailwind v4 with a token file (`@theme`) | README handles `bg-(--x)`, `@apply`, `@theme` | Evidence in code |
| Outside open-source users | Repo is public, but not on npm and has no stars/usage data checked | Assumption: near zero today |

Not served: Vue/Svelte script code, SCSS/Less projects (audit F8).
