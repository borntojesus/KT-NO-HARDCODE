# no-hardcode

No hardcode, checked by the machine. Components use semantic token roles only:
colours, spacing, radii, type sizes and font families come from design tokens,
never from literals typed into a component. This package is the shared lint for
that rule: an ESLint plugin, a stylelint config and a CLI for CI.

## Why

A component that says `bg-[#0d8275]` or `fontFamily: "Inter"` cannot be
re-themed, cannot follow a tenant palette and drifts from the design system the
day it is written. If tokens are the only source of values, swapping a theme or
a design system is a token-file change, not a hunt through components.

## What it forbids

| Rule | Where | Fails on |
| --- | --- | --- |
| `no-hardcode/no-color-literal` | JS/TS/JSX/TSX/Astro strings and template literals | hex (`#fff`, `#0d8275`, `#rrggbbaa`), `rgb() rgba() hsl() hsla() oklch() oklab() lab() lch() hwb() color()` in classNames, style objects, SVG `fill`/`stroke`, chart colour props, RN `StyleSheet.create` |
| `no-hardcode/no-arbitrary-tailwind` | same | arbitrary values `bg-[#123456]`, `p-[13px]`, `rounded-[6px]`, `text-[14px]`, `font-['Inter']`, `w-[37rem]`, arbitrary properties `[mask-type:luminance]` |
| `no-hardcode/no-raw-font-family` | same | `fontFamily: "Inter"`, `<text fontFamily="Inter">`, `font-family: Inter` inside CSS-in-JS strings |
| `color-no-hex`, `function-disallowed-list`, `color-named: never` | CSS and `<style>` in `.astro` `.vue` `.html` `.svelte` | hex, colour functions, named colours (`red`) |
| `no-hardcode/font-family-tokens` (stylelint) | same | `font-family` / `font` with anything but `var(--…)` or a CSS-wide keyword |
| `no-hardcode/no-arbitrary-tailwind` (stylelint) | same | arbitrary values inside `@apply` |

The message quotes the call as written (`Colour literal 'rgb(0_0_0)'`, cut with
`...` past 48 characters); a call the string does not close, such as the
quasi `rgb(` in `` `rgb(${r}, 0, 0)` ``, is shown as `rgb()`.

Fine everywhere: `currentColor`, `transparent`, `inherit`, `none`, `var(--x)`,
`color-mix()` over tokens, theme utilities (`bg-card`, `p-4`), Tailwind v4
token shorthand `bg-(--brand)`, theme objects (`fontFamily: theme.fonts.sans`).

Not false positives: `href="#about"` and other anchors (attributes `href`, `id`,
`to`, `htmlFor`, `for`, `xlinkHref`, `xlink:href`, `src`, `srcSet`, `action`,
`formAction`, `key` are skipped), import/export/require sources, URL fragments
(`/#abc`), HTML entities (`&#123;`), words like `issue#123`. A hex match must be a
standalone colour token. Named colours are only checked in CSS, not in JS.

### Tailwind classes, how they are parsed

Every string literal and template quasi is split on whitespace (this covers
`className`, `class`, `class:list`, `cn()`, `clsx()`, `cva()`, `tv()` objects and
object keys). For each token the important `!` (prefix or v4 suffix) and the
negative `-` are stripped and variants are split on `:` outside brackets. Only the
final utility is checked. This includes arbitrary values, arbitrary properties
such as `[--step-2:16px]`, and bracketed modifiers on text and colour utilities
such as `text-sm/[23px]`. Variants with brackets are
fine: `data-[state=open]:`, `[&>svg]:`, `group-data-[x]:`, `aria-[…]:`,
`supports-[…]:`, `max-[600px]:`.

### Arbitrary values that reference tokens are allowed

An arbitrary value (or arbitrary property value) passes when it only references
tokens:

- it contains at least one `var(--name)`; a fallback is allowed only if it is
  itself a `var()`: `var(--a,var(--b))` passes, `var(--a,12px)` fails;
- the rest is `calc` / `min` / `max` / `clamp`, operators, parentheses, commas,
  unitless numbers (`*2`, `*-1`), `0`, `100%` and full-viewport units
  (`100vh`, `100dvh`, `100svh`, `100lvh`, `100vw`, …);
- an optional type hint is fine: `text-[length:var(--step-1)]`.

