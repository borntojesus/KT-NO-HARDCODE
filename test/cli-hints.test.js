import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const bin = fileURLToPath(new URL("../bin/no-hardcode.js", import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });

function project(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "nh-hints-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "app" }));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(join(dir, rel, ".."), { recursive: true });
    writeFileSync(join(dir, rel), body);
  }
  return dir;
}

const THEME = "@import \"tailwindcss\";\n@theme {\n  --color-brand: #0d8275;\n  --color-ink: rgb(10 10 10);\n}\n";

describe("cli first-run hints", () => {
  it("names the allow entry for a Tailwind @theme token file", (t) => {
    const dir = project(t, { "src/app/globals.css": THEME });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stderr,
      /hint: src\/app\/globals\.css looks like a token file \(all 2 finding\(s\) are custom property definitions\); allow it in package\.json: "noHardcode": \{ "allow": \["src\/app\/globals\.css"\] \}/,
    );
    assert.doesNotMatch(r.stdout, /hint:/);
  });

  it("the suggested allow entry makes the run pass", (t) => {
    const dir = project(t, { "src/app/globals.css": THEME });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "app", noHardcode: { allow: ["src/app/globals.css"] } }));
    const r = run(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.doesNotMatch(r.stderr, /hint:/);
  });

  it("uses the path relative to the nested package.json", (t) => {
    const dir = project(t, {
      "apps/web/package.json": JSON.stringify({ name: "web" }),
      "apps/web/src/tokens.css": ":root {\n  --brand: #fff;\n}\n",
    });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /allow it in apps\/web\/package\.json: "noHardcode": \{ "allow": \["src\/tokens\.css"\] \}/);
  });

  it("does not call a component stylesheet a token file", (t) => {
    const dir = project(t, { "src/card.css": ":root {\n  --brand: #fff;\n}\n.card {\n  color: #000;\n}\n" });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.doesNotMatch(r.stderr, /looks like a token file/);
    assert.match(r.stderr, /hint: use token utilities .* or var\(--token\)/);
  });

  it("prints no hints on a clean run or in github and json formats", (t) => {
    const dir = project(t, { "src/app/globals.css": THEME });
    for (const format of ["github", "json"]) {
      const r = run(dir, "--format", format);
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.doesNotMatch(r.stderr, /hint:/, format);
    }
    const ok = project(t, { "src/a.css": ".a { color: var(--ink); }\n" });
    const r = run(ok);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.doesNotMatch(r.stderr, /hint:/);
  });

  it("does not call a line with a custom property and a plain declaration a token file", (t) => {
    const dir = project(t, { "src/one.css": ".a {\n  --gap: #fff; color: #000;\n}\n" });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.doesNotMatch(r.stderr, /looks like a token file/);
  });

  it("hints a multi-line custom property and prints valid JSON for an odd file name", (t) => {
    const dir = project(t, { 'src/a"b.css': ":root {\n  --x:\n    #fff;\n}\n" });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const entry = r.stderr.match(/"noHardcode": (\{ "allow": .* \})/)?.[1];
    assert.ok(entry, r.stderr);
    assert.deepEqual(JSON.parse(entry), { allow: ['src/a"b.css'] });
  });
});
