import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'TCC/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
);
