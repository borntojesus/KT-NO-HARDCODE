import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// The README's editor setup: a consumer project with no-hardcode installed in
// node_modules, its own eslint.config.mjs and .stylelintrc.json importing the
// package by name, run with plain eslint / stylelint from that project.
const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const eslintBin = join(
  dirname(require.resolve("eslint/package.json")),
  "bin/eslint.js",
);
const stylelintBin = join(
  dirname(require.resolve("stylelint/package.json")),
  "bin/stylelint.mjs",
);
const run = (cwd, binPath, ...args) =>
  spawnSync(process.execPath, [binPath, ...args], { cwd, encoding: "utf8" });

function consumer(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "nh-consumer-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = {
    "package.json": JSON.stringify({
      name: "app",
      type: "module",
      noHardcode: { allow: ["src/palette.ts"] },
    }),
    "eslint.config.mjs":
      'import noHardcode from "no-hardcode/eslint";\nexport default [...noHardcode.configs.recommended];\n',
    ".stylelintrc.json": JSON.stringify({ extends: ["no-hardcode/stylelint"] }),
    "src/Card.tsx":
      'export const Card = () => <div className="bg-[#fff] p-4" style={{ fontFamily: "Inter" }} />;\n',
    "src/ok.ts": 'export const ok = "bg-primary p-4 w-[var(--sidebar)]";\n',
    "src/palette.ts": 'export const brand = "#0d8275";\n',
    "src/card.css": ".card { color: #fff; font-family: Inter; }\n",
    "src/styles/tokens/colors.css": ":root { --brand: #0d8275; }\n",
  };
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), body);
  }
  mkdirSync(join(dir, "node_modules"));
  symlinkSync(root, join(dir, "node_modules", "no-hardcode"), "dir");
  return dir;
}

describe("consumer editor configs from the README", () => {
  it("eslint.config.mjs with configs.recommended reports components, not allowed files", (t) => {
    const dir = consumer(t);
    const r = run(dir, eslintBin, "--format", "json", "src");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const results = JSON.parse(r.stdout);
    const byFile = Object.fromEntries(
      results.map((f) => [
        f.filePath.slice(dir.length + 1),
        f.messages.map((m) => m.ruleId).sort(),
      ]),
    );
    assert.deepEqual(byFile["src/Card.tsx"], [
      "no-hardcode/no-arbitrary-tailwind",
      "no-hardcode/no-color-literal",
      "no-hardcode/no-raw-font-family",
    ]);
    assert.deepEqual(byFile["src/ok.ts"], []);
    // Allowed through package.json noHardcode.allow, read from the consumer's cwd.
    assert.ok(!byFile["src/palette.ts"]?.length, JSON.stringify(byFile));
  });

  it(".stylelintrc.json extending no-hardcode/stylelint lints components and skips token files", (t) => {
    const dir = consumer(t);
    const r = run(dir, stylelintBin, "--formatter", "json", "src/**/*.css");
    assert.equal(r.status, 2, r.stdout + r.stderr);
    const results = JSON.parse(r.stderr || r.stdout);
    const byFile = Object.fromEntries(
      results.map((f) => [
        f.source.slice(dir.length + 1),
        f.warnings.map((w) => w.rule).sort(),
      ]),
    );
    assert.deepEqual(byFile["src/card.css"], [
      "color-no-hex",
      "no-hardcode/font-family-tokens",
    ]);
    assert.ok(
      !byFile["src/styles/tokens/colors.css"]?.length,
      JSON.stringify(byFile),
    );
  });
});
