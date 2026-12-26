import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import picomatch from "picomatch";
import postcss from "postcss";
import { ESLint } from "eslint";
import stylelint from "stylelint";
import { createRecommended, createAstroConfig, resolveAstroParserInfo } from "./eslint/index.js";
import { createConfig as createStylelintConfig } from "./stylelint/index.js";
import { DEFAULT_ALLOW, DEFAULT_IGNORE, findPackageRoot, loadProjectConfig } from "./shared/config.js";

const JS_EXT = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"]);
const CSS_EXT = new Set([".css"]);
const HTML_EXT = new Set([".astro", ".vue", ".html", ".svelte"]);
const LINTED_EXT = [...JS_EXT, ...CSS_EXT, ...HTML_EXT];
const RULE_PREFIXES = ["no-hardcode/", "color-no-hex", "function-disallowed-list", "color-named"];

const HELP = `Usage: no-hardcode [paths...]

Checks that components use design tokens only: no colour literals, no
arbitrary Tailwind values, no raw font families. Default path is ".".
Reads "noHardcode": { "allow": [...], "ignore": [...] } from the nearest package.json.
Options: -h, --help; -v, --version; --format text|github|json (github prints ::error annotations, json one document);
  --strict  exit 1 when .astro scripts/markup are skipped (astro-eslint-parser missing).
Exit code 0 clean, 1 problems found, 2 usage error or path not found.
Notes (a named path not checked, and why) and warnings go to stderr.`;

// Add a file once, by its real path, so a symlink and its target are not
// linted twice. The path that was found (link or file) is what gets reported.
// A path excluded by ignore/allow globs is dropped before it claims the real
// file, so a link under tokens/ cannot hide the component it points to.
// `chain` lists the packages from the walk's start down to the nearest one:
// a path excluded by any of them is dropped, and a kept file is linted with
// the nearest package's config. `seen` is shared by every package, so
// overlapping targets in different packages do not report a file twice.
// Returns false when the path was excluded, so the caller knows its directory
// walk did not claim every real file below it.
function addFile(abs, chain) {
  if (chain.some((p) => excludes(p, p.toRel(abs)))) return false;
  const project = chain.at(-1);
  let real;
  try {
    real = realpathSync(abs);
  } catch {
    return true;
  }
  if (project.ctx.seen.has(real)) return true;
  project.ctx.seen.add(real);
  project.files.add(abs);
  return true;
}

const excludes = (project, rel) => project.ignored(rel) || project.allowed(rel);

// `ancestors` holds the real paths of the directories above this one, so a
// symlinked directory that points back up the tree is not walked again. It is
// per branch on purpose: a directory reached first through an allowed path
// (src/brand/tokens -> ../components) must still be walked by its own path.
// `project.covered` holds real directories whose walk excluded nothing: every
// real file below them is already claimed, so another path to them adds
// nothing. Without it, a ladder of links (each dir has two links to the next)
// is walked 2^depth times. An entry excluded by a `**/...` glob that matches its
// bare name is excluded under every path, so it does not count (otherwise a
// dist/ in each linked dir would bring the blow-up back). Returns whether this
// walk excluded nothing that another path could include.
function walk(dir, chain, ancestors = new Set()) {
  let real;
  try {
    real = realpathSync(dir);
  } catch {
    return true;
  }
  const { ctx } = chain[0];
  if (ancestors.has(real) || ctx.covered.has(real)) return true;
  // A nested package.json starts a package with its own noHardcode globs.
  if (dir !== chain.at(-1).root && existsSync(join(dir, "package.json"))) chain = [...chain, ctx.project(dir)];
  // Only a name every package in the chain excludes is excluded under every path.
  const excludedAnywhere = (name) => chain.every((p) => p.excludedAnywhere(name));
  const below = new Set(ancestors).add(real);
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return true;
  }
  let complete = true;
  for (const e of entries) {
    const abs = join(dir, e.name);
    let isDir = e.isDirectory();
    let isFile = e.isFile();
    if (e.isSymbolicLink()) {
      try {
        const st = statSync(abs);
        isDir = st.isDirectory();
        isFile = st.isFile();
      } catch {
        console.error(`no-hardcode: warning: broken symlink skipped: ${relative(process.cwd(), abs) || abs}`);
        continue;
      }
    }
    if (isDir) {
      if (chain.some((p) => p.ignored(`${p.toRel(abs)}/`))) {
        if (!excludedAnywhere(`${e.name}/`)) complete = false;
      } else if (!walk(abs, chain, below)) complete = false;
    } else if (isFile) {
      if (!addFile(abs, chain) && !excludedAnywhere(e.name)) complete = false;
    }
  }
  if (complete) ctx.covered.add(real);
  return complete;
}

