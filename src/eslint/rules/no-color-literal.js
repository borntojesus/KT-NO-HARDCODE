import { findColorLiterals } from "../../shared/colors.js";
import { locInString, stringVisitor } from "../strings.js";

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid colour literals (hex, rgb(), hsl(), oklch(), ...) in components; use semantic token roles.",
    },
    schema: [],
    messages: {
      color:
        "Colour literal '{{text}}' in a component. Use a semantic token (var(--role), a token class or a theme value) instead.",
    },
  },
  create(context) {
    return stringVisitor((node, text) => {
      const seen = new Set();
      for (const hit of findColorLiterals(text)) {
        // Dedupe by the full source span: long calls share a cut message text.
        const key = text.slice(hit.index, hit.index + hit.length);
        if (seen.has(key)) continue;
        seen.add(key);
        context.report({
          node,
          loc: locInString(context.sourceCode, node, text, hit.index, hit.length),
          messageId: "color",
          data: { text: hit.text },
        });
      }
    });
  },
};
