import js from '@eslint/js';
import parser from '@babel/eslint-parser';
import prettier from 'eslint-config-prettier';

export default [
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    languageOptions: {
      parser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          plugins: ['@babel/plugin-syntax-typescript'],
        },
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      ...prettier.rules,
      // Ці перевірки виконує TypeScript з урахуванням типів.
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-redeclare': 'off',
      'prefer-const': 'error',
      eqeqeq: 'error',
    },
  },
];
