import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replayRun, runDungeon } from '@dungeonbench/agent-harness';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildReport,
  planExperiment,
  readExperiment,
  runExperiment,
  writeReport,
  type ExperimentManifest,
  type Trial,
} from './index.js';

const spec = {
  experimentId: 'mock-baseline',
  engineVersion: '0.2.0',
  harnessVersion: '0.3.0',
  models: [{ provider: 'openai', modelId: 'test', estimatedUsdPerRun: 0.01 }],
  fixtures: ['easy'],
  seeds: ['a', 'b'],
  repetitions: 2,
  concurrency: 2,
  budgets: {
    tokenBudget: 1000,
    actionBudget: 16,
    maxModelTurns: 2,
    timeoutMs: 2000,
  },
} satisfies ExperimentManifest;

const east = ['move', { direction: 'east' }] as const;
const route = [
  east,
  east,
  ['pick_up', {}],
  ['open_door', { direction: 'east' }],
  east,
  east,
  east,
] as const;
type Generate = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;

function response(
  actions: readonly (readonly [string, object])[],
  input: number | undefined = 20,
): Generate {
  return {
    content: actions.map(([toolName, args], index) => ({
      type: 'tool-call',
      toolCallId: `call-${index}`,
      toolName,
      input: JSON.stringify(args),
    })),
    usage: {
      inputTokens: {
        total: input,
        noCache: undefined,
        cacheRead: undefined,
        cacheWrite: undefined,
      },
      outputTokens: { total: 4, text: undefined, reasoning: undefined },
    },
    finishReason: { unified: 'tool-calls', raw: undefined },
    warnings: [],
  };
}

