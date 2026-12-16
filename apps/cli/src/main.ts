import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  harnessStrategySchema,
  replayRun,
  runDungeon,
} from '@dungeonbench/agent-harness';
import { fixtureIds, type FixtureId } from '@dungeonbench/dungeon-engine';

import { configureTelemetry } from '@dungeonbench/telemetry';
import {
  planExperiment,
  exportExperiment,
  exportReplay,
  runExperiment,
  writeReport,
} from '@dungeonbench/benchmark';
import { createRunnerModel, parseModel } from './providers.js';

const help = `Usage:
  pnpm dungeonbench run --model <provider>/<model> --fixture <fixture> --seed <seed>
    [--max-model-turns 24] [--token-budget 30000] [--timeout-ms 120000] [--out <file>]
    [--strategy baseline-v1|optimized-v1] [--show-remaining-model-turns] [--show-remaining-measured-tokens] [--compact-history]
  pnpm dungeonbench replay <run-file>
  pnpm dungeonbench benchmark --config <manifest.json> [--dry-run] [--out <directory>]
  pnpm dungeonbench report --experiment <directory>
  pnpm dungeonbench export (--experiment <directory> | --scripted <run.json>) --out <file> [--include-trace]`;

function positiveInteger(value: string, flag: string): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1) {
    throw new Error(`--${flag} must be a positive integer`);
  }
  return number;
}

async function benchmark(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      config: { type: 'string' },
      'dry-run': { type: 'boolean' },
      out: { type: 'string' },
    },
  });
  if (!values.config) throw new Error('Provide --config <manifest.json>');
  const plan = planExperiment(
    JSON.parse(await readFile(values.config, 'utf8')),
  );
  const { manifest } = plan;
  const directory = resolve(
    values.out ?? `runs/experiments/${manifest.experimentId}`,
  );
  if (values['dry-run']) {
    console.log(
      JSON.stringify(
        {
          experimentId: manifest.experimentId,
          directory,
          providers: manifest.models,
          trials: plan.cases.length,
          variants: manifest.variants,
          crossModelReference: manifest.crossModelReference,
          distinctLayouts: plan.distinctLayouts,
          concurrency: manifest.concurrency,
          maxProviderRequests: plan.maxProviderRequests,
          estimatedUsdForPlan: plan.estimatedUsdForPlan,
          estimatedSpendingLimitUsd: manifest.estimatedSpendingLimitUsd ?? null,
          cases: plan.cases.map(
            ({
              caseId,
              fixture,
              seed,
              layoutHash,
              provider,
              modelId,
              repetition,
              matchId,
              variant,
            }) => ({
              caseId,
              fixture,
              seed,
              layoutHash,
              provider,
              modelId,
              repetition,
              matchId,
              variant,
            }),
          ),
        },
        null,
        2,
      ),
    );
    return;
  }
  const models = new Map(
    manifest.models.map((spec) => [
      `${spec.provider}/${spec.modelId}`,
      createRunnerModel(spec),
    ]),
  );
  const telemetry = configureTelemetry();
  const controller = new AbortController();
  let interruptedSignal: 'SIGINT' | 'SIGTERM' | undefined;
  function stop(signal: 'SIGINT' | 'SIGTERM') {
    if (controller.signal.aborted) return;
    interruptedSignal = signal;
    console.error(
      'Stopping new trials. Waiting for active trials to save their artifacts.',
    );
    controller.abort();
  }
  const int = () => stop('SIGINT');
  const term = () => stop('SIGTERM');
  process.on('SIGINT', int);
  process.on('SIGTERM', term);
  try {
    const result = await runExperiment({
      directory,
      manifest,
      source: 'provider',
      signal: controller.signal,
      onProgress: ({ completed, total, run }) =>
        console.error(
          run
            ? `[${completed}/${total}] ${run.provider}/${run.modelId} ${run.fixture} ${run.benchmark.variantId ?? run.harness.strategy} ${run.terminationReason}`
            : `[${completed}/${total}] completed trials in ${directory}`,
        ),
      execute: (trial) =>
        runDungeon({
          ...models.get(`${trial.provider}/${trial.modelId}`)!,
          fixture: trial.fixture,
          seed: trial.seed,
          configuration: manifest.budgets,
          experimentId: manifest.experimentId,
          ...(trial.variant
            ? {
                harness: trial.variant.harness,
                experimentVariant: trial.variant.id,
              }
            : {}),
          ...(telemetry.telemetry ? { telemetry: telemetry.telemetry } : {}),
          initialTelemetryStatus: telemetry.initialStatus,
        }),
    });
    console.log(JSON.stringify({ ...result, directory }));
    if (result.status === 'estimated_limit') process.exitCode = 1;
  } finally {
    const flushStatus = await telemetry.flush();
    if (flushStatus !== 'not_attempted')
      console.error(`Sentry batch flush: ${flushStatus}`);
    process.off('SIGINT', int);
    process.off('SIGTERM', term);
    if (interruptedSignal)
      process.exitCode = interruptedSignal === 'SIGINT' ? 130 : 143;
  }
}

