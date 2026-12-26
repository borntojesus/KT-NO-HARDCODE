import { findArbitraryClasses } from "../../shared/tailwind.js";
import { locInString, stringVisitor } from "../strings.js";

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid arbitrary Tailwind values (p-[13px], bg-[#123], [mask-type:luminance]); token-only values like w-[var(--sidebar)] are allowed.",
    },
    schema: [],
    messages: {
      value:
        "Arbitrary Tailwind value '{{token}}'. Use a theme token utility, or reference a token: '{{prefix}}-(--token)' / '{{prefix}}-[var(--token)]'.",
      property:
        "Arbitrary Tailwind property '{{token}}'. Add a utility or token in the theme instead of an inline property.",
      modifier:
        "Arbitrary Tailwind modifier in '{{token}}'. Use a theme modifier or reference a token with /[var(--token)].",
    },
  },
  create(context) {
    return stringVisitor((node, text) => {
      for (const hit of findArbitraryClasses(text)) {
        const prefix = hit.utility.split("-[", 1)[0];
        context.report({
          node,
          loc: locInString(context.sourceCode, node, text, hit.index, hit.token.length),
          messageId: hit.kind,
          data: { token: hit.token, prefix: prefix || "utility" },
        });
      }
    });
  },
};
