import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@dungeonbench\/telemetry$/,
        replacement: fileURLToPath(
          new URL('./packages/telemetry/src/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dungeonbench\/dungeon-engine$/,
        replacement: fileURLToPath(
          new URL('./packages/dungeon-engine/src/index.ts', import.meta.url),
        ),
      },
    ],
  },
  test: { include: ['packages/**/*.test.ts'] },
});
