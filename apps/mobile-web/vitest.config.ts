import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const registryFsPath = fileURLToPath(
  new URL('../../packages/content-schema/src/registry.ts', import.meta.url),
)
  .split(path.sep)
  .join('/');

export default defineConfig({
  cacheDir: process.env['WUXIA_VITE_CACHE_DIR'] || 'node_modules/.vite',
  plugins: [
    {
      name: 'wuxia-test-virtual-world-url',
      resolveId(source) {
        if (source === 'virtual:wuxia-world-url') {
          return '\0virtual:wuxia-world-url';
        }
        return null;
      },
      load(id) {
        if (id === '\0virtual:wuxia-world-url') {
          return [
            `export { createContentRegistry } from ${JSON.stringify(registryFsPath)};`,
            'export const WORLD_BUNDLE_URL = "./content/wuxia-world.test.json";',
          ].join('\n');
        }
        return null;
      },
    },
    react(),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/vite-env.d.ts', 'src/main.tsx'],
    },
  },
});
