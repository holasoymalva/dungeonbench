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
