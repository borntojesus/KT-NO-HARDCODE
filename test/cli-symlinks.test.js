import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const bin = fileURLToPath(new URL("../bin/no-hardcode.js", import.meta.url));
const lint = (dir, ...args) =>
  spawnSync(process.execPath, [bin, "--format", "json", ...args, "."], { cwd: dir, encoding: "utf8" });

function project(t) {
  const dir = mkdtempSync(join(tmpdir(), "nh-link-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "package.json"), '{"name":"nh-symlinks"}');
  return dir;
}

describe("cli symlinks", () => {
  it("lints a symlinked file outside the walked folder", (t) => {
    const dir = project(t);
    mkdirSync(join(dir, "shared"));
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "shared/Bad.tsx"), 'export const a = "#ff0000";\n');
    symlinkSync(join(dir, "shared/Bad.tsx"), join(dir, "src/Bad.tsx"));
    const r = spawnSync(process.execPath, [bin, "--format", "json", "src"], { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => p.file), ["src/Bad.tsx"]);
  });

  it("follows a symlinked directory", (t) => {
    const dir = project(t);
    const outside = mkdtempSync(join(tmpdir(), "nh-link-out-"));
    t.after(() => rmSync(outside, { recursive: true, force: true }));
    writeFileSync(join(outside, "card.css"), ".a { color: #fff; }\n");
    mkdirSync(join(dir, "src"));
    symlinkSync(outside, join(dir, "src/linked"), "dir");
    const r = spawnSync(process.execPath, [bin, "--format", "json", "src"], { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.checked, 1);
    assert.equal(out.problems[0].file, "src/linked/card.css");
  });

  it("checks a file and a link to it once", (t) => {
    const dir = project(t);
    writeFileSync(join(dir, "Bad.tsx"), 'export const a = "#ff0000";\n');
    symlinkSync(join(dir, "Bad.tsx"), join(dir, "Alias.tsx"));
    const r = lint(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.checked, 1);
    assert.equal(out.total, 1);
  });

  it("does not loop on a directory link that points up the tree", (t) => {
    const dir = project(t);
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src/Good.tsx"), 'export const a = "bg-primary";\n');
    symlinkSync(dir, join(dir, "src/loop"), "dir");
    const r = lint(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(JSON.parse(r.stdout).checked, 1);
  });

  it("warns about a broken symlink and keeps going", (t) => {
    const dir = project(t);
    symlinkSync(join(dir, "missing.tsx"), join(dir, "Gone.tsx"));
    writeFileSync(join(dir, "Good.tsx"), 'export const a = "bg-primary";\n');
    const r = lint(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stderr, /broken symlink skipped: Gone\.tsx/);
  });

  it("respects ignore globs on the link path", (t) => {
    const dir = project(t);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ noHardcode: { ignore: ["vendor/**"] } }));
    mkdirSync(join(dir, "real"));
    writeFileSync(join(dir, "real/Bad.tsx"), 'export const a = "#ff0000";\n');
    mkdirSync(join(dir, "vendor"));
    symlinkSync(join(dir, "real/Bad.tsx"), join(dir, "vendor/Bad.tsx"));
    const r = spawnSync(process.execPath, [bin, "--format", "json", "vendor"], { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  it("a file link under an allowed path does not hide its target", (t) => {
    const dir = project(t);
    mkdirSync(join(dir, "src/components"), { recursive: true });
    writeFileSync(join(dir, "src/components/Bad.tsx"), 'export const a = "#ff0000";\n');
    // a.tokens.ts sorts before components/ and matches the default allow globs
    symlinkSync(join(dir, "src/components/Bad.tsx"), join(dir, "src/a.tokens.ts"));
    const r = lint(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => p.file), ["src/components/Bad.tsx"]);
  });

  it("a directory link under an allowed path does not hide the real directory", (t) => {
    const dir = project(t);
    mkdirSync(join(dir, "src/components"), { recursive: true });
    mkdirSync(join(dir, "src/brand"));
    writeFileSync(join(dir, "src/components/Bad.tsx"), 'export const a = "#ff0000";\n');
    // src/brand/tokens/** is allowed and brand/ is walked before components/
    symlinkSync(join(dir, "src/components"), join(dir, "src/brand/tokens"), "dir");
    const r = lint(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => p.file), ["src/components/Bad.tsx"]);
  });

  it("a file link under a user ignore glob does not hide its target", (t) => {
    const dir = project(t);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ noHardcode: { ignore: ["src/a-*.tsx"] } }));
    mkdirSync(join(dir, "src/components"), { recursive: true });
    writeFileSync(join(dir, "src/components/Bad.tsx"), 'export const a = "#ff0000";\n');
    symlinkSync(join(dir, "src/components/Bad.tsx"), join(dir, "src/a-alias.tsx"));
    const r = lint(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => p.file), ["src/components/Bad.tsx"]);
  });
});