// What to do about an unusable astro-eslint-parser, by reason.
const ASTRO_FIX = {
  missing: "install astro-eslint-parser in the project",
  broken: "astro-eslint-parser is installed but fails to load (see the error above); reinstall it or fix its version",
  invalid: "astro-eslint-parser loaded but has no parseForESLint export; install a working version",
};

// Name the first glob that excludes `rel`, so a skipped target can say why.
function excludedBy(rel, ignore, allow) {
  for (const [kind, globs] of [["ignore", ignore], ["allow", allow]]) {
    const glob = globs.find((g) => picomatch.isMatch(rel, g, { dot: true }));
    if (!glob) continue;
    const isDefault = (kind === "ignore" ? DEFAULT_IGNORE : DEFAULT_ALLOW).includes(glob);
    const label = (isDefault ? `default ${kind}` : `noHardcode.${kind}`) + (kind === "allow" ? " (token files)" : "");
    return { kind, glob, label };
  }
  return null;
}

function createProject(root, ctx) {
  const { ignore, allow } = loadProjectConfig(root);
  return {
    excludedBy: (rel) => excludedBy(rel, ignore, allow),
    root,
    ctx,
    files: new Set(),
    toRel: (abs) => relative(root, abs).split(sep).join("/"),
    ignored: picomatch(ignore, { dot: true }),
    allowed: picomatch(allow, { dot: true }),
    // Only globs that start with **/ match an entry by its name wherever it is.
    excludedAnywhere: picomatch(
      [...ignore, ...allow].filter((g) => g.startsWith("**/")),
      { dot: true },
    ),
  };
}

