/**
 * Shared string-visiting logic for the no-hardcode ESLint rules.
 * Visits every string Literal and template quasi, skipping places where a
 * string is a path or an identifier rather than styling.
 */

export const SKIP_ATTRIBUTES = new Set([
  "href",
  "id",
  "to",
  "htmlFor",
  "for",
  "xlinkHref",
  "xlink:href",
  "src",
  "srcSet",
  "action",
  "formAction",
  "key",
]);

export function attributeName(attr) {
  const n = attr && attr.name;
  if (!n) return null;
  if (n.type === "JSXIdentifier") return n.name;
  if (n.type === "JSXNamespacedName") return `${n.namespace.name}:${n.name.name}`;
  if (typeof n.name === "string") return n.name;
  return null;
}

const ATTRIBUTE_TYPES = new Set([
  "JSXAttribute",
  "AstroShorthandAttribute",
  "AstroTemplateLiteralAttribute",
]);

// Follow values through wrappers and choices, but not conditions or nested calls.
function valueExpression(node) {
  while (node.parent) {
    const p = node.parent;
    if (
      p.type === "TemplateLiteral" ||
      p.type === "JSXExpressionContainer" ||
      p.type === "LogicalExpression" ||
      (p.type === "ConditionalExpression" && p.test !== node) ||
      p.type === "TSAsExpression" ||
      p.type === "TSSatisfiesExpression" ||
      p.type === "TSTypeAssertion" ||
      p.type === "TSNonNullExpression"
    ) {
      node = p;
    } else break;
  }
  return node;
}

/** True when the string is a module path or the value of a skipped attribute. */
export function isNonStylingString(node) {
  const target = valueExpression(node);
  const p = target.parent;
  if (!p) return false;
  if (ATTRIBUTE_TYPES.has(p.type)) return SKIP_ATTRIBUTES.has(attributeName(p));
  switch (p.type) {
    case "ImportDeclaration":
    case "ExportNamedDeclaration":
    case "ExportAllDeclaration":
    case "ImportExpression":
    case "ImportAttribute":
    case "TSExternalModuleReference":
    case "TSImportType":
    case "TSModuleDeclaration":
      return true;
    case "CallExpression": {
      if (p.arguments[0] !== target) return false;
      const { callee } = p;
      if (callee.type === "Identifier") return callee.name === "require";
      return (
        callee.type === "MemberExpression" &&
        !callee.computed &&
        callee.object.type === "Identifier" &&
        callee.object.name === "require" &&
        callee.property.name === "resolve"
      );
    }
    default:
      // Object keys are checked on purpose: clsx/cn/class:list objects use
      // class strings as keys ({ "bg-[#fff]": active }).
      return false;
  }
}

/**
 * Build a visitor that calls `check(node, text)` for every styling string.
 */
export function stringVisitor(check) {
  return {
    Literal(node) {
      if (typeof node.value !== "string") return;
      if (isNonStylingString(node)) return;
      check(node, node.value);
    },
    TemplateElement(node) {
      const text = node.value.cooked ?? node.value.raw;
      if (!text) return;
      if (isNonStylingString(node)) return;
      check(node, text);
    },
  };
}

/**
 * Location of `length` characters at `index` of a string node's value, so a
 * report points at the literal or class itself, not at the start of a long
 * className. Falls back to the whole node when the source differs from the
 * value (escapes such as `#` or `&amp;`), where offsets cannot be mapped.
 */
export function locInString(sourceCode, node, value, index, length) {
  const [start, end] = node.range ?? [];
  if (start === undefined) return node.loc;
  const text = sourceCode.text.slice(start, end);
  // The value starts right after its opening quote, backtick or `}` (or at
  // once, for an unquoted attribute); anywhere else means escapes moved it.
  const at = text.indexOf(value);
  if (at < 0 || at > 1) return node.loc;
  const from = start + at + index;
  return { start: sourceCode.getLocFromIndex(from), end: sourceCode.getLocFromIndex(from + length) };
}
