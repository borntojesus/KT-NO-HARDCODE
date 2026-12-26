/** Colour-literal detection shared by the ESLint rules. */

export const COLOR_FUNCTIONS = [
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "oklch",
  "oklab",
  "lab",
  "lch",
  "hwb",
  "color",
];

// A hex colour as a standalone token: not glued to a word, a path, an entity
// (`&#123;`) or a URL fragment (`/#abc`, `url('#abc')`). 3, 4, 6 or 8 hex digits.
const HEX_RE = /(?<![\w#&/.\-$@])(?<!\burl\(\s*['"]?)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi;
const FN_RE = new RegExp(`(?<![\\w-])(${COLOR_FUNCTIONS.join("|")})\\(`, "gi");

// Longest colour call shown whole in a message; longer ones are cut with "...".
const MAX_CALL = 48;

// End (index after ")") of every "(" in `str`, -1 when the string ends before
// it closes (a template quasi such as `rgb(${r}, 0, 0)`). One pass, so a string
// with many unclosed calls stays linear.
function closingParens(str) {
  const ends = new Map();
  const open = [];
  for (let i = 0; i < str.length; i++) {
    if (str[i] === "(") open.push(i);
    else if (str[i] === ")" && open.length) ends.set(open.pop(), i + 1);
  }
  for (const i of open) ends.set(i, -1);
  return ends;
}

/**
 * Find colour literals in a string. Returns [{ index, length, text }]:
 * `length` covers the hex literal or the whole call (only "rgb(" when the
 * call is not closed in this string), `text` is what a message shows (long
 * calls cut, so two hits can share it: compare the source span, not `text`).
 */
export function findColorLiterals(str) {
  const out = [];
  if (typeof str !== "string" || str.length < 4) return out;
  // In arbitrary Tailwind values, underscores represent CSS spaces. Preserve
  // URLs, escaped underscores and variants, and keep the original offsets.
  const original = str;
  if (str.includes("_") && str.includes("[")) {
    str = str.replace(/(?:-\[|\[[a-z-]+:)[^\s[\]]+\](?!:)/gi, (value) =>
      value.replace(/url\([^)]*\)|(?<!\\)_/gi, (part) => (part === "_" ? " " : part)),
    );
  }
  for (const m of str.matchAll(HEX_RE)) out.push({ index: m.index, text: m[0], length: m[0].length });
  let ends;
  for (const m of str.matchAll(FN_RE)) {
    ends ??= closingParens(str);
    const end = ends.get(m.index + m[0].length - 1);
    if (end < 0) {
      out.push({ index: m.index, text: `${m[1]}()`, length: m[0].length });
      continue;
    }
    // Show the source spelling (rgb(0_0_0) in a Tailwind value), not the spaced copy.
    const call = original.slice(m.index, end);
    const text = call.length > MAX_CALL ? `${call.slice(0, MAX_CALL - 3)}...` : call;
    out.push({ index: m.index, text, length: end - m.index });
  }
  return out.sort((a, b) => a.index - b.index);
}
