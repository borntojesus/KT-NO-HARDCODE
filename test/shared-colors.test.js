import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findColorLiterals } from "../src/shared/colors.js";

const texts = (s) => findColorLiterals(s).map((m) => m.text);

describe("findColorLiterals", () => {
  it("finds 3/4/6/8 digit hex colours with their index", () => {
    assert.deepEqual(texts("a #fff b #ffff c #ffffff d #ffffffff"), ["#fff", "#ffff", "#ffffff", "#ffffffff"]);
    assert.equal(findColorLiterals("x #abc")[0].index, 2);
  });
  it("ignores 5/7 digit hex, ids glued to words, entities and URL fragments", () => {
    assert.deepEqual(texts("#12345 #1234567 id#abc &#123; /#abc http://x/#fff"), []);
  });
  it("finds colour functions case-insensitively, not look-alikes", () => {
    assert.deepEqual(texts("rgb(0 0 0) HSL(1 2% 3%) oklch(1 0 0)"), ["rgb(0 0 0)", "HSL(1 2% 3%)", "oklch(1 0 0)"]);
    assert.deepEqual(texts("my-rgb(1) xrgb(1) var(--c)"), []);
  });
  it("returns matches sorted by position", () => {
    assert.deepEqual(texts("rgb(1,2,3) #fff"), ["rgb(1,2,3)", "#fff"]);
    assert.deepEqual(texts("#fff rgb(1,2,3)"), ["#fff", "rgb(1,2,3)"]);
  });
  it("is safe on non-strings and short input", () => {
    assert.deepEqual(findColorLiterals(undefined), []);
    assert.deepEqual(findColorLiterals(42), []);
    assert.deepEqual(findColorLiterals("#ab"), []);
  });
});

describe("findColorLiterals call text", () => {
  it("shows the whole call, with nested parentheses", () => {
    assert.deepEqual(texts("background: rgb(calc(1 + 2) 0 0) / 1"), ["rgb(calc(1 + 2) 0 0)"]);
    assert.equal(findColorLiterals("x rgb(1 2 3) y")[0].length, "rgb(1 2 3)".length);
  });
  it("keeps the source spelling of Tailwind underscores", () => {
    assert.deepEqual(texts("[border:1px_solid_rgb(0_0_0)]"), ["rgb(0_0_0)"]);
  });
  it("falls back to name() for a call the string does not close", () => {
    const [hit] = findColorLiterals("color: rgb(");
    assert.deepEqual([hit.text, hit.length], ["rgb()", 4]);
  });
  it("cuts very long calls", () => {
    const [hit] = findColorLiterals(`color(display-p3 ${"0.123456 ".repeat(8)})`);
    assert.ok(hit.text.endsWith("...") && hit.text.length === 48);
    assert.ok(hit.length > 48);
  });
  it("matches nested and unclosed calls like a paren scan", () => {
    const hits = findColorLiterals("rgb( hsl(from rgb(1 2 3) h s l)");
    assert.deepEqual(hits.map((h) => h.text), ["rgb()", "hsl(from rgb(1 2 3) h s l)", "rgb(1 2 3)"]);
  });
  it("stays linear on a string of many unclosed calls", () => {
    const start = performance.now();
    assert.equal(findColorLiterals("rgb(".repeat(50000)).length, 50000);
    assert.ok(performance.now() - start < 1000, "took over a second");
  });
});
