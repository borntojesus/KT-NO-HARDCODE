import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ESLint } from "eslint";
import { createAstroConfig, createRecommended } from "no-hardcode/eslint";

// A root eslint.config with one createRecommended({ cwd }) per package: each
// package's noHardcode globs must apply to that package only.
// ESLint notices without a ruleId ("no matching configuration") are dropped.
function monorepo(t) {
  const root = mkdtempSync(join(tmpdir(), "nh-mono-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "package.json"), '{"name":"mono","private":true}');
  for (const [name, allow] of [["web", ["src/brand.ts"]], ["admin", []]]) {
    const dir = join(root, "packages", name);
    mkdirSync(join(dir, "src"), { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, noHardcode: { allow } }));
    writeFileSync(join(dir, "src/brand.ts"), 'export const brand = "#0d8275";\n');
  }
  return root;
}

async function lint(root, config, files) {
  const eslint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: config, ignore: false });
  const results = await eslint.lintFiles(files.map((f) => join(root, f)));
  return Object.fromEntries(
    results.map((r) => [r.filePath.slice(root.length + 1), r.messages.map((m) => m.ruleId).filter(Boolean)]),
  );
}

describe("createRecommended({ cwd }) in a monorepo", () => {
  it("applies each package's allow list relative to that package", async (t) => {
    const root = monorepo(t);
    const config = [
      ...createRecommended({ cwd: join(root, "packages/web") }),
      ...createRecommended({ cwd: join(root, "packages/admin") }),
    ];
    const out = await lint(root, config, ["packages/web/src/brand.ts", "packages/admin/src/brand.ts"]);
    assert.deepEqual(out["packages/web/src/brand.ts"], []);
    assert.deepEqual(out["packages/admin/src/brand.ts"], ["no-hardcode/no-color-literal"]);
  });

  it("sets basePath to the package root only when cwd is given", (t) => {
    const root = monorepo(t);
    assert.equal(createRecommended({ cwd: join(root, "packages/web/src") })[0].basePath, join(root, "packages/web"));
    assert.equal(createAstroConfig({ cwd: join(root, "packages/web") })[0].basePath, join(root, "packages/web"));
    assert.equal("basePath" in createRecommended()[0], false);
    assert.equal("basePath" in createAstroConfig()[0], false);
  });

  it("does not lint other packages with a package's config", async (t) => {
    const root = monorepo(t);
    const out = await lint(root, createRecommended({ cwd: join(root, "packages/web") }), ["packages/admin/src/brand.ts"]);
    assert.deepEqual(out["packages/admin/src/brand.ts"], []);
  });
});
