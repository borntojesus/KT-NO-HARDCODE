import stylelint from "stylelint";
import { isTokenFontFamily, isTokenFontShorthand } from "../shared/fonts.js";
import { findArbitraryClasses } from "../shared/tailwind.js";

const {
  createPlugin,
  utils: { report, ruleMessages },
} = stylelint;

export { isTokenFontFamily, isTokenFontShorthand };

const fontRuleName = "no-hardcode/font-family-tokens";
const fontMessages = ruleMessages(fontRuleName, {
  rejected: (prop, value) =>
    `Raw font family in "${prop}: ${value}". Use a font token such as var(--font-sans).`,
});

const fontRule = (primary) => (root, result) => {
  if (!primary) return;
  root.walkDecls((decl) => {
    const prop = decl.prop.toLowerCase();
    if (prop !== "font-family" && prop !== "font") return;
    const ok = prop === "font" ? isTokenFontShorthand(decl.value) : isTokenFontFamily(decl.value);
    if (ok) return;
    report({
      ruleName: fontRuleName,
      result,
      node: decl,
      message: fontMessages.rejected(decl.prop, decl.value),
      word: decl.value,
    });
  });
};
fontRule.ruleName = fontRuleName;
fontRule.messages = fontMessages;
fontRule.meta = { url: "https://github.com/borntojesus/KT-NO-HARDCODE#rules" };

const twRuleName = "no-hardcode/no-arbitrary-tailwind";
const twMessages = ruleMessages(twRuleName, {
  rejected: (token) => `Arbitrary Tailwind value "${token}" in @apply. Use a theme token utility.`,
});

const twRule = (primary) => (root, result) => {
  if (!primary) return;
  root.walkAtRules("apply", (atRule) => {
    for (const hit of findArbitraryClasses(atRule.params)) {
      report({
        ruleName: twRuleName,
        result,
        node: atRule,
        message: twMessages.rejected(hit.token),
        word: hit.token,
      });
    }
  });
};
twRule.ruleName = twRuleName;
twRule.messages = twMessages;
twRule.meta = { url: "https://github.com/borntojesus/KT-NO-HARDCODE#rules" };

export const fontFamilyPlugin = createPlugin(fontRuleName, fontRule);
export const arbitraryTailwindPlugin = createPlugin(twRuleName, twRule);

export default [fontFamilyPlugin, arbitraryTailwindPlugin];
