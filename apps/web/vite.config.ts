import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig({
  base: './',
  build: { license: true },
  resolve: {
    alias: [
      {
        find: /^@dungeonbench\/benchmark\/public$/,
        replacement: source('../../packages/benchmark/src/public.ts'),
      },
      {
        find: /^@dungeonbench\/agent-harness\/replay$/,
        replacement: source('../../packages/agent-harness/src/replay.ts'),
      },
      {
        find: /^@dungeonbench\/dungeon-engine$/,
        replacement: source('../../packages/dungeon-engine/src/index.ts'),
      },
    ],
  },
});
