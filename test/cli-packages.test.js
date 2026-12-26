import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const bin = fileURLToPath(new URL("../bin/no-hardcode.js", import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });

function tree(t, files, prefix = "") {
  const base = mkdtempSync(join(tmpdir(), "nh-pkg-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const dir = join(base, prefix);
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), typeof body === "string" ? body : JSON.stringify(body));
  }
  return dir;
}

const color = (c) => `export const a = "${c}";\n`;

describe("cli: packages and project paths", () => {
  it("lints CSS in a project whose own path has a tokens/ folder above it", (t) => {
    const dir = tree(t, { "package.json": { name: "app" }, "src/a.css": ".a { color: #ff0000; }\n" }, "tokens/app");
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /src\/a\.css:1:\d+ .*color-no-hex/);
  });

  it("applies a nested package's noHardcode globs when run from the monorepo root", (t) => {
    const dir = tree(t, {
      "package.json": { name: "root" },
      "packages/ui/package.json": { name: "ui", noHardcode: { allow: ["src/palette.ts"] } },
      "packages/ui/src/palette.ts": color("#ff0000"),
      "packages/ui/src/c.ts": color("#00ff00"),
    });
    const r = run(dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /c\.ts/);
    assert.doesNotMatch(r.stdout, /palette\.ts/);
    assert.match(r.stdout, /1 problem\(s\) in 1 file\(s\), 1 file\(s\) checked/);
  });

  it("still applies the root's ignore globs to files of a nested package", (t) => {
    const dir = tree(t, {
      "package.json": { name: "root", noHardcode: { ignore: ["packages/*/src/gen/*.ts"] } },
      "packages/ui/package.json": { name: "ui" },
      "packages/ui/src/gen/out.ts": color("#ff0000"),
    });
    const r = run(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  it("reports a file once when overlapping targets belong to different packages", (t) => {
    const dir = tree(t, {
      "package.json": { name: "root" },
      "packages/ui/package.json": { name: "ui" },
      "packages/ui/src/c.ts": color("#00ff00"),
    });
    const r = run(dir, ".", "packages/ui");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(r.stdout.match(/c\.ts:1/g)?.length, 1, r.stdout);
    assert.match(r.stdout, /1 file\(s\) checked/);
  });

  it("applies the root's ignore globs when the root and a nested package are both named, in any order", (t) => {
    const dir = tree(t, {
      "package.json": { name: "root", noHardcode: { ignore: ["packages/*/src/gen/*.ts"] } },
      "packages/ui/package.json": { name: "ui" },
      "packages/ui/src/gen/out.ts": color("#ff0000"),
      "packages/ui/src/c.ts": color("#00ff00"),
    });
    for (const args of [[".", "packages/ui"], ["packages/ui", "."], [".", "packages/ui/src/gen/out.ts"]]) {
      const r = run(dir, ...args);
      assert.doesNotMatch(r.stdout, /out\.ts/, `${args.join(" ")}: ${r.stdout}`);
    }
    // Named alone, a nested package keeps using only its own package.json.
    assert.match(run(dir, "packages/ui").stdout, /out\.ts/);
  });
});