function exec(
  trial: Trial,
  manifest: ExperimentManifest,
  mode: 'win' | 'provider_error' | 'unknown' | 'action_budget' = 'win',
) {
  const generate = response(
    mode === 'action_budget' ? [east, east, east] : route,
  );
  if (mode === 'unknown') generate.usage.inputTokens.total = undefined;
  const model = new MockLanguageModelV4({
    modelId: trial.modelId,
    doGenerate:
      mode === 'provider_error'
        ? async () => {
            throw new Error('private provider failure');
          }
        : [generate],
  });
  return runDungeon({
    model,
    provider: trial.provider,
    fixture: trial.fixture,
    seed: trial.seed,
    configuration: manifest.budgets,
  });
}

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'dungeonbench-benchmark-'));
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('experiment planning and execution', () => {
  it('freezes a deterministic matched design and distinguishes repeats from layouts', () => {
    const other = { provider: 'google', modelId: 'other' };
    const plan = planExperiment({
      ...spec,
      models: [...spec.models, other],
      concurrency: undefined,
    });
    expect(plan.manifest.concurrency).toBe(1);
    expect(plan.maxProviderRequests).toBe(16);
    expect(plan.distinctLayouts).toBe(1);
    expect(plan.estimatedUsdForPlan).toBeNull();
    expect(new Set(plan.cases.map(({ caseId }) => caseId)).size).toBe(8);
    expect(
      plan.cases
        .slice(0, 3)
        .map(({ provider, seed, repetition }) => [provider, seed, repetition]),
    ).toEqual([
      ['openai', 'a', 1],
      ['google', 'a', 1],
      ['openai', 'a', 2],
    ]);
    expect(planExperiment(plan.manifest)).toEqual(plan);
  });

  it.each([
    { experimentId: '../escape' },
    { engineVersion: 'invalid' },
    { harnessVersion: 'invalid' },
    { fixtures: ['easy', 'easy'] },
    { fixtures: ['unknown'] },
    { seeds: ['a', 'a'] },
    { repetitions: 0 },
    { concurrency: 0 },
    { budgets: { ...spec.budgets, actionBudget: 0 } },
    {
      estimatedSpendingLimitUsd: 1,
      models: [{ provider: 'google', modelId: 'test' }],
    },
  ])('rejects an invalid manifest', (patch) => {
    expect(() => planExperiment({ ...spec, ...patch })).toThrow(
      'Invalid experiment manifest',
    );
  });

  it('reserves estimated spending before concurrency and resumes without revisiting completed slots', async () => {
    let executions = 0;
    const manifest = { ...spec, estimatedSpendingLimitUsd: 0.02 };
    const options = {
      directory,
      manifest,
      source: 'mock' as const,
      execute: (trial: Trial, config: ExperimentManifest) => {
        executions++;
        return exec(trial, config);
      },
    };
    expect(await runExperiment(options)).toEqual({
      status: 'estimated_limit',
      completed: 2,
      total: 4,
      estimatedUsdReserved: 0.02,
    });
    expect(await runExperiment(options)).toMatchObject({
      status: 'estimated_limit',
      completed: 2,
    });
    expect(executions).toBe(2);
    await expect(
      runExperiment({
        ...options,
        manifest: { ...manifest, estimatedSpendingLimitUsd: 0.1 },
      }),
    ).rejects.toThrow('different experiment snapshot');
    await expect(
      runExperiment({ ...options, source: 'provider' }),
    ).rejects.toThrow('different experiment snapshot');
    const { runs } = await readExperiment(directory);
    expect(runs).toHaveLength(2);
    expect(
      runs.every(
        (run) =>
          run.benchmark.source === 'mock' &&
          replayRun(run).result.status === 'won',
      ),
    ).toBe(true);
  });

  it('bounds concurrent workers, locks against a second runner, and resumes a graceful interruption', async () => {
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered!: () => void;
    const waiting = new Promise<void>((resolve) => {
      entered = resolve;
    });
    let startCount = 0;
    const abort = new AbortController();
    const options = { directory, manifest: spec, source: 'mock' as const };
    const attempt = runExperiment({
      ...options,
      signal: abort.signal,
      execute: async (trial, manifest) => {
        if (++startCount === 2) entered();
        await barrier;
        return exec(trial, manifest);
      },
    });
    await waiting;
    try {
      await expect(
        runExperiment({ ...options, execute: exec }),
      ).rejects.toThrow('locked');
      expect(startCount).toBe(2);
      abort.abort();
    } finally {
      release();
    }
    expect(await attempt).toMatchObject({
      status: 'interrupted',
      completed: 2,
    });
    const before = await readExperiment(directory);
    expect(await runExperiment({ ...options, execute: exec })).toMatchObject({
      status: 'complete',
      completed: 4,
    });
    const after = await readExperiment(directory);
    expect(after.runs.slice(0, 2).map(({ runId }) => runId)).toEqual(
      before.runs.map(({ runId }) => runId),
    );
    expect(new Set(after.runs.map(({ runId }) => runId)).size).toBe(4);
    expect(
      new Set(after.runs.map(({ conversationId }) => conversationId)).size,
    ).toBe(4);
    expect(await readdir(join(directory, 'trials'))).toHaveLength(4);
  });

  it('rejects a repeated run ID even if the executor returns it for a different repetition', async () => {
    const manifest = { ...spec, seeds: ['a'], concurrency: 1 };
    const first = planExperiment(manifest).cases[0]!;
    const artifact = await exec(first, manifest);
    await expect(
      runExperiment({
        directory,
        manifest,
        source: 'mock',
        execute: async () => artifact,
      }),
    ).rejects.toThrow('duplicate run ID');
    const { runs } = await readExperiment(directory);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.runId).toBe(artifact.runId);
  });

  it('stops using the configured action budget and replays new and Phase 3 artifacts', async () => {
    const manifest = {
      ...spec,
      seeds: ['a'],
      repetitions: 1,
      budgets: { ...spec.budgets, actionBudget: 2 },
    };
    await runExperiment({
      directory,
      manifest,
      source: 'mock',
      execute: (trial, config) => exec(trial, config, 'action_budget'),
    });
    const {
      runs: [run],
    } = await readExperiment(directory);
    expect(run?.terminationReason).toBe('step_budget');
    expect(replayRun(run).result).toEqual({
      status: 'failed',
      steps: 2,
      health: 3,
    });
    const plan = planExperiment(spec);
    const original = await runDungeon({
      model: new MockLanguageModelV4({ doGenerate: [response(route)] }),
      provider: 'openai',
      fixture: 'easy',
      seed: plan.cases[0]!.seed,
      configuration: { tokenBudget: 1000, maxModelTurns: 2, timeoutMs: 2000 },
    });
    expect(
      replayRun({ ...original, engineVersion: '0.1.0' }).result.status,
    ).toBe('won');
    expect(() =>
      replayRun({ ...original, engineVersion: '0.1.0', fixture: 'fork-v1' }),
    ).toThrow('engine version');
  });

  it('keeps provider failures and unknown usage separate in JSON, CSV, and Markdown reports', async () => {
    const manifest = { ...spec, seeds: ['a'], repetitions: 3 };
    await runExperiment({
      directory,
      manifest,
      source: 'mock',
      execute: (trial, config) =>
        exec(
          trial,
          config,
          trial.repetition === 2
            ? 'provider_error'
            : trial.repetition === 3
              ? 'unknown'
              : 'win',
        ),
    });
    const { snapshot, runs } = await readExperiment(directory);
    const report = buildReport(snapshot, runs);
    const row = report.models[0];
    expect(row).toMatchObject({
      recorded: 3,
      successful: 1,
      unsuccessful: 2,
      successRate: 1 / 3,
      gameFailures: 0,
      providerFailures: 1,
      otherStops: 1,
      allRuns: {
        totalTokens: {
          n: 1,
          missing: 2,
          mean: 24,
          median: 24,
          p90: 24,
          p95: 24,
        },
      },
      successfulRuns: { totalTokens: { n: 1, missing: 0 } },
      allRunCost: { missing: 3 },
    });
    const files = await writeReport(directory);
    expect(
      JSON.parse(await readFile(join(files.directory, 'summary.json'), 'utf8')),
    ).toMatchObject({ source: 'mock', recordedTrials: 3 });
    expect(
      await readFile(join(files.directory, 'report.md'), 'utf8'),
    ).toContain('Source: **mock**');
    expect(
      await readFile(join(files.directory, 'summary.csv'), 'utf8'),
    ).toContain('"termination","provider_error"');
  });
});
