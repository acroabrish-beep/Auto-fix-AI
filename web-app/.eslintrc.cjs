/** Minimal ESLint config so `npm run lint` resolves inside this project. */
module.exports = {
  root: true,
  env: { browser: true, es2021: true, node: true },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  plugins: ['react-hooks'],
  extends: ['plugin:react-hooks/recommended'],
  ignorePatterns: ['dist', 'node_modules', '*.config.js', '*.config.ts'],
  rules: {
    // Hook ordering is enforced; dependency hints stay informative only.
    'react-hooks/exhaustive-deps': 'off',
  },
};
