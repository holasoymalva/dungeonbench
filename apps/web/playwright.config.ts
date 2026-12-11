import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://127.0.0.1:4176',
    ...(process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : {}),
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  },
  webServer: {
    command:
      'pnpm build && pnpm preview --host 127.0.0.1 --port 4176 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4176',
    reuseExistingServer: false,
  },
});