export async function run(argv) {
  if (argv.includes("-h") || argv.includes("--help")) {
    console.log(HELP);
    return 0;
  }
  if (argv.includes("-v") || argv.includes("--version")) {
    console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
    return 0;
  }
  let format = "text";
  let strict = false;
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--strict") strict = true;
    else if (a === "--format" || a.startsWith("--format=")) {
      format = a === "--format" ? (argv[++i] ?? "") : a.slice("--format=".length);
    } else args.push(a);
  }
  if (!["text", "github", "json"].includes(format)) {
    console.error(`no-hardcode: unknown format: ${format || "(missing)"} (use text, github or json)\n\n${HELP}`);
    return 2;
  }
  const unknown = args.filter((a) => a.startsWith("-"));
  if (unknown.length) {
    console.error(`no-hardcode: unknown option: ${unknown.join(" ")}\n\n${HELP}`);
    return 2;
  }
  const targets = [...args];
  if (targets.length === 0) targets.push(".");
  const cwd = process.cwd();
  const defaultIgnored = picomatch(DEFAULT_IGNORE, { dot: true });
  // ESLint ignores paths outside its cwd. Each target needs its own package's
  // config, even when other packages were named on the same command line.
  const projects = new Map();
  const ctx = {
    seen: new Set(),
    covered: new Set(),
    project: (root) => {
      if (!projects.has(root)) projects.set(root, createProject(root, ctx));
      return projects.get(root);
    },
  };
  // Targets that already got a "not checked" note; the empty-run warning
  // below only fires when some target has no explanation yet.
  let explained = 0;
  const dirHits = [];
  // Package roots of every target. A target inside another target's package
  // also gets that package's globs, so `. packages/ui` excludes what `.` does.
  const targetRoots = new Set();
  for (const t of targets) {
    try {
      const abs = resolve(cwd, t);
      const dir = statSync(abs).isDirectory() ? abs : dirname(abs);
      targetRoots.add(findPackageRoot(dir) ?? dir);
    } catch {}
  }
  const chainFor = (root) => [
    ...[...targetRoots]
      .filter((r) => r !== root && root.startsWith(r.endsWith(sep) ? r : r + sep))
      .sort((a, b) => a.length - b.length)
      .map(ctx.project),
    ctx.project(root),
  ];
  for (const t of targets) {
    const abs = resolve(cwd, t);
    let st;
    try {
      st = statSync(abs);
    } catch {
      console.error(`no-hardcode: path not found: ${t}`);
      return 2;
    }
    // A package.json inside dist or node_modules must not hide that directory
    // from the default ignores. Globstars do not match leading ".." segments.
    const path = relative(cwd, abs).split(sep).filter((part) => part !== "..").join("/");
    if (defaultIgnored(path)) {
      const hit = excludedBy(path, DEFAULT_IGNORE, []);
      console.error(`no-hardcode: note: ${t} not checked: matches default ignore glob "${hit?.glob ?? "?"}".`);
      explained++;
      continue;
    }
    const dir = st.isDirectory() ? abs : dirname(abs);
    const root = findPackageRoot(dir) ?? dir;
    const chain = chainFor(root);
    // A target the user named but the globs exclude used to vanish silently
    // ("ok, 0 file(s) checked"). Say which glob took it; the exit code stays.
    let hit = null;
    for (const p of chain) {
      const rel = p.toRel(abs);
      hit = rel && !rel.startsWith("../") ? p.excludedBy(st.isDirectory() ? `${rel}/` : rel) : null;
      if (hit) break;
    }
    if (hit && st.isDirectory()) {
      // A glob can match "dir/" without matching the files below it
      // (**/theme/tokens* vs src/theme/tokens-v2/a.css), so decide after the
      // walks, from what was actually collected.
      dirHits.push({ t, abs, hit });
    } else if (hit) {
      console.error(`no-hardcode: note: ${t} not checked: matches ${hit.label} glob "${hit.glob}".`);
      explained++;
    } else if (!st.isDirectory() && !LINTED_EXT.includes(extname(abs).toLowerCase())) {
      console.error(`no-hardcode: note: ${t} not checked: ${extname(abs) ? `${extname(abs)} files are` : "files without an extension are"} not linted (supported: ${LINTED_EXT.join(" ")}).`);
      explained++;
    }
    if (st.isDirectory()) walk(abs, chain);
    else addFile(abs, chain);
  }
  const allFiles = [...projects.values()].flatMap((p) => [...p.files]);
  for (const { t, abs, hit } of dirHits) {
    let real = abs;
    try {
      real = realpathSync(abs);
    } catch {}
    const under = (base, list) => [...list].some((f) => f.startsWith(base + sep));
    if (under(abs, allFiles) || under(real, ctx.seen)) continue;
    console.error(`no-hardcode: note: ${t} not checked: matches ${hit.label} glob "${hit.glob}".`);
    explained++;
  }

  const problems = [];
  // Findings hidden by eslint-disable / stylelint-disable comments: the escape
  // hatches, counted so a team can see them grow.
  const suppressed = [];
  let checked = 0;
  let skipped = 0;
  const reasons = new Set();
  for (const project of projects.values()) {
    const r = await lintProject(project, problems, suppressed);
    checked += r.checked;
    skipped += r.skipped;
    if (r.reason) reasons.add(r.reason);
  }
  // A CI step pointed at the wrong folder used to pass with only
  // "ok, 0 file(s) checked". Warn on stderr; the exit code stays 0.
  if (checked === 0 && explained < targets.length) {
    console.error(
      `no-hardcode: warning: no files to check in ${targets.join(" ")} (looked for ${LINTED_EXT.join(" ")} outside the ignore/allow globs); check the path.`,
    );
  }
  // --strict: unchecked .astro markup is a failure, not a warning.
  const strictFail = strict && skipped > 0;
  const fix = [...reasons].map((r) => ASTRO_FIX[r]).join("; ");
  if (strictFail) {
    console.error(`no-hardcode: --strict: ${skipped} .astro file(s) not fully checked; ${fix}.`);
  }

  problems.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);
  const counts = countByRule(problems);
  const suppressedCounts = countByRule(suppressed);
  if (format === "json") {
    const list = problems.map((p) => ({ file: relative(cwd, p.file) || p.file, line: p.line, column: p.column, rule: p.rule, message: p.message }));
    console.log(
      JSON.stringify(
        { checked, skipped, total: problems.length, counts, suppressed: suppressed.length, suppressedCounts, problems: list },
        null,
        2,
      ),
    );
    return problems.length || strictFail ? 1 : 0;
  }
  for (const p of problems) {
    const rel = relative(cwd, p.file) || p.file;
    if (format === "github") {
      // GitHub Actions annotation; escape per the workflow-command rules
      const esc = (v) => String(v).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
      const escProp = (v) => esc(v).replace(/:/g, "%3A").replace(/,/g, "%2C");
      console.log(`::error file=${escProp(rel)},line=${p.line},col=${p.column},title=${escProp(p.rule)}::${esc(p.message)}`);
    } else console.log(`${rel}:${p.line}:${p.column}  ${p.message}  [${p.rule}]`);
  }
  if (strictFail && format === "github") {
    console.log(`::error title=no-hardcode --strict::${skipped} .astro file(s) not fully checked: ${fix}`);
  }
  if (problems.length && format === "text") {
    // First-run guidance on stderr, so stdout stays file:line:col only.
    for (const h of tokenFileHints(problems)) {
      const pkg = relative(cwd, h.pkg) || h.pkg;
      console.error(
        `no-hardcode: hint: ${relative(cwd, h.file) || h.file} looks like a token file (all ${h.count} finding(s) are custom property definitions); allow it in ${pkg}: "noHardcode": { "allow": [${JSON.stringify(h.allow)}] }`,
      );
    }
    console.error(
      "no-hardcode: hint: use token utilities (bg-primary, p-4) or var(--token) in components; keep literals in token files (see \"Token files and the noHardcode key\" in the no-hardcode README).",
    );
  }
  const suppressedNote = suppressed.length
    ? `; ${suppressed.length} finding(s) suppressed by disable comments (${formatCounts(suppressedCounts)})`
    : "";
  if (problems.length) {
    console.log(`\nno-hardcode: ${problems.length} problem(s) in ${new Set(problems.map((p) => p.file)).size} file(s), ${checked} file(s) checked${suppressedNote}.`);
    // One line per run, so a long first run says which rule to start with.
    if (format === "text") console.log(`no-hardcode: by rule: ${formatCounts(counts)}.`);
    return 1;
  }
  if (strictFail) {
    console.log(`no-hardcode: failed (--strict), ${checked} file(s) checked, ${skipped} .astro file(s) skipped.`);
    return 1;
  }
  console.log(`no-hardcode: ok, ${checked} file(s) checked${suppressedNote}.`);
  return 0;
}

