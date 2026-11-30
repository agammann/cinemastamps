import {createRequire} from 'node:module';
import path from 'node:path';
import {fixupConfigRules} from '@eslint/compat';
import {FlatCompat} from '@eslint/eslintrc';
import js from '@eslint/js';

const require = createRequire(import.meta.url);
const compat = new FlatCompat({
  baseDirectory: import.meta.dirname,
  // npm can install the preset's plugins beside the preset rather than at the root.
  resolvePluginsRelativeTo: path.dirname(require.resolve('@react-native/eslint-config')),
  recommendedConfig: js.configs.recommended,
});

export default fixupConfigRules(compat.config({
  plugins: ['@typescript-eslint', '@amazon-devices/eslint-plugin-kepler'],
  extends: [
    '@react-native',
    'eslint:recommended',
    'plugin:@amazon-devices/eslint-plugin-kepler/kepler',
  ],
  overrides: [
    {
      files: ['**/*.ts', '**/*.tsx'],
      parser: '@typescript-eslint/parser',
      parserOptions: {project: './tsconfig.json'},
    },
    {
      files: ['package.json', 'kepler-compatibility.json'],
      parser: 'jsonc-eslint-parser',
    },
  ],
  ignorePatterns: [
    'babel.config.js',
    'metro.config.js',
    'jest.config.js',
    'package-lock.json',
  ],
}));
