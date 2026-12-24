/**
 * Tailwind class parsing for the "no arbitrary values" rule.
 *
 * A class like `md:hover:!-mt-[13px]` is split on `:` outside brackets and
 * parentheses; everything before the last part is a variant (variants may use
 * brackets freely: `data-[state=open]:`, `[&>svg]:`, `max-[600px]:`), only the
 * final utility is checked.
 */
import { findColorLiterals } from "./colors.js";

const ARBITRARY_VALUE_RE = /^[a-z][a-z0-9-]*-\[(.+)\]$/;
const ARBITRARY_PROPERTY_RE = /^\[(?:--[\w-]+|[a-z-]+):(.+)\]$/;
// Only recognise slash modifiers on text and colour utilities. Other strings
// with the same shape include route templates such as "blog-posts/[slug]".
const MODIFIABLE_UTILITY_RE =
  /^(?:text|bg|border|divide|outline|ring|shadow|decoration|placeholder|accent|caret|fill|stroke|from|via|to)-(?:[\w-]+|\((?:[a-z-]+:)?--[\w-]+\))$/;

/** Split on a separator character, ignoring separators inside [] and (). */
export function splitOutside(str, sep) {
  const parts = [];
  let depth = 0;
  let cur = "";
  let quote = null;
  for (const ch of str) {
    if (quote) {
      if (ch === quote) quote = null;
      cur += ch;
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth = Math.max(0, depth - 1);
    if (ch === sep && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  return parts;
}

/** The final utility of a class token, with `!` and negative `-` stripped. */
export function finalUtility(token) {
  const parts = splitOutside(token, ":");
  let util = parts[parts.length - 1];
  util = util.replace(/^!/, "").replace(/!$/, "").replace(/^-/, "");
  return util;
}

// Viewport units at 100 are "the whole screen", not a design value.
const FULL_VIEWPORT = /^100(?:vh|vw|dvh|dvw|svh|svw|lvh|lvw|%)$/;
const MATH_FNS = new Set(["calc", "min", "max", "clamp"]);

/**
 * True when the bracket content only references tokens:
 * - contains at least one `var(--name)` (no fallback, or a fallback that is itself var())
 * - everything else is calc/min/max/clamp, + - * / , ( ), unitless numbers,
 *   `0`, `100%` or a full-viewport unit (100vh, 100dvh, 100vw ...).
 * Raw lengths (px, rem, em, ...), colours, font names and keywords fail.
 */
export function isTokenOnlyValue(raw) {
  // CSS function and unit names are case-insensitive. We only validate the
  // shape of custom property names, whose underscores Tailwind preserves.
  let v = raw.toLowerCase().replace(/(var\(--[\w-]+)|_/g, (_, name) => name ?? " ").trim();
  v = v.replace(/^[a-z-]+:(?=.*var\()/, ""); // type hint: `length:var(--x)`
  if (!v.includes("var(--") || v.includes("\0")) return false;
  if (findColorLiterals(v).length) return false;
  // Collapse inner calls first, using a marker that cannot be a literal fallback.
  let prev;
  do {
    prev = v;
    v = v.replace(/var\(\s*--[\w-]+\s*(?:,\s*\0\s*)?\)/g, "\0");
  } while (v !== prev);
  if (v.includes("var(")) return false; // var with a literal fallback
  const tokens = v.match(/[a-z]+(?=\()|[0-9.]+[a-z%]*|\0|[()+\-*/,]|\S+/g) ?? [];
  for (const t of tokens) {
    if (t === "\0" || /^[()+\-*/,]$/.test(t)) continue;
    if (MATH_FNS.has(t)) continue;
    if (/^[0-9.]+$/.test(t)) continue; // unitless number / multiplier
    if (FULL_VIEWPORT.test(t)) continue;
    return false;
  }
  return true;
}

/**
 * Inspect one class token. Returns null when fine, or
 * { kind: "value" | "property" | "modifier", utility } for a forbidden value.
 */
export function checkClassToken(token) {
  if (!token || token.length < 4 || !token.includes("[")) return null;
  const util = finalUtility(token);
  const [base, suffix, extra] = splitOutside(util, "/");
  if (extra !== undefined) return null;
  const modifier = suffix?.match(/^\[(.+)\]$/);
  if (suffix !== undefined && !modifier && !/^[\w.%()-]+$/.test(suffix)) return null;
  const property = base.match(ARBITRARY_PROPERTY_RE);
  const value = property ?? base.match(ARBITRARY_VALUE_RE);
  if (value && !isTokenOnlyValue(value[1])) {
    return { kind: property ? "property" : "value", utility: util };
  }
  if (modifier && (value || MODIFIABLE_UTILITY_RE.test(base)) && !isTokenOnlyValue(modifier[1])) {
    return { kind: "modifier", utility: util };
  }
  return null;
}

/** Check every whitespace-separated token in a string. */
export function findArbitraryClasses(str) {
  if (typeof str !== "string" || !str.includes("[")) return [];
  const out = [];
  for (const m of str.matchAll(/\S+/g)) {
    const hit = checkClassToken(m[0]);
    if (hit) out.push({ ...hit, token: m[0], index: m.index });
  }
  return out;
}