function countByRule(list) {
  const counts = {};
  for (const p of list) counts[p.rule] = (counts[p.rule] ?? 0) + 1;
  return counts;
}

// "rule 3, other 1", most frequent first, ties by name.
const formatCounts = (counts) =>
  Object.entries(counts)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([rule, n]) => `${rule} ${n}`)
    .join(", ");

// A CSS file whose every finding sits on a custom property definition
// (`--brand: #0d8275;` in :root or a Tailwind v4 @theme) is a token file, the
// usual cause of a long first run. Name the allow entry that fixes it.
function tokenFileHints(problems) {
  const byFile = new Map();
  for (const p of problems) {
    if (!byFile.has(p.file)) byFile.set(p.file, []);
    byFile.get(p.file).push(p);
  }
  const hints = [];
  for (const [file, list] of byFile) {
    const project = list[0].project;
    if (!project || extname(file).toLowerCase() !== ".css") continue;
    if (!existsSync(join(project.root, "package.json"))) continue;
    // Match each finding to the declaration that holds it, so a line like
    // `--gap: 1px; color: #000;` does not pass for a token definition.
    const defs = [];
    try {
      postcss.parse(readFileSync(file, "utf8"), { from: file }).walkDecls((d) => {
        if (d.prop.startsWith("--") && d.source?.start && d.source?.end) defs.push([d.source.start, d.source.end]);
      });
    } catch {
      continue;
    }
    const before = (a, b) => a.line < b.line || (a.line === b.line && a.column <= b.column);
    const isDefinition = (p) => defs.some(([start, end]) => before(start, p) && before(p, end));
    if (!list.every(isDefinition)) continue;
    hints.push({ file, allow: project.toRel(file), pkg: join(project.root, "package.json"), count: list.length });
  }
  return hints;
}

