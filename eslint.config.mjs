import { defineConfig, globalIgnores } from "eslint/config";
import next from "@next/eslint-plugin-next";
import hooks from "eslint-plugin-react-hooks";
import js from "@eslint/js";
import globals from "globals";
export default defineConfig([
  globalIgnores([".next/**", "coverage/**", "out/**"]),
  {
    files: ["**/*.{js,mjs,jsx}"],
    extends: [
      js.configs.recommended,
      hooks.configs.flat.recommended,
      next.configs["core-web-vitals"],
    ],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ["src/**/*.js", "src/**/*.jsx"],
    ignores: ["src/server/**", "src/features/*/server/**"],
    rules: { "no-restricted-imports": ["error", { paths: ["mongoose"], patterns: ["node:*"] }] },
  },
]);
