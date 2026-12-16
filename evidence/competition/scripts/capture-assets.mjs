import console from 'node:console';
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const webDir = resolve(root, 'apps/web');
const imagesDir = resolve(root, 'docs/images/competition');
const videoClipsDir = resolve(root, 'evidence/competition/video/clips');
const gifFramesDir = resolve(root, 'evidence/competition/video/gif-frames');

const requireFromWeb = createRequire(resolve(webDir, 'package.json'));
const { chromium } = requireFromWeb('@playwright/test');

const port = 4177;
const baseUrl = `http://127.0.0.1:${port}`;

async function waitForServer(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await globalThis.fetch(url);
      if (response.ok) return;
    } catch {
      /* Server still starting. */
    }
    await delay(200);
  }
  throw new Error(`Timed out waiting for static preview server at ${url}`);
}

async function capture() {
  await mkdir(imagesDir, { recursive: true });
  await mkdir(videoClipsDir, { recursive: true });
  await rm(gifFramesDir, { recursive: true, force: true });
  await mkdir(gifFramesDir, { recursive: true });

  const server = spawn(
    'pnpm',
    [
      '--filter',
      '@dungeonbench/web',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
    ],
    { cwd: root, stdio: 'ignore' },
  );

  let browser;
  try {
    await waitForServer(baseUrl);
    browser = await chromium.launch();

    // 1. Desktop screenshots (1920x1080)
    const desktop = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    const page = await desktop.newPage();

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.locator('.dungeonCanvas canvas').waitFor({ state: 'visible' });
    await delay(600);
    await page.screenshot({
      path: resolve(imagesDir, 'replay-chamber-spectator.png'),
    });

    // Capture GIF frames stepping through actions in Replay Chamber
    const slider = page.getByRole('slider');
    const maxStep = Number(await slider.getAttribute('max')) || 12;
    const frameCount = Math.min(12, maxStep + 1);
    for (let i = 0; i < frameCount; i++) {
      const stepValue = Math.round((i / Math.max(1, frameCount - 1)) * maxStep);
      await slider.fill(String(stepValue));
      await delay(180);
      await page.screenshot({
        path: resolve(gifFramesDir, `frame-${String(i).padStart(2, '0')}.png`),
        clip: { x: 40, y: 120, width: 1200, height: 760 },
      });
    }

    // Reset to step 8 (rejected door action in Cinder Keep or mid-run) & toggle Agent vision
    await slider.fill(String(Math.min(8, maxStep)));
    await delay(300);
    await page.getByRole('button', { name: 'Spectator view' }).click();
    await delay(400);
    await page.screenshot({
      path: resolve(imagesDir, 'replay-chamber-agent-vision.png'),
    });

    // Battle Arena (select real baseline vs optimized runs when present in catalog)
    await page.goto(`${baseUrl}/#arena`, { waitUntil: 'networkidle' });
    await page
      .locator('.arenaCard canvas')
      .first()
      .waitFor({ state: 'visible' });
    const run1Select = page.getByLabel('Run 1', { exact: true });
    const run2Select = page.getByLabel('Run 2', { exact: true });
    const run1Options = await run1Select.locator('option').allTextContents();
    const realOptions = run1Options.filter((text) =>
      text.includes('gpt-4.1-mini'),
    );
    if (realOptions.length >= 2) {
      await run1Select.selectOption({ label: realOptions[0] });
      await delay(250);
      const run2Options = await run2Select.locator('option').allTextContents();
      const compatReal = run2Options.find(
        (text) => text.includes('gpt-4.1-mini') && text !== realOptions[0],
      );
      if (compatReal) {
        await run2Select.selectOption({ label: compatReal });
        await delay(300);
      }
    }
    const arenaSlider = page.getByRole('slider', { name: 'Arena position' });
    const arenaMax = Number(await arenaSlider.getAttribute('max')) || 12;
    await arenaSlider.fill(String(Math.min(18, arenaMax)));
    await delay(500);
    await page.screenshot({
      path: resolve(imagesDir, 'battle-arena.png'),
    });

    // Leaderboard
    await page.goto(`${baseUrl}/#leaderboard`, { waitUntil: 'networkidle' });
    await delay(400);
    await page.screenshot({
      path: resolve(imagesDir, 'leaderboard.png'),
    });

    // Observability (baseline + optimized)
    await page.goto(`${baseUrl}/#observability`, { waitUntil: 'networkidle' });
    await delay(400);
    await page.screenshot({
      path: resolve(imagesDir, 'observability.png'),
      fullPage: true,
    });
    const runPicker = page.getByLabel('Recorded run', { exact: true });
    if (await runPicker.isVisible()) {
      const obsOptions = await runPicker.locator('option').allTextContents();
      if (obsOptions.length >= 2) {
        await runPicker.selectOption({ label: obsOptions[1] });
        await delay(400);
        await page.screenshot({
          path: resolve(imagesDir, 'observability-optimized.png'),
          fullPage: true,
        });
      }
    }

    // Methodology
    await page.goto(`${baseUrl}/#methodology`, { waitUntil: 'networkidle' });
    await delay(400);
    await page.screenshot({
      path: resolve(imagesDir, 'methodology.png'),
    });

    await desktop.close();

    // 2. Mobile screenshot (390x844)
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const mobilePage = await mobile.newPage();
    await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
    await mobilePage
      .locator('.dungeonCanvas canvas')
      .waitFor({ state: 'visible' });
    await delay(500);
    await mobilePage.screenshot({
      path: resolve(imagesDir, 'replay-chamber-mobile.png'),
    });
    await mobile.close();

    // 3. Record 1920x1080 gameplay clip for video production
    const videoContext = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      recordVideo: {
        dir: videoClipsDir,
        size: { width: 1920, height: 1080 },
      },
    });
    const vPage = await videoContext.newPage();
    await vPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await vPage.locator('.dungeonCanvas canvas').waitFor({ state: 'visible' });
    await delay(1000);
    await vPage.getByRole('button', { name: 'Previous action' }).click();
    await delay(1000);
    await vPage.getByRole('button', { name: 'Spectator view' }).click();
    await delay(1200);
    await vPage
      .getByRole('button', { name: 'Play replay', exact: true })
      .click();
    await delay(3000);
    await vPage.getByRole('button', { name: 'Pause replay' }).click();
    await delay(500);

    await vPage.goto(`${baseUrl}/#arena`, { waitUntil: 'networkidle' });
    await vPage
      .locator('.arenaCard canvas')
      .first()
      .waitFor({ state: 'visible' });
    await delay(800);
    const playArena = vPage.getByRole('button', { name: /Play/i }).first();
    if (await playArena.isVisible()) {
      await playArena.click();
      await delay(3500);
    }

    await vPage.goto(`${baseUrl}/#observability`, { waitUntil: 'networkidle' });
    await delay(1500);
    await vPage.goto(`${baseUrl}/#leaderboard`, { waitUntil: 'networkidle' });
    await delay(1500);

    const videoPath = await vPage.video()?.path();
    await videoContext.close();

    console.log(`Captured competition screenshots to ${imagesDir}`);
    if (videoPath) {
      console.log(`Recorded gameplay clip: ${videoPath}`);
    }
  } finally {
    await browser?.close();
    server.kill('SIGTERM');
  }
}

capture().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
