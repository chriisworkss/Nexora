import js from '@eslint/js';
import globals from 'globals';
import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
export default [
  {ignores:['dist/**','node_modules/**','playwright-report/**','test-results/**']},
  js.configs.recommended,
  ...ts.configs.recommended,
  {languageOptions:{globals:{...globals.browser,...globals.node}}},
  {files:['**/*.tsx'],plugins:{'react-hooks':hooks},rules:hooks.configs.recommended.rules}
];
