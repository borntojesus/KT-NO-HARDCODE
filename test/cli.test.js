import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const bin = join(root, "bin/no-hardcode.js");
const run = (...args) =>
  spawnSync(process.execPath, [bin, ...args], { cwd: root, encoding: "utf8" });

function tempFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "nh-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe("cli", () => {
  it("fails on the bad fixture with file:line messages", () => {
    const r = run("fixtures/bad");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /Card\.tsx:\d+:\d+ .*no-hardcode\/no-arbitrary-tailwind/,
    );
    assert.match(r.stdout, /Card\.tsx:\d+:\d+ .*no-hardcode\/no-color-literal/);
    assert.match(
      r.stdout,
      /Card\.tsx:\d+:\d+ .*no-hardcode\/no-raw-font-family/,
    );
    assert.match(r.stdout, /card\.css:\d+:\d+ .*color-no-hex/);
    assert.match(r.stdout, /card\.css:\d+:\d+ .*color-named/);
    assert.match(
      r.stdout,
      /Hero\.astro:\d+:\d+ .*no-hardcode\/no-arbitrary-tailwind/,
    );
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
    const r = run(
      "fixtures/good/public/bundle.js",
      "fixtures/good/src/generated/palette.ts",
    );
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 0 file\(s\) checked/);
    assert.match(
      r.stderr,
      /note: fixtures\/good\/public\/bundle\.js not checked: matches default ignore glob "\{build,out,public\}\/\*\*"/,
    );
    assert.match(
      r.stderr,
      /note: fixtures\/good\/src\/generated\/palette\.ts not checked: matches noHardcode\.ignore glob "src\/generated\/\*\*"/,
    );
  });

  it("names the allow glob for a named token directory or file", () => {
    const r = run(
      "fixtures/good/src/styles/tokens",
      "fixtures/good/src/app/globals.css",
      "fixtures/good/src/components",
    );
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stderr,
      /note: fixtures\/good\/src\/styles\/tokens not checked: matches default allow \(token files\) glob "\*\*\/tokens\/\*\*"/,
    );
    assert.match(
      r.stderr,
      /note: fixtures\/good\/src\/app\/globals\.css not checked: matches noHardcode\.allow \(token files\) glob "src\/app\/globals\.css"/,
    );
    assert.doesNotMatch(r.stderr, /src\/components not checked/);
    assert.doesNotMatch(r.stdout, /ok, 0 file/);
  });

  it("keeps stdout valid JSON when a named path is excluded", () => {
    const r = run("--format", "json", "fixtures/good/src/generated/palette.ts");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(JSON.parse(r.stdout).checked, 0);
    assert.match(r.stderr, /not checked/);
  });

  it("does not say a directory is skipped when its files are still linted", (t) => {
    const dir = tempFixture(t);
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ noHardcode: { ignore: ["**/legacy/"] } }),
    );
    // default allow "**/theme/tokens*" matches "src/theme/tokens-v2/" but not the files in it
    mkdirSync(join(dir, "src/theme/tokens-v2"), { recursive: true });
    writeFileSync(
      join(dir, "src/theme/tokens-v2/a.css"),
      ".a { color: #f00; }\n",
    );
    mkdirSync(join(dir, "src/legacy"), { recursive: true });
    writeFileSync(
      join(dir, "src/legacy/a.ts"),
      'export const a = "#ff0000";\n',
    );
    for (const sub of ["src/theme/tokens-v2", "src/legacy"]) {
      const r = run(join(dir, sub));
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.doesNotMatch(r.stderr, /not checked/);
    }
    // named twice, the second walk adds nothing new but the files are still checked
    const r = run(join(dir, "src"), join(dir, "src/theme/tokens-v2"));
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.doesNotMatch(r.stderr, /not checked/);
  });

  it("does not print a note for a normal run", () => {
    const r = run("fixtures/good");
    assert.doesNotMatch(r.stderr, /not checked/);
  });

  describe("empty runs", () => {
    it("warns when a directory holds nothing to lint, exit code stays 0", (t) => {
      const dir = tempFixture(t);
      writeFileSync(join(dir, "package.json"), "{}");
      mkdirSync(join(dir, "docs"));
      writeFileSync(join(dir, "docs", "a.md"), "# hi\n");
      const r = run(dir);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(
        r.stderr,
        /warning: no files to check in .* \(looked for \.js .*\.svelte outside the ignore\/allow globs\); check the path\./,
      );
      assert.match(r.stdout, /ok, 0 file\(s\) checked/);
    });

    it("notes a named file of an unsupported type instead of the generic warning", (t) => {
      const dir = tempFixture(t);
      writeFileSync(join(dir, "package.json"), "{}");
      writeFileSync(join(dir, "README.md"), "# hi\n");
      writeFileSync(join(dir, "Makefile"), "all:\n");
      const r = run(join(dir, "README.md"), join(dir, "Makefile"));
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(
        r.stderr,
        /README\.md not checked: \.md files are not linted \(supported: \.js /,
      );
      assert.match(
        r.stderr,
        /Makefile not checked: files without an extension are not linted/,
      );
      assert.doesNotMatch(r.stderr, /no files to check/);
    });

    it("does not add the warning when every target already has a note", () => {
      const r = run("fixtures/good/src/generated");
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stderr, /not checked: matches noHardcode\.ignore/);
      assert.doesNotMatch(r.stderr, /no files to check/);
    });

    it("warns when one of several targets is empty but nothing was checked", (t) => {
      const dir = tempFixture(t);
      writeFileSync(join(dir, "package.json"), "{}");
      const r = run("fixtures/good/src/generated", dir);
      assert.match(r.stderr, /no files to check/);
    });

    it("keeps JSON on stdout clean", (t) => {
      const dir = tempFixture(t);
      writeFileSync(join(dir, "package.json"), "{}");
      const r = run("--format", "json", dir);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.equal(JSON.parse(r.stdout).checked, 0);
      assert.match(r.stderr, /no files to check/);
    });

    it("stays quiet when files were checked", () => {
      assert.doesNotMatch(run("fixtures/good").stderr, /no files to check/);
    });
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
    const r = run(
      "fixtures/bad/src/components/cn.ts",
      "fixtures/good/src/app/globals.css",
    );
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 1 file\(s\) checked/);
  });

  it("counts each Astro file once across both linters", () => {
    const r = run("fixtures/good/src/components/Hero.astro");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 1 file\(s\) checked/);
  });

  it("checks each file once for overlapping targets", () => {
    const r = run(
      "fixtures/good/src/components/Card.tsx",
      "fixtures/good/src/components/./Card.tsx",
    );
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok, 1 file\(s\) checked/);
  });

  it("does not prune a directory when only its file named x is ignored", (t) => {
    const dir = tempFixture(t);
    mkdirSync(join(dir, "src"));
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ noHardcode: { ignore: ["src/x"] } }),
    );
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

  it("rejects unknown flags with exit code 2 and prints the version", () => {
    assert.equal(run("--bogus").status, 2);
    assert.match(run("--version").stdout, /^\d+\.\d+\.\d+/);
  });

  it("exits 2 for a missing path", () => {
    assert.equal(run("fixtures/nope").status, 2);
  });

  it("checks source folders named build/out/public below the root", () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-"));
    try {
      writeFileSync(join(dir, "package.json"), "{}");
      mkdirSync(join(dir, "src/build"), { recursive: true });
      writeFileSync(
        join(dir, "src/build/Bad.tsx"),
        'export const a = "#ff0000";\n',
      );
      mkdirSync(join(dir, "build"));
      writeFileSync(join(dir, "build/out.js"), 'export const a = "#ff0000";\n');
      const r = spawnSync(process.execPath, [bin, dir], { encoding: "utf8" });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /src\/build\/Bad\.tsx/);
      assert.doesNotMatch(r.stdout, /build\/out\.js/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("prints GitHub annotations with --format github", () => {
    const r = run("--format", "github", "fixtures/bad");
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /^::error file=fixtures\/bad\/[^,]+,line=\d+,col=\d+,title=/m,
    );
    assert.equal(run("--format=github", "fixtures/good").status, 0);
    assert.equal(run("--format", "xml", "fixtures/good").status, 2);
    assert.equal(run("--format").status, 2);
  });

  it("prints one parseable JSON document with --format json", () => {
    const bad = run("--format", "json", "fixtures/bad");
    assert.equal(bad.status, 1);
    const doc = JSON.parse(bad.stdout);
    assert.equal(doc.total, doc.problems.length);
    assert.ok(doc.total > 0 && doc.checked > 0);
    assert.equal(
      Object.values(doc.counts).reduce((a, b) => a + b, 0),
      doc.total,
    );
    assert.ok(doc.counts["color-no-hex"] > 0);
    assert.match(doc.problems[0].file, /^fixtures\/bad\//);
    const good = run("--format=json", "fixtures/good");
    assert.equal(good.status, 0);
    assert.deepEqual(JSON.parse(good.stdout).problems, []);
  });

  it("anchors apps/*/build but lints apps/*/src/build", () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-"));
    try {
      writeFileSync(join(dir, "package.json"), "{}");
      mkdirSync(join(dir, "apps/web/build"), { recursive: true });
      mkdirSync(join(dir, "apps/web/src/build"), { recursive: true });
      writeFileSync(
        join(dir, "apps/web/build/o.js"),
        'export const a = "#ff0000";\n',
      );
      writeFileSync(
        join(dir, "apps/web/src/build/B.js"),
        'export const a = "#ff0000";\n',
      );
      const r = spawnSync(process.execPath, [bin, dir], { encoding: "utf8" });
      assert.equal(r.status, 1);
      assert.match(r.stdout, /src\/build\/B\.js/);
      assert.doesNotMatch(r.stdout, /web\/build\/o\.js/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("warns on stderr when noHardcode.allow is not an array", () => {
    const dir = mkdtempSync(join(tmpdir(), "nh-"));
    try {
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({ noHardcode: { allow: "src/x" } }),
      );
      const r = spawnSync(process.execPath, [bin, dir], { encoding: "utf8" });
      assert.match(r.stderr, /noHardcode\.allow/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("--strict and skipped .astro", () => {
    // A temp project with no node_modules, so astro-eslint-parser is missing.
    function astroProject(t) {
      const dir = tempFixture(t);
      writeFileSync(join(dir, "package.json"), '{"name":"nh-astro-strict"}');
      writeFileSync(join(dir, "Page.astro"), '<div class="p-4">hi</div>\n');
      return dir;
    }
    const runIn = (dir, ...args) =>
      spawnSync(process.execPath, [bin, ...args], {
        cwd: dir,
        encoding: "utf8",
      });

    it("warns but exits 0 without --strict", (t) => {
      const r = runIn(astroProject(t));
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stderr, /warning: 1 \.astro file\(s\)/);
      assert.match(r.stdout, /no-hardcode: ok/);
    });

    it("exits 1 with --strict and says why", (t) => {
      const r = runIn(astroProject(t), "--strict");
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stderr, /--strict: 1 \.astro file\(s\) not fully checked/);
      assert.match(r.stdout, /failed \(--strict\)/);
      assert.doesNotMatch(r.stdout, /no-hardcode: ok/);
    });

    it("reports skipped in JSON and fails with --strict", (t) => {
      const dir = astroProject(t);
      const plain = runIn(dir, "--format", "json");
      assert.equal(plain.status, 0, plain.stderr);
      assert.equal(JSON.parse(plain.stdout).skipped, 1);
      const strict = runIn(dir, "--format", "json", "--strict");
      assert.equal(strict.status, 1, strict.stderr);
      assert.equal(JSON.parse(strict.stdout).skipped, 1);
    });

    it("prints a GitHub annotation with --strict --format github", (t) => {
      const r = runIn(astroProject(t), "--strict", "--format=github");
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(
        r.stdout,
        /^::error title=no-hardcode --strict::1 \.astro file\(s\)/m,
      );
    });

    it("counts a parser that fails to load as skipped under --strict", (t) => {
      const dir = astroProject(t);
      const pkg = join(dir, "node_modules", "astro-eslint-parser");
      mkdirSync(pkg, { recursive: true });
      writeFileSync(
        join(pkg, "package.json"),
        '{"name":"astro-eslint-parser","main":"x.js"}',
      );
      writeFileSync(join(pkg, "x.js"), 'throw new Error("broken parser");\n');
      const r = runIn(dir, "--strict", "--format", "json");
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(JSON.parse(r.stdout).skipped, 1);
      assert.match(r.stderr, /cannot load astro-eslint-parser: broken parser/);
    });

    it("tells a missing parser apart from a broken one", (t) => {
      const missing = runIn(astroProject(t), "--strict", "--format", "github");
      assert.match(
        missing.stderr,
        /scripts\/markup skipped \(install astro-eslint-parser in the project\)/,
      );
      assert.match(
        missing.stdout,
        /not fully checked: install astro-eslint-parser in the project$/m,
      );

      const dir = astroProject(t);
      const pkg = join(dir, "node_modules", "astro-eslint-parser");
      mkdirSync(pkg, { recursive: true });
      writeFileSync(
        join(pkg, "package.json"),
        '{"name":"astro-eslint-parser","main":"x.js"}',
      );
      writeFileSync(join(pkg, "x.js"), 'throw new Error("broken parser");\n');
      const broken = runIn(dir, "--strict", "--format", "github");
      assert.equal(broken.status, 1, broken.stdout + broken.stderr);
      assert.match(
        broken.stderr,
        /skipped \(astro-eslint-parser is installed but fails to load/,
      );
      assert.match(
        broken.stderr,
        /--strict: 1 \.astro file\(s\) not fully checked; astro-eslint-parser is installed but fails to load/,
      );
      assert.doesNotMatch(
        broken.stderr + broken.stdout,
        /install astro-eslint-parser in the project/,
      );
      assert.match(
        broken.stdout,
        /^::error title=no-hardcode --strict::.*fails to load/m,
      );
    });

    it("says when the parser loads without parseForESLint", (t) => {
      const dir = astroProject(t);
      const pkg = join(dir, "node_modules", "astro-eslint-parser");
      mkdirSync(pkg, { recursive: true });
      writeFileSync(
        join(pkg, "package.json"),
        '{"name":"astro-eslint-parser","type":"module","main":"x.js"}',
      );
      writeFileSync(join(pkg, "x.js"), "export const version = 0;\n");
      const r = runIn(dir, "--strict");
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stderr, /has no parseForESLint export/);
      assert.doesNotMatch(r.stderr, /cannot load/);
    });

    it("rejects --strict as a --format value", (t) => {
      const r = runIn(astroProject(t), "--format", "--strict");
      assert.equal(r.status, 2, r.stdout + r.stderr);
      assert.match(r.stderr, /unknown format: --strict/);
    });

    it("passes --strict when the parser is installed (fixtures)", () => {
      const r = run("--strict", "fixtures/good");
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const bad = run("--strict", "--format", "json", "fixtures/bad");
      assert.equal(JSON.parse(bad.stdout).skipped, 0);
    });
  });
});
