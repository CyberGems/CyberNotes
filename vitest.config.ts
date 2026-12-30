import { mergeConfig } from 'vite';
import viteConfig from './vite.config';

export default mergeConfig(viteConfig, {
  test: {
    // Transform the real bubble menu and Tippy together, as Vite does in the
    // renderer. Native Node ESM otherwise wraps Tippy's CommonJS default twice.
    server: { deps: { inline: ['@tiptap/react', '@tiptap/extension-bubble-menu', 'tippy.js'] } },
    // The editor integration tests mount a real Tiptap instance and take up to
    // 1.6s alone. On a loaded machine or an oversubscribed run they exceeded
    // the 5s default, and a timeout mid-mount cascaded into null-editor
    // failures in the next tests. Headroom, not a retry, keeps them honest.
    testTimeout: 20000,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}', 'electron/**/*.ts', 'shared/**/*.ts'],
      exclude: ['**/*.test.*', '**/*.d.ts'],
    },
  },
});
