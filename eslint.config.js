import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Focused guard for the renderer: TypeScript already checks the rest of the
// tree, and these two rules catch hook mistakes the compiler cannot see.
// The React Compiler rules and the broader recommended sets are a documented
// backlog: enabling them today reports over 400 pre-existing findings.
export default tseslint.config(
  {
    ignores: ['dist/**', 'dist-electron/**', 'release/**', 'node_modules/**', 'artifacts/**', 'scratch/**'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
);
