import js from "@eslint/js";
import globals from "globals";

const strictRules = {
  eqeqeq: ["error", "always"],
  "no-var": "error",
  "prefer-const": "error",
  "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
};

export default [
  {
    ignores: [
      "node_modules/",
      "public/css/",
      // Material de ejercicios con errores a propósito (ver docs/ai/ejercicios/bugs/ground-truth.json)
      "docs/ai/ejercicios/bugs/",
      "docs/ai/ejercicios/candidatos/_control-negativo/",
      // Soluciones de los asistentes y de la persona (sin IA): se conservan tal cual como
      // evidencia del experimento y se evalúan con tests, no con el linter
      "docs/ai/ejercicios/candidatos/",
    ],
  },
  js.configs.recommended,
  {
    files: ["public/js/**/*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.browser } },
    rules: strictRules,
  },
  {
    files: ["test/**/*.{js,mjs}", "tools/**/*.mjs", "server/**/*.js", "api/**/*.js", "docs/ai/**/*.{js,mjs}", "eslint.config.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node } },
    rules: strictRules,
  },
  {
    files: ["**/*.cjs"],
    languageOptions: { ecmaVersion: 2023, sourceType: "commonjs", globals: { ...globals.node } },
    rules: strictRules,
  },
];
