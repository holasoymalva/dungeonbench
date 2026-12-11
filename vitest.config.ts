import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@dungeonbench\/benchmark\/public$/,
        replacement: fileURLToPath(
          new URL('./packages/benchmark/src/public.ts', import.meta.url),
        ),
      },
      {
        find: /^@dungeonbench\/agent-harness\/replay$/,
        replacement: fileURLToPath(
          new URL('./packages/agent-harness/src/replay.ts', import.meta.url),
        ),
      },
      {
        find: /^@dungeonbench\/benchmark$/,
        replacement: fileURLToPath(
          new URL('./packages/benchmark/src/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dungeonbench\/agent-harness$/,
        replacement: fileURLToPath(
          new URL('./packages/agent-harness/src/index.ts', import.meta.url),
        ),
      },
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
  test: { include: ['packages/**/*.test.ts', 'apps/**/*.test.ts'] },
});
