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

/**
 * Find colour literals in a string. Returns [{ index, text }].
 */
export function findColorLiterals(str) {
  const out = [];
  if (typeof str !== "string" || str.length < 4) return out;
  // In arbitrary Tailwind values, underscores represent CSS spaces. Preserve
  // URLs, escaped underscores and variants, and keep the original offsets.
  if (str.includes("_") && str.includes("[")) {
    str = str.replace(/(?:-\[|\[[a-z-]+:)[^\s[\]]+\](?!:)/gi, (value) =>
      value.replace(/url\([^)]*\)|(?<!\\)_/gi, (part) => (part === "_" ? " " : part)),
    );
  }
  for (const m of str.matchAll(HEX_RE)) out.push({ index: m.index, text: m[0], length: m[0].length });
  for (const m of str.matchAll(FN_RE)) out.push({ index: m.index, text: `${m[1]}()`, length: m[0].length });
  return out.sort((a, b) => a.index - b.index);
}
