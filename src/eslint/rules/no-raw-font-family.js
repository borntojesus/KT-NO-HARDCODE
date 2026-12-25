import { isTokenFontFamily } from "../../shared/fonts.js";
import { attributeName, isNonStylingString } from "../strings.js";

export { isTokenFontFamily };

// Require a closing quote so that an opening quote before an interpolation is skipped.
const CSS_DECL_RE = /(?<![\w-])font-family\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^;}"'`]*)/gi;

function keyName(prop) {
  if (!prop.computed && prop.key.type === "Identifier") return prop.key.name;
  return staticString(prop.key);
}

function staticString(node) {
  if (!node) return null;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
  }
  return null;
}

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid raw font families (fontFamily: 'Inter', font-family: Inter); use a font token such as var(--font-sans).",
    },
    schema: [],
    messages: {
      font: "Raw font family '{{value}}'. Use a font token such as var(--font-sans) or a theme value.",
    },
  },
  create(context) {
    const reported = new Set();
    const report = (node, value) => {
      if (reported.has(node)) return;
      reported.add(node);
      context.report({ node, messageId: "font", data: { value: value.trim().slice(0, 60) } });
    };
    const checkFont = (node) => {
      if (!node) return;
      if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") {
        checkFont(node.expression);
      } else if (node.type === "ConditionalExpression") {
        checkFont(node.consequent);
        checkFont(node.alternate);
      } else if (node.type === "LogicalExpression") {
        if (node.operator !== "&&") checkFont(node.left);
        checkFont(node.right);
      } else {
        const value = staticString(node);
        if (value !== null && !isTokenFontFamily(value)) report(node, value);
      }
    };
    const checkCssText = (node, text) => {
      if (!text || !/font-family/i.test(text)) return;
      if (isNonStylingString(node)) return;
      const css = text.replace(/\/\*[\s\S]*?\*\//g, " ");
      for (const m of css.matchAll(CSS_DECL_RE)) {
        const value = m[1].trim();
        if (!value) continue; // value comes from an interpolation
        if (!isTokenFontFamily(value)) report(node, value);
      }
    };
    return {
      Property(node) {
        const name = keyName(node);
        if (name !== "fontFamily" && name !== "font-family") return;
        checkFont(node.value);
      },
      JSXAttribute(node) {
        const name = attributeName(node);
        if (name !== "fontFamily" && name !== "font-family") return;
        let v = node.value;
        if (v && v.type === "JSXExpressionContainer") v = v.expression;
        checkFont(v);
      },
      Literal(node) {
        if (typeof node.value === "string") checkCssText(node, node.value);
      },
      TemplateElement(node) {
        checkCssText(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};
