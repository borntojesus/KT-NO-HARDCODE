import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findPackageRoot, loadProjectConfig, DEFAULT_ALLOW, DEFAULT_IGNORE } from "../src/shared/config.js";

function project(pkg) {
  const dir = mkdtempSync(join(tmpdir(), "nh-cfg-"));
  if (pkg !== undefined) writeFileSync(join(dir, "package.json"), typeof pkg === "string" ? pkg : JSON.stringify(pkg));
  mkdirSync(join(dir, "src", "deep"), { recursive: true });
  return dir;
}

describe("findPackageRoot", () => {
  it("walks up to the nearest package.json", () => {
    const dir = project({ name: "x" });
    try {
      assert.equal(findPackageRoot(join(dir, "src", "deep")), dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("loadProjectConfig", () => {
  it("merges project allow/ignore after the defaults", () => {
    const dir = project({ noHardcode: { allow: ["**/brand/**"], ignore: ["**/gen/**"] } });
    try {
      const c = loadProjectConfig(dir);
      assert.equal(c.root, dir);
      assert.deepEqual(c.allow, [...DEFAULT_ALLOW, "**/brand/**"]);
      assert.deepEqual(c.ignore, [...DEFAULT_IGNORE, "**/gen/**"]);
      assert.deepEqual(c.userAllow, ["**/brand/**"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("drops non-string and non-array entries", () => {
    const dir = project({ noHardcode: { allow: ["ok", 1, null, {}], ignore: "nope" } });
    try {
      const c = loadProjectConfig(dir);
      assert.deepEqual(c.userAllow, ["ok"]);
      assert.deepEqual(c.userIgnore, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("falls back to defaults on broken or non-object config", () => {
    for (const pkg of ["{ not json", { noHardcode: "yes" }, { noHardcode: null }, {}]) {
      const dir = project(pkg);
      try {
        const c = loadProjectConfig(dir);
        assert.deepEqual(c.allow, DEFAULT_ALLOW);
        assert.deepEqual(c.ignore, DEFAULT_IGNORE);
        assert.equal(c.root, dir);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });
});
