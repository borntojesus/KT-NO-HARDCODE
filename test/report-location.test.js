import colorRule from "../src/eslint/rules/no-color-literal.js";
import tailwindRule from "../src/eslint/rules/no-arbitrary-tailwind.js";
import { tsx, file } from "./setup.js";

// Reports point at the literal or class inside the string, so file:line:col
// and GitHub annotations land on the offending text, not the string start.
const at = (messageId, line, column, endColumn) => ({ messageId, line, column, endColumn });

tsx.run("no-color-literal location", colorRule, {
  valid: [],
  invalid: [
    { code: `const c = "1px solid #ccc";`, filename: file, errors: [at("color", 1, 22, 26)] },
    {
      code: `<div style={{ color: "#ff0000", background: "rgb(1,2,3)" }} />`,
      filename: file,
      errors: [at("color", 1, 23, 30), at("color", 1, 46, 56)],
    },
    { code: "const t = `p-4 ${x} bg-[#123456]`;", filename: file, errors: [at("color", 1, 25, 32)] },
    { code: "const t = `\n  border: 1px solid #ccc\n`;", filename: file, errors: [at("color", 2, 21, 25)] },
    // Two long calls cut to the same message text are still two findings.
    {
      code: `const c = "rgba(100, 100, 100, 0.12345678901234567890123456789) rgba(100, 100, 100, 0.12345678901234567890123456788)";`,
      filename: file,
      errors: [at("color", 1, 12, 64), at("color", 1, 65, 117)],
    },
    // The   escape shifts source offsets, so the whole string is reported.
    { code: `const c = "a\\u0020#fff";`, filename: file, errors: [at("color", 1, 11, 24)] },
  ],
});

tsx.run("no-arbitrary-tailwind location", tailwindRule, {
  valid: [],
  invalid: [
    {
      code: `<div className="flex gap-2 p-[13px] text-sm" />`,
      filename: file,
      errors: [at("value", 1, 28, 36)],
    },
    {
      code: `const k = clsx("p-4", { "mt-[3px]": on });`,
      filename: file,
      errors: [at("value", 1, 26, 34)],
    },
    {
      code: `<div className="a\n  w-[13px]" />`,
      filename: file,
      errors: [at("value", 2, 3, 11)],
    },
  ],
});
