import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

test("CI workflow runs tests and both fixture checks with frozen lockfile", () => {
  assert.match(ci, /pnpm install --frozen-lockfile/);
  assert.match(ci, /pnpm test/);
  assert.match(ci, /fixtures\/bad/);
  assert.match(ci, /lint:fixtures/);
});

test("CI uses the Node range declared in package.json engines", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const min = Number(pkg.engines.node.match(/(\d+)/)[1]);
  const node = Number(ci.match(/node-version:\s*(\d+)/)[1]);
  assert.ok(node >= min);
});

test("CI runs the suite against ESLint 9 as well as 10", () => {
  assert.match(ci, /eslint: \["10", "9"\]/);
  assert.match(ci, /pnpm add "eslint@\^\$\{\{ matrix\.eslint \}\}\.30"/);
  assert.match(ci, /if: matrix\.eslint != '10'/);
});
