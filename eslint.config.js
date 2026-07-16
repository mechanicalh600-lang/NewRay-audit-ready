import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/** ESLint سبک — برای CI؛ قوانین سخت روی legacy codebase غیرفعال */
export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'local-storage/**',
      'scripts/logs/**',
      '**/*.d.ts',
    ],
  },
  {
    plugins: {
      // stub برای eslint-disable react-hooks/* در فایل‌های قدیمی
      'react-hooks': {
        rules: {
          'exhaustive-deps': { create: () => ({}) },
        },
      },
    },
    rules: {
      'react-hooks/exhaustive-deps': 'off',
    },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-empty': 'off',
      'no-useless-escape': 'off',
      'no-prototype-builtins': 'off',
      'no-case-declarations': 'off',
      'no-constant-binary-expression': 'off',
      'prefer-const': 'off',
    },
  },
);
