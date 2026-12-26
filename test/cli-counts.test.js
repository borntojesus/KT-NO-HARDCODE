import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const bin = fileURLToPath(new URL("../bin/no-hardcode.js", import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });

function tree(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "nh-counts-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), typeof body === "string" ? body : JSON.stringify(body));
  }
  return dir;
}

const project = {
  "package.json": { name: "app" },
  "src/A.tsx": [
    'export const a = <div className="p-[3px] m-[2px]" style={{ color: "#fff" }} />;',
    "// eslint-disable-next-line no-hardcode/no-color-literal -- logo",
    'export const logo = "#0d8275";',
    "",
  ].join("\n"),
  "src/a.css": [
    ".a { color: #000; }",
    "/* stylelint-disable-next-line color-no-hex */",
    ".b { color: #111; }",
    "/* stylelint-disable color-no-hex */",
    ".c { color: #222; }",
    ".d { color: #333; }",
    "",
  ].join("\n"),
};

describe("cli: per-rule and suppressed counts", () => {
  it("prints findings by rule and the disable comments used in text output", (t) => {
    const r = run(tree(t, project), "src");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /4 problem\(s\) in 2 file\(s\), 2 file\(s\) checked; 4 finding\(s\) suppressed by disable comments \(color-no-hex 3, no-hardcode\/no-color-literal 1\)\./,
    );
    assert.match(
      r.stdout,
      /^no-hardcode: by rule: no-hardcode\/no-arbitrary-tailwind 2, color-no-hex 1, no-hardcode\/no-color-literal 1\.$/m,
    );
  });

  it("adds suppressed and suppressedCounts to JSON", (t) => {
    const r = run(tree(t, project), "--format", "json", "src");
    assert.equal(r.status, 1, r.stderr);
    const doc = JSON.parse(r.stdout);
    assert.equal(doc.total, 4);
    assert.equal(doc.suppressed, 4);
    assert.deepEqual(doc.suppressedCounts, { "no-hardcode/no-color-literal": 1, "color-no-hex": 3 });
  });

  it("keeps github output to annotations and the summary", (t) => {
    const r = run(tree(t, project), "--format", "github", "src");
    assert.equal(r.status, 1);
    assert.doesNotMatch(r.stdout, /by rule:/);
    assert.match(r.stdout, /suppressed by disable comments/);
  });

  it("does not count disables of other rules", (t) => {
    const dir = tree(t, {
      "package.json": { name: "app" },
      "src/a.ts": "// eslint-disable-next-line no-console\nconsole.log(1);\n",
      "src/a.css": "/* stylelint-disable-next-line block-no-empty */\n.a {}\n",
    });
    const r = run(dir, "--format", "json", "src");
    assert.equal(r.status, 0, r.stderr);
    const doc = JSON.parse(r.stdout);
    assert.equal(doc.suppressed, 0);
    assert.deepEqual(doc.suppressedCounts, {});
    assert.match(run(dir, "src").stdout, /^no-hardcode: ok, 2 file\(s\) checked\.$/m);
  });
});
