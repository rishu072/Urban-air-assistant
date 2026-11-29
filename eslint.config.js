import js from "@eslint/js";

const node = { process: "readonly", console: "readonly", fetch: "readonly", AbortSignal: "readonly", URL: "readonly", setTimeout: "readonly" };
const browser = { document: "readonly", fetch: "readonly", navigator: "readonly", FormData: "readonly" };

export default [
  js.configs.recommended,
  { files: ["**/*.js"], languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: node } },
  { files: ["public/**/*.js"], languageOptions: { globals: browser } },
  { ignores: ["node_modules/"] }
];
