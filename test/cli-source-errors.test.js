import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const bin = fileURLToPath(new URL("../bin/no-hardcode.js", import.meta.url));
const run = (cwd, ...args) =>
  spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });

function tree(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "nh-src-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(
      join(dir, rel),
      typeof body === "string" ? body : JSON.stringify(body),
    );
  }
  return dir;
}

// A file the linters cannot parse was never checked, so it must fail the run
// instead of passing as clean.
describe("cli: files that do not parse", () => {
  it("fails the run on a TS file with a syntax error", (t) => {
    const dir = tree(t, {
      "package.json": { name: "app" },
      "src/broken.ts": "const a = {;\n",
    });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /^src\/broken\.ts:1:\d+ {2}Parsing error: .*\[parse-error\]$/m,
    );
  });

  it("fails the run on a CSS file with a syntax error", (t) => {
    const dir = tree(t, {
      "package.json": { name: "app" },
      "src/broken.css": ".a { color: red\n",
    });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /^src\/broken\.css:1:1 {2}Unclosed block {2}\[CssSyntaxError\]$/m,
    );
  });

  it("counts parse errors in JSON and still reports findings in other files", (t) => {
    const dir = tree(t, {
      "package.json": { name: "app" },
      "src/broken.tsx": "export const A = () => <div>;\n",
      "src/broken.css": ".a {\n",
      "src/c.ts": 'export const c = "#fff";\n',
    });
    const r = run(dir, "--format", "json");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.counts["parse-error"], 1);
    assert.equal(out.counts.CssSyntaxError, 1);
    assert.equal(out.counts["no-hardcode/no-color-literal"], 1);
    assert.deepEqual(out.problems.map((p) => p.file).sort(), [
      "src/broken.css",
      "src/broken.tsx",
      "src/c.ts",
    ]);
  });
});

// Consumer code carries disable comments and inline configs for its own
// ESLint plugins. The CLI only loads ours, so those must not become findings,
// while a disable comment for one of our rules must still work.
describe("cli: inline ESLint comments in consumer code", () => {
  it("honours disables of our rules and ignores comments about other plugins", (t) => {
    const dir = tree(t, {
      "package.json": { name: "app" },
      "src/c.tsx": [
        "// eslint-disable-next-line react-hooks/exhaustive-deps",
        "export const x = 1;",
        '/* eslint react/no-danger: "error" */',
        "// eslint-disable-next-line no-hardcode/no-color-literal",
        'export const allowed = "#fff";',
        "/* eslint-disable-next-line import/no-unresolved */",
        'export const flagged = "#000";',
        "",
      ].join("\n"),
    });
    const r = run(dir, "--format", "json");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual(
      out.problems.map((p) => [
        p.line,
        p.rule,
        p.message.match(/'([^']+)'/)?.[1],
      ]),
      [[7, "no-hardcode/no-color-literal", "#000"]],
    );
  });

  it("passes when every finding is disabled by a comment", (t) => {
    const dir = tree(t, {
      "package.json": { name: "app" },
      "src/c.ts":
        '/* eslint-disable no-hardcode/no-color-literal */\nexport const c = "#fff";\n',
      "src/a.css":
        "/* stylelint-disable-next-line color-no-hex */\n.a { color: #fff; }\n",
    });
    const r = run(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /no-hardcode: ok, 2 file\(s\) checked; 2 finding\(s\) suppressed by disable comments \(color-no-hex 1, no-hardcode\/no-color-literal 1\)\./,
    );
  });
});
