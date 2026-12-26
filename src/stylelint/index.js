import { isAbsolute, join } from "node:path";
import postcssHtml from "postcss-html";
import plugins from "./plugin.js";
import { COLOR_FUNCTIONS } from "../shared/colors.js";
import { DEFAULT_ALLOW, loadProjectConfig } from "../shared/config.js";

/** Tailwind v4 (and v3) at-rules. None of our rules touch them; listed for consumers. */
export const TAILWIND_AT_RULES = [
  "theme",
  "custom-variant",
  "variant",
  "apply",
  "utility",
  "source",
  "plugin",
  "reference",
  "config",
  "tailwind",
  "layer",
  "screen",
  "responsive",
];

export const HTML_LIKE_FILES = [
  "**/*.astro",
  "**/*.vue",
  "**/*.html",
  "**/*.svelte",
];

export const rules = {
  "color-no-hex": true,
  "function-disallowed-list": [
    [new RegExp(`^(?:${COLOR_FUNCTIONS.join("|")})$`, "i")],
  ],
  "color-named": ["never", { ignoreFunctions: [/^url$/i] }],
  "no-hardcode/font-family-tokens": true,
  "no-hardcode/no-arbitrary-tailwind": true,
};

// stylelint turns backslashes into "/" before matching, so metacharacters are
// escaped as one-character classes ("[(]") instead of with backslashes.
const escapeGlob = (path) => path.replace(/[*?[{}()|]/g, "[$&]");

/** Build the shareable config for a project root (reads package.json `noHardcode`). */
export function createConfig({ cwd = process.cwd() } = {}) {
  const project = loadProjectConfig(cwd);
  // stylelint resolves relative globs against this config file's directory
  // (inside node_modules), so every glob is anchored to the project root. A
  // bare "/**/tokens/**" would also match folders above the project, so a
  // checkout under ~/work/tokens/app would skip all of its CSS.
  // The root is escaped: a checkout at ~/work/my[app] or "~/Projects (old)"
  // would otherwise read as a glob class or group and never match.
  const base = escapeGlob(project.root);
  const globs = [
    ...DEFAULT_ALLOW,
    ...project.userAllow,
    ...project.userIgnore,
  ].map((g) => (isAbsolute(g) ? g : join(base, g)));
  return {
    plugins,
    ignoreFiles: globs,
    rules: { ...rules },
    overrides: [{ files: HTML_LIKE_FILES, customSyntax: postcssHtml }],
  };
}

export default createConfig();
