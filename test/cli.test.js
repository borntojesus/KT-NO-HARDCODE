import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const bin = join(root, "bin/no-hardcode.js");
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { cwd: root, encoding: "utf8" });

function tempFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "nh-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe("cli", () => {
  it("fails on the bad fixture with file:line messages", () => {
    const r = run("fixtures/bad");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /Card\.tsx:\d+:\d+ .*no-hardcode\/no-arbitrary-tailwind/);
    assert.match(r.stdout, /Card\.tsx:\d+:\d+ .*no-hardcode\/no-color-literal/);
    assert.match(r.stdout, /Card\.tsx:\d+:\d+ .*no-hardcode\/no-raw-font-family/);
    assert.match(r.stdout, /card\.css:\d+:\d+ .*color-no-hex/);
    assert.match(r.stdout, /card\.css:\d+:\d+ .*color-named/);
    assert.match(r.stdout, /Hero\.astro:\d+:\d+ .*no-hardcode\/no-arbitrary-tailwind/);
    assert.match(r.stdout, /Hero\.astro:\d+:\d+ .*function-disallowed-list/);
  });

  it("passes on the good fixture (allow, ignore and token files respected)", () => {
    const r = run("fixtures/good");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /no-hardcode: ok/);
  });

  it("accepts single files", () => {
    assert.equal(run("fixtures/good/src/components/Card.tsx").status, 0);
    assert.equal(run("fixtures/bad/src/components/card.css").status, 1);
  });

  it("skips explicitly named build output and ignored files", () => {
    const r = run("fixtures/good/public/bundle.js", "fixtures/good/src/generated/palette.ts");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 0 file\(s\) checked/);
  });

  it("skips explicitly named output even when it contains a package.json", (t) => {
    const dir = tempFixture(t);
    const out = join(dir, "dist");
    mkdirSync(out);
    writeFileSync(join(dir, "package.json"), "{}");
    writeFileSync(join(out, "package.json"), "{}");
    writeFileSync(join(out, "bundle.js"), 'const color = "#fff";');
    const r = run(join(out, "bundle.js"));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 0 file\(s\) checked/);
  });

  it("lints JS outside the first target's package", () => {
    const r = run("fixtures/good", "fixtures/bad/src/components/Card.tsx");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /Card\.tsx:\d+:\d+ .*no-hardcode\/no-color-literal/);
  });

  it("uses the second project's allow list for CSS", () => {
    const r = run("fixtures/bad/src/components/cn.ts", "fixtures/good/src/app/globals.css");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 1 file\(s\) checked/);
  });

  it("counts each Astro file once across both linters", () => {
    const r = run("fixtures/good/src/components/Hero.astro");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 1 file\(s\) checked/);
  });

  it("checks each file once for overlapping targets", () => {
    const r = run("fixtures/good/src/components/Card.tsx", "fixtures/good/src/components/./Card.tsx");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 1 file\(s\) checked/);
  });

  it("does not prune a directory when only its file named x is ignored", (t) => {
    const dir = tempFixture(t);
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ noHardcode: { ignore: ["src/x"] } }));
    writeFileSync(join(dir, "src/card.css"), ".card { color: #fff; }");
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /card\.css:\d+:\d+ .*color-no-hex/);
  });

  it("scans an explicit JS file without a surrounding package.json", (t) => {
    const dir = tempFixture(t);
    const file = join(dir, "card.js");
    writeFileSync(file, 'const color = "#fff";');
    const r = run(file);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /card\.js:\d+:\d+ .*no-hardcode\/no-color-literal/);
  });

  it("prints help", () => {
    const r = run("--help");
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Usage: no-hardcode/);
  });
});
