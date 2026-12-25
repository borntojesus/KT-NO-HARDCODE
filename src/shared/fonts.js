import { list } from "postcss";

const CSS_WIDE = new Set(["inherit", "initial", "unset", "revert", "revert-layer"]);
const SYSTEM_FONTS = new Set(["caption", "icon", "menu", "message-box", "small-caption", "status-bar"]);

const clean = (value) => String(value).replace(/!\s*important\s*$/i, "").trim();

// Each fallback must itself be a complete var() reference.
function isTokenVar(value) {
  let match;
  while ((match = /^var\(\s*--[\w-]+\s*(?:,\s*(.+))?\)$/is.exec(value))) {
    if (!match[1]) return true;
    value = match[1].trim();
  }
  return false;
}

export function isTokenFontFamily(raw) {
  const value = clean(raw);
  return CSS_WIDE.has(value.toLowerCase()) || isTokenVar(value);
}

export function isTokenFontShorthand(raw) {
  const value = clean(raw);
  const lower = value.toLowerCase();
  if (CSS_WIDE.has(lower) || SYSTEM_FONTS.has(lower)) return true;
  // A top-level comma introduces another family. Commas in clamp() and var() are fine.
  return list.comma(value).length === 1 && isTokenVar(list.space(value).at(-1));
}
