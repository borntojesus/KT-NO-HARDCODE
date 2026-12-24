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
    assert.deepEqual(texts("rgb(0 0 0) HSL(1 2% 3%) oklch(1 0 0)"), ["rgb()", "HSL()", "oklch()"]);
    assert.deepEqual(texts("my-rgb(1) xrgb(1) var(--c)"), []);
  });
  it("returns matches sorted by position", () => {
    assert.deepEqual(texts("rgb(1,2,3) #fff"), ["rgb()", "#fff"]);
    assert.deepEqual(texts("#fff rgb(1,2,3)"), ["#fff", "rgb()"]);
  });
  it("is safe on non-strings and short input", () => {
    assert.deepEqual(findColorLiterals(undefined), []);
    assert.deepEqual(findColorLiterals(42), []);
    assert.deepEqual(findColorLiterals("#ab"), []);
  });
});
