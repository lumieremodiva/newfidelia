import { defineConfig } from 'vitest/config';
import path from 'path';

// Unit-test configuration. Kept separate from vite.config.ts so the dev server / production
// build config (owned by the bundling setup) is not coupled to the test runner.
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    css: false,
  },
});