So `w-[var(--sidebar-width)]`, `h-[calc(100vh-var(--header))]`,
`max-w-[min(100%,var(--content))]` and `[--x:var(--y)]` pass, while
`w-[calc(var(--a)+4px)]`, `h-[calc(50vh-var(--a))]` and `[--sidebar:16rem]` fail.
Prefer the v4 shorthand `w-(--sidebar-width)` where it works.

## Install

```sh
pnpm add -D "no-hardcode@github:borntojesus/KT-NO-HARDCODE#v0.1.0"
```

Node 22.5+. The package ships ESLint 10, stylelint 17, `typescript-eslint`
(parser) and `postcss-html`, so the CLI works without anything else installed.
For `.astro` scripts and markup add `astro-eslint-parser` (and usually
`eslint-plugin-astro`) to the project; without them `.astro` `<style>` blocks are
still checked.

## Usage

### CI (the part that enforces it)

```sh
pnpm exec no-hardcode            # whole project
pnpm exec no-hardcode src app    # or specific paths
```

It runs only these rules, independent of the project's own `eslint.config` and
stylelint config, prints `file:line:col message [rule]` and exits 1 on any
finding. The column is the literal or class itself (`p-[13px]` inside a long
`className`), not the start of the string; a string whose source holds escapes
(`\u0023`, `&amp;`) is reported at its start. GitHub Actions step:

```yaml
- run: pnpm exec no-hardcode
```

Always skipped: `node_modules`, `.next`, `dist`, `storybook-static`, `.astro`,
`coverage`, `.turbo`, `.vercel`, `.netlify`, lockfiles. `build`, `out` and
`public` are skipped only at the package root (and in `apps/*`, `packages/*`),
so source folders such as `src/components/build` are still checked.
A path you name on the command line that one of these, or a `noHardcode`
`allow`/`ignore` glob, excludes is not checked; the CLI prints a note on stderr
with the glob that matched (for example
`note: src/styles/tokens not checked: matches default allow (token files) glob "**/tokens/**"`).
The same note names a file you pass whose type is not linted (for example
`.md`). When nothing at all was checked and no note explains why (an empty or
wrong folder in a CI step), a warning `no files to check in <paths>` goes to
stderr. The exit code does not change in either case.

On a failing run in the default text format, hints go to stderr (stdout keeps
only `file:line:col` lines). A `.css` file whose findings are all custom property
definitions (`--brand: #0d8275;` in `:root` or a Tailwind v4 `@theme`) is named
as a likely token file with the exact entry to add, for example
`hint: src/app/globals.css looks like a token file (all 2 finding(s) are custom property definitions); allow it in package.json: "noHardcode": { "allow": ["src/app/globals.css"] }`.
One more line says how to fix the rest. `--format github` and `--format json`
print no hints.

The summary on stdout counts findings hidden by disable comments
(`eslint-disable ... no-hardcode/*`, `stylelint-disable color-no-hex` and the
other rules above), so escape hatches stay visible:
`no-hardcode: ok, 12 file(s) checked; 2 finding(s) suppressed by disable comments (color-no-hex 1, no-hardcode/no-color-literal 1).`
A failing text run adds one line per run with the findings by rule, most first:
`no-hardcode: by rule: no-hardcode/no-arbitrary-tailwind 14, color-no-hex 3.`
Disables of other rules are not counted.

`--format github` prints each finding as a `::error file=...,line=...` annotation
so it shows on the pull request diff.

`--format json` prints a single JSON document on stdout (`checked`, `skipped`, `total`, `counts` per rule,
`suppressed` and `suppressedCounts` per rule for findings hidden by disable comments, `problems[]` with file, line, column, rule, message) for dashboards; exit codes are unchanged.

Exit codes: 0 clean, 1 problems found, 2 usage error or path not found.
Without `astro-eslint-parser` the script and markup of `.astro` files are
skipped (warning on stderr, exit code unchanged); `<style>` blocks are still checked.
The warning says which case it is: not installed (install it), installed but
failing to load (the load error is printed first; reinstall or fix the version),
or loaded without a `parseForESLint` export (install a working version).
Pass `--strict` to make that skip fail the run (exit 1, plus an `::error`
annotation with `--format github`); `--format json` always reports the count
as `skipped`. Use it in CI for Astro projects so a missing parser cannot hide
unchecked markup.
Symlinked files and directories are followed: each real file is checked once
(reported under the path that was found first), a directory link that points
back up the tree is not walked twice, and a broken link prints a warning on
stderr and is skipped. `ignore`/`allow` globs match the link path; a link
that they exclude (for example under `tokens/`) does not stop its target from
being checked under its own path.
Vue and Svelte files only get their `<style>` blocks checked, and `.scss`,
`.less` and `.mdx` are not picked up.