async function main(args: string[]) {
  const [command, ...rest] = args;
  if (command === '--help' || command === undefined) {
    console.log(help);
    return;
  }
  if (command === 'replay') {
    if (rest.length !== 1 || !rest[0])
      throw new Error('Provide one run file to replay');
    const { events, result } = replayRun(
      JSON.parse(await readFile(rest[0], 'utf8')),
    );
    for (const event of events) console.log(JSON.stringify(event));
    console.log(JSON.stringify(result));
    return;
  }
  if (command === 'benchmark') return benchmark(rest);
  if (command === 'report') {
    const { values } = parseArgs({
      args: rest,
      options: { experiment: { type: 'string' } },
    });
    if (!values.experiment) throw new Error('Provide --experiment <directory>');
    const report = await writeReport(resolve(values.experiment));
    console.log(`Reports: ${report.directory}`);
    return;
  }
  if (command === 'export') {
    const { values } = parseArgs({
      args: rest,
      options: {
        experiment: { type: 'string' },
        scripted: { type: 'string' },
        out: { type: 'string' },
        'include-trace': { type: 'boolean' },
      },
    });
    if (!values.out || Boolean(values.experiment) === Boolean(values.scripted))
      throw new Error('Select one export input and provide --out');
    const result = values.experiment
      ? await exportExperiment(
          resolve(values.experiment),
          values['include-trace'],
        )
      : exportReplay(
          JSON.parse(await readFile(values.scripted!, 'utf8')),
          'scripted',
        );
    await mkdir(dirname(resolve(values.out)), { recursive: true });
    await writeFile(values.out, JSON.stringify(result, null, 2) + '\n', {
      flag: 'wx',
    });
    console.log(`Public export: ${resolve(values.out)}`);
    return;
  }
  if (command !== 'run') throw new Error(help);

  const { values } = parseArgs({
    args: rest,
    options: {
      model: { type: 'string' },
      fixture: { type: 'string' },
      seed: { type: 'string' },
      strategy: { type: 'string' },
      'show-remaining-model-turns': { type: 'boolean' },
      'show-remaining-measured-tokens': { type: 'boolean' },
      'compact-history': { type: 'boolean' },
      'max-model-turns': { type: 'string', default: '24' },
      'token-budget': { type: 'string', default: '30000' },
      'timeout-ms': { type: 'string', default: '120000' },
      out: { type: 'string' },
    },
  });
  const spec = parseModel(values.model ?? '');
  const fixture = fixtureIds.find(
    (id): id is FixtureId => id === values.fixture,
  );
  if (!fixture)
    throw new Error(`Use --fixture with one of: ${fixtureIds.join(', ')}`);
  if (!values.seed) throw new Error('Use --seed <seed>');
  const configuration = {
    maxModelTurns: positiveInteger(
      values['max-model-turns'],
      'max-model-turns',
    ),
    tokenBudget: positiveInteger(values['token-budget'], 'token-budget'),
    timeoutMs: positiveInteger(values['timeout-ms'], 'timeout-ms'),
  };

  const harness = harnessStrategySchema.parse({
    strategy: values.strategy,
    flags: {
      showRemainingModelTurns: values['show-remaining-model-turns'],
      showRemainingMeasuredTokens: values['show-remaining-measured-tokens'],
      compactHistory: values['compact-history'],
    },
  });
  const model = createRunnerModel(spec);
  const telemetry = configureTelemetry();
  let run;
  let flushStatus: Awaited<ReturnType<typeof telemetry.flush>>;
  try {
    run = await runDungeon({
      ...model,
      fixture,
      seed: values.seed,
      configuration,
      harness,
      ...(telemetry.telemetry ? { telemetry: telemetry.telemetry } : {}),
      initialTelemetryStatus: telemetry.initialStatus,
    });
  } finally {
    flushStatus = await telemetry.flush();
  }
  run.telemetry.flushStatus = flushStatus;
  const path = resolve(values.out ?? `runs/${run.runId}.json`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(run, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(`Run: ${path}`);
  console.log(
    JSON.stringify({
      ...run.result,
      terminationReason: run.terminationReason,
      usage: run.usage,
      harness: run.harness,
      telemetry: run.telemetry,
      conversationId: run.conversationId,
    }),
  );
  if (run.result.status !== 'won') process.exitCode = 1;
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'DungeonBench command failed',
  );
  process.exitCode = 1;
});