async function lintProject(project, problems, suppressed) {
  const { root, files, toRel, ignored, allowed } = project;
  const js = [];
  const css = [];
  const astro = [];
  for (const f of files) {
    const rel = toRel(f);
    if (ignored(rel) || allowed(rel)) continue;
    const ext = extname(f).toLowerCase();
    if (JS_EXT.has(ext)) js.push(f);
    if (CSS_EXT.has(ext) || HTML_EXT.has(ext)) css.push(f);
    if (ext === ".astro") astro.push(f);
  }

  // ESLint: only our rules, the project's eslint.config is not loaded.
  const info = astro.length ? await resolveAstroParserInfo(root) : { parser: null, reason: null };
  const astroParser = info.parser;
  if (astro.length && !astroParser) {
    console.error(
      `no-hardcode: warning: ${astro.length} .astro file(s): scripts/markup skipped (${ASTRO_FIX[info.reason]}); <style> blocks are still checked.`,
    );
  }
  const eslintFiles = astroParser ? [...js, ...astro] : js;
  if (eslintFiles.length) {
    const overrideConfig = [
      { linterOptions: { reportUnusedDisableDirectives: "off", reportUnusedInlineConfigs: "off" } },
      ...createRecommended({ cwd: root }),
      ...(astroParser ? createAstroConfig({ cwd: root, parser: astroParser }) : []),
    ];
    const eslint = new ESLint({
      cwd: root,
      overrideConfigFile: true,
      overrideConfig,
      ignore: false,
      errorOnUnmatchedPattern: false,
    });
    const results = await eslint.lintFiles(eslintFiles);
    for (const r of results) {
      for (const m of r.suppressedMessages ?? []) {
        if (m.ruleId?.startsWith("no-hardcode/")) suppressed.push({ file: r.filePath, rule: m.ruleId });
      }
      for (const m of r.messages) {
        const ours = m.ruleId && m.ruleId.startsWith("no-hardcode/");
        if (!ours && !m.fatal) continue;
        problems.push({
          file: r.filePath,
          line: m.line ?? 0,
          column: m.column ?? 0,
          rule: m.ruleId ?? "parse-error",
          message: m.message,
          project,
        });
      }
    }
  }

  // stylelint: plain CSS plus <style> blocks of .astro/.vue/.html/.svelte.
  if (css.length) {
    const { results } = await stylelint.lint({
      files: css,
      cwd: root,
      config: createStylelintConfig({ cwd: root }),
      configBasedir: root,
      allowEmptyInput: true,
      disableDefaultIgnores: true,
    });
    const isOurs = (rule) => RULE_PREFIXES.some((p) => rule.startsWith(p));
    for (const r of results) {
      if (r.ignored) continue;
      // stylelint keeps disabled findings only on its internal result (used
      // for --report-needless-disables); read it when present.
      for (const w of r._postcssResult?.stylelint?.disabledWarnings ?? []) {
        if (isOurs(w.rule)) suppressed.push({ file: r.source, rule: w.rule });
      }
      for (const w of r.warnings) {
        const ours = isOurs(w.rule) || w.rule === "CssSyntaxError";
        if (!ours) continue;
        problems.push({
          file: r.source,
          line: w.line,
          column: w.column,
          rule: w.rule,
          message: w.text.replace(` (${w.rule})`, ""),
          project,
        });
      }
    }
  }

  // Every Astro file is already in the CSS list for its style blocks.
  return {
    checked: js.length + css.length,
    skipped: astroParser ? 0 : astro.length,
    reason: astro.length && !astroParser ? info.reason : null,
  };
}