### ESLint (editor feedback), `eslint.config.mjs`

```js
import noHardcode from "no-hardcode/eslint";

export default [
  // ...your configs
  ...noHardcode.configs.recommended, // **/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}
  ...noHardcode.configs.astro,       // **/*.astro, after eslint-plugin-astro's config
];
```

`configs.recommended` and `configs.astro` are built when the module is first
imported, from the `package.json` nearest to the working directory ESLint was
started in. In a monorepo, or when an editor starts ESLint from another
folder, build one entry per package with an explicit `cwd` instead:

```js
// eslint.config.mjs at the monorepo root
import { join } from "node:path";
import { createRecommended } from "no-hardcode/eslint";

const pkg = (p) => createRecommended({ cwd: join(import.meta.dirname, p) });
export default [...pkg("apps/web"), ...pkg("packages/ui")];
```

With `cwd` the config is scoped to that package (ESLint `basePath`, ESLint
>= 9.30): `files`, the default token globs and the package's `allow`/`ignore`
resolve against its root, and files in other packages are not touched.
`createAstroConfig({ cwd, parser })` works the same way.

Named exports from `no-hardcode/eslint`: `plugin` (default), `rules`, `configs`,
`recommended`, `astro`, `createRecommended({ cwd })`, `createAstroConfig({ cwd, parser })`.
Rule ids: `no-hardcode/no-color-literal`, `no-hardcode/no-arbitrary-tailwind`,
`no-hardcode/no-raw-font-family`. Flat config only. Tested on ESLint 10 and 9.39 (CI runs both; locally 238/238 on
9.30.0 and 9.39.5). ESLint 9.0 to 9.29 load the rules, but
`createRecommended({ cwd })` and `createAstroConfig({ cwd })` fail there with
`Unexpected key "basePath"`; use the no-argument configs or upgrade to 9.30+.
The CLI ships its own ESLint 10 and does not use the project's.

### stylelint, `.stylelintrc.json`

```json
{ "extends": ["no-hardcode/stylelint"] }
```

Combine with `stylelint-config-standard` by listing it first. Our config does
not touch at-rules, so Tailwind v4 `@theme`, `@custom-variant`, `@apply`,
`@utility`, `@source`, `@plugin`, `@reference` never error from it; if another
config enables `at-rule-no-unknown`, the list is exported as
`TAILWIND_AT_RULES` from `no-hardcode/stylelint`. `.astro`, `.vue`, `.html` and
`.svelte` files get `postcss-html` as their syntax automatically.

## Token files and the `noHardcode` key

Token files are where literals live, so they are allowed by default:

```
**/tokens/**
**/*.tokens.{css,ts,js,mjs,json}
**/tenant*.{css,ts,js,json}
**/theme/tokens*
**/styles/tenant/**
```

Extend per project in `package.json` (globs relative to that package.json):

```json
{
  "noHardcode": {
    "allow": ["src/app/globals.css"],
    "ignore": ["src/generated/**", "storybook-static/**"]
  }
}
```

- `allow`: files that may contain literals (token definitions). A Tailwind v4
  `globals.css` with `@theme { --color-brand: #0d8275; }` usually goes here.
- `ignore`: files not linted at all (generated code, vendored files).

The CLI uses the nearest `package.json` for each file it lints, so running it
from a monorepo root still honours each package's own `noHardcode`; the globs
of the packages above it (where the walk started, or any other named path's
package that contains it) apply as well, so `no-hardcode . packages/ui` skips
what `no-hardcode .` skips. A file named by several overlapping paths is
reported once. With no paths it starts in the working directory, as do `configs.recommended`
and the stylelint config.

For a rare, justified exception use the usual comments:

```tsx
{/* eslint-disable-next-line no-hardcode/no-color-literal -- brand-mandated logo colour */}
```

```css
/* stylelint-disable-next-line color-no-hex -- third-party embed */
```

## Release

1. Change code, `pnpm test` green.
2. Bump `version` in `package.json` (semver), commit `chore(release): vX.Y.Z`.
3. `git tag vX.Y.Z && git push && git push origin vX.Y.Z`.
4. Consumers bump the ref: `pnpm add -D "no-hardcode@github:borntojesus/KT-NO-HARDCODE#vX.Y.Z"`.

Tags are immutable; never move a published tag.

## License

MIT, Dmytro Antonyuk.
