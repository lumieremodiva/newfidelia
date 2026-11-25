import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

/**
 * Flat config for the React 18 + TypeScript frontend.
 *
 * The codebase predates linting (~24k lines), so the noisy rules are relaxed on purpose:
 * the goal is a gate that catches real mistakes (hooks, undefined vars, syntax) without
 * drowning the team in historical style debt.
 */
export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', '*.config.js', '*.config.ts'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.es2020,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // Hooks correctness still matters, dependency arrays are advisory only.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // Vite fast-refresh warnings are not actionable in a codebase this shape.
      'react-refresh/only-export-components': 'off',

      // Legacy-code escape hatches: thousands of existing `any`s and unused imports.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      // Empty `interface X extends Y {}` declarations and needless escapes/re-assignments are
      // spread across the pre-lint pages; relaxing them keeps the gate focused on real bugs.
      '@typescript-eslint/no-empty-object-type': 'off',
      'no-useless-escape': 'off',
      'no-useless-assignment': 'off',
      'no-empty': 'off',
      'no-console': 'off',
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
);
