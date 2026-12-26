import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importFromProject, importFromProjectDetailed } from "../src/shared/resolve.js";

function fake(dir, name, pkg, files) {
  const p = join(dir, "node_modules", name);
  mkdirSync(p, { recursive: true });
  writeFileSync(join(p, "package.json"), typeof pkg === "string" ? pkg : JSON.stringify(pkg));
  for (const [f, body] of Object.entries(files)) writeFileSync(join(p, f), body);
}

describe("importFromProject", () => {
  it("resolves an ESM package via exports from a parent node_modules", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-res-"));
    try {
      fake(dir, "pkg-a", { name: "pkg-a", type: "module", exports: { ".": { import: "./esm.js" } } }, { "esm.js": "export const v = 1;" });
      mkdirSync(join(dir, "a", "b"), { recursive: true });
      const mod = await importFromProject("pkg-a", join(dir, "a", "b"));
      assert.equal(mod.v, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("falls back to main and then index.js", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-res-"));
    try {
      fake(dir, "pkg-b", { name: "pkg-b", type: "module", main: "m.js" }, { "m.js": "export const v = 2;" });
      fake(dir, "pkg-c", { name: "pkg-c", type: "module" }, { "index.js": "export const v = 3;" });
      assert.equal((await importFromProject("pkg-b", dir)).v, 2);
      assert.equal((await importFromProject("pkg-c", dir)).v, 3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("returns null when missing or when the package is broken", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-res-"));
    try {
      fake(dir, "pkg-bad", "{ not json", {});
      assert.equal(await importFromProject("pkg-missing-xyz", dir), null);
      assert.equal(await importFromProject("pkg-bad", dir), null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("importFromProjectDetailed", () => {
  it("returns dir: null when missing and the package dir plus error when broken", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-res-"));
    try {
      const missing = await importFromProjectDetailed("pkg-none-xyz", dir);
      assert.deepEqual(missing, { mod: null, dir: null });
      fake(dir, "pkg-broken", { name: "pkg-broken", main: "x.js" }, { "x.js": 'throw new Error("boom");' });
      const broken = await importFromProjectDetailed("pkg-broken", dir);
      assert.equal(broken.mod, null);
      assert.equal(broken.dir, join(dir, "node_modules", "pkg-broken"));
      assert.match(broken.error.message, /boom/);
      fake(dir, "pkg-ok", { name: "pkg-ok", type: "module", main: "m.js" }, { "m.js": "export const v = 3;" });
      const ok = await importFromProjectDetailed("pkg-ok", dir);
      assert.equal(ok.mod.v, 3);
      assert.equal(ok.dir, join(dir, "node_modules", "pkg-ok"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
