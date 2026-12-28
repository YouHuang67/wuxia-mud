import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/types.ts', 'src/state-types.ts', 'src/protocol-types.ts', 'src/index.ts'],
      thresholds: {
        lines: 85,
      },
    },
  },
});
