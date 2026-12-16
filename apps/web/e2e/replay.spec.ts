import { test, expect } from '@playwright/test';
import easy from '../src/demos/easy.json' with { type: 'json' };

test('steps, seeks, restarts and pauses a verified static replay', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('.dungeonCanvas canvas')).toBeVisible();
  const slider = page.getByRole('slider');
  await expect(slider).toHaveValue('9');
  await page.getByRole('button', { name: 'Previous action' }).click();
  await expect(slider).toHaveValue('8');
  await expect(page.locator('.stream li').first()).toContainText('Missing key');
  await page.getByRole('button', { name: 'Next action' }).click();
  await page.getByRole('button', { name: 'Spectator view' }).click();
  await expect(
    page.getByRole('button', { name: 'Agent vision' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Expand dungeon' }).click();
  const modal = page.getByRole('dialog', { name: 'Expanded dungeon' });
  await expect(modal.locator('canvas')).toBeVisible();
  await modal.getByRole('slider').press('End');
  await page.keyboard.press('Escape');
  await expect(slider).toHaveValue('24');
  await expect(
    page.getByText('Escaped', { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Playback speed 1 times' }).click();
  await page.getByRole('button', { name: 'Play replay', exact: true }).click();
  await expect(slider).toHaveValue('1', { timeout: 5000 });
  await page.getByRole('button', { name: 'Pause replay' }).click();
  expect(errors).toEqual([]);
});
test('reads local records offline, rejects edited results and preserves the last valid run', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('.dungeonCanvas canvas')).toBeVisible();
  await context.setOffline(true);
  const file = page.getByLabel('Load run JSON');
  const trial = {
    ...easy,
    source: 'mock',
    modelId: 'fixture-model',
    benchmark: { source: 'mock' },
    usage: { totalTokens: null },
    modelCalls: 4,
  };
  await file.setInputFiles({
    name: 'trial.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(trial)),
  });
  await expect(
    page.getByRole('heading', { name: 'fixture-model' }),
  ).toBeVisible();
  await expect(page.getByText('Mock run')).toBeVisible();
  await expect(page.getByRole('slider')).toHaveValue('0');
  await file.setInputFiles({
    name: 'changed.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ ...trial, result: { ...trial.result, health: 0 } }),
    ),
  });
  await expect(page.getByRole('alert')).toContainText('does not match');
  await expect(
    page.getByRole('heading', { name: 'The Iron Passage' }).first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test('opens the library and watches a failure on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Run library' }).click();
  await page.getByRole('button', { name: /The Hollow Gallery/ }).click();
  await page.getByRole('slider').press('End');
  await expect(page.getByText('Action budget exhausted')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Next action' }),
  ).toBeDisabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

const emptyCatalogBody = JSON.stringify({
  publicVersion: 1,
  kind: 'dungeonbench-catalog',
  runs: [],
});

test('compares offline recordings, seeks both maps and excludes the demos from rankings', async ({
  page,
  context,
}) => {
  await page.route('**/data/catalog.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: emptyCatalogBody,
    }),
  );
  await page.goto('/#arena');
  await expect(
    page.getByRole('heading', { name: 'Battle Arena' }),
  ).toBeVisible();
  await expect(page.locator('.arenaCard canvas')).toHaveCount(2);
  await context.setOffline(true);
  await expect(
    page.getByRole('option', { name: 'Recorded elapsed time' }),
  ).toBeDisabled();
  const slider = page.getByRole('slider', { name: 'Arena position' });
  await slider.press('End');
  await expect(page.locator('.arenaCard').first()).toContainText('Escaped');
  await expect(page.locator('.arenaCard').last()).toContainText('Escaped');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(slider).toHaveValue('0');
  await page.getByRole('link', { name: 'Leaderboard' }).click();
  await expect(
    page.getByRole('heading', { name: 'No verified provider results' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Observability' }).click();
  await expect(
    page.getByRole('heading', { name: 'No agent traces loaded' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Methodology' }).click();
  await expect(
    page.getByRole('heading', { name: 'Methodology', exact: true }),
  ).toBeVisible();
});

test('uses measured mock timing in the local waterfall and elapsed arena', async ({
  page,
}) => {
  await page.route('**/data/catalog.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: emptyCatalogBody,
    }),
  );
  await page.goto('/');
  const { publicVersion, source, ...game } = easy;
  expect(publicVersion).toBe(1);
  expect(source).toBe('scripted');
  const tools = game.gameEvents.filter((event) => event.type === 'action');
  const run = {
    ...game,
    modelId: 'e2e-mock-knight',
    provider: 'openai',
    benchmark: { source: 'mock' },
    harness: { strategy: 'baseline-v1' },
    harnessVersion: '0.4.0',
    configuration: {
      ...game.configuration,
      tokenBudget: 100,
      maxModelTurns: 24,
      timeoutMs: 5000,
    },
    usage: { inputTokens: 12, outputTokens: 4, totalTokens: 16 },
    durationMs: 200,
    modelCalls: 1,
    executionEvents: [
      { type: 'model_started', turn: 1, startedAtMs: 1, sentPromptBytes: 164 },
      {
        type: 'model_finished',
        turn: 1,
        durationMs: 6,
        usage: { inputTokens: 12, outputTokens: 4, totalTokens: 16 },
      },
      ...tools.map((event, i) => ({
        type: 'tool_call',
        call: {
          turn: 1,
          name: event.action?.type,
          outcome: i === 1 ? 'invalid_action' : 'ok',
          durationMs: 2,
          startedAtMs: 10 + i * 5,
          actionIndex: i + 1,
        },
      })),
    ],
  };
  const load = page.getByLabel('Load run JSON');
  await load.setInputFiles({
    name: 'mock-1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(run)),
  });
  await expect(page.getByRole('heading', { name: run.modelId })).toBeVisible();
  await load.setInputFiles({
    name: 'mock-2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...run, modelId: 'e2e-mock-second' })),
  });
  await expect(
    page.getByRole('heading', { name: 'e2e-mock-second' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Observability' }).click();
  await expect(
    page.getByRole('heading', { name: 'Local trace waterfall' }),
  ).toBeVisible();
  await expect(page.getByText('12 / 4', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Offsets from the run start', { exact: false }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Battle Arena' }).click();
  await page
    .getByLabel('Run 1', { exact: true })
    .selectOption({ label: 'e2e-mock-knight · The Iron Passage · 5' });
  await page
    .getByLabel('Run 2', { exact: true })
    .selectOption({ label: 'e2e-mock-second · The Iron Passage · 6' });
  await page.getByLabel('Sync by').selectOption('elapsed');
  await page.getByRole('slider', { name: 'Arena position' }).press('End');
  await expect(page.locator('.arenaCard').first()).toContainText('Escaped');
});

test('loads and sorts a validated catalog and keeps the leaderboard usable on mobile', async ({
  page,
  context,
}) => {
  // This provider-shaped fixture only exercises the browser contract.
  // It has no provider calls and stays outside the shipped catalog.
  const runs = ['test-higher-tokens', 'test-lower-tokens'].map(
    (modelId, i) => ({
      ...easy,
      source: 'provider',
      modelId,
      provider: 'openai',
      runId: `dc446dcb-f20a-4f4b-8550-a492a41d5f5${i}`,
      harness: { strategy: 'baseline-v1' },
      harnessVersion: '0.4.0',
      usage: { totalTokens: i === 0 ? 50 : 20 },
    }),
  );
  const catalog = {
    publicVersion: 1,
    kind: 'dungeonbench-catalog',
    runs,
    report: {
      source: 'provider',
      experimentId: 'test-browser-contract',
      engineVersion: easy.engineVersion,
      harnessVersion: '0.4.0',
      plannedTrials: 2,
      recordedTrials: 2,
      distinctLayoutsPlanned: 1,
      models: runs.map((run) => ({
        provider: run.provider,
        modelId: run.modelId,
        variantId: null,
        harness: run.harness,
        planned: 1,
        recorded: 1,
        successful: 1,
        successRate: 1,
        invalidActions: 2,
        allRuns: {
          totalTokens: { n: 1, missing: 0, median: run.usage.totalTokens },
          modelLatencyMs: { n: 0, missing: 1, median: null },
          toolCalls: { n: 1, missing: 0, median: easy.result.steps },
        },
        allRunCost: { missing: 1, bySourceAndCurrency: [] },
      })),
      comparisons: [],
    },
  };
  await page.route('**/data/catalog.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: emptyCatalogBody,
    }),
  );
  await page.goto('/#leaderboard');
  await expect(
    page.getByRole('heading', { name: 'No verified provider results' }),
  ).toBeVisible();
  await context.setOffline(true);
  const upload = page.getByLabel('Load catalog JSON');
  await upload.setInputFiles({
    name: 'test-catalog.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(catalog)),
  });
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Median tokens' }).click();
  await expect(rows.first()).toContainText('test-lower-tokens');
  await upload.setInputFiles({
    name: 'inconsistent-test-catalog.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...catalog, runs: runs.slice(1) })),
  });
  await expect(page.getByRole('status')).toContainText(
    'do not match the provider report',
  );
  await expect(rows).toHaveCount(2);

  await page.setViewportSize({ width: 390, height: 844 });
  const table = page.locator('.tableScroll');
  expect(await table.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  for (const pageName of [
    'Leaderboard',
    'Battle Arena',
    'Observability',
    'Methodology',
    'Replay Chamber',
  ]) {
    await page
      .getByRole('navigation')
      .getByRole('link', { name: pageName })
      .click();
    await expect(
      page.getByRole('heading', {
        name: new RegExp('^' + pageName + '$', 'i'),
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
