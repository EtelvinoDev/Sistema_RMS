import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules", "storage"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.node },
    rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_|^(req|res|next)$" }], eqeqeq: "error", "prefer-const": "error", "no-var": "error" },
  },
];
