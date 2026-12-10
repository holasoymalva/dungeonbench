import { randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  harnessVersion,
  harnessStrategySchema,
  replayRun,
  type RunRecord,
} from '@dungeonbench/agent-harness';
import {
  micros,
  planExperiment,
  type ExperimentPlan,
  type RunSource,
  type Trial,
} from './manifest.js';

export interface Snapshot {
  schemaVersion: 1;
  source: RunSource;
  plan: ExperimentPlan;
}

export type BenchmarkArtifact = RunRecord & {
  benchmark: {
    experimentId: string;
    caseId: string;
    repetition: number;
    layoutHash: string;
    source: RunSource;
    matchId?: string;
    variantId?: string;
  };
};

export interface BenchmarkOptions {
  directory: string;
  manifest: unknown;
  source: RunSource;
  execute: (
    trial: Trial,
    manifest: ExperimentPlan['manifest'],
  ) => Promise<RunRecord>;
  signal?: AbortSignal;
  onProgress?: (progress: {
    completed: number;
    total: number;
    run?: BenchmarkArtifact;
  }) => void;
}

const hasCode = (error: unknown, code: string): boolean =>
  error !== null &&
  typeof error === 'object' &&
  'code' in error &&
  error.code === code;

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown;
}

async function publishJson(file: string, value: unknown) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  const artifact = await open(temporary, 'wx', 0o600);
  try {
    try {
      await artifact.writeFile(JSON.stringify(value, null, 2) + '\n');
      await artifact.sync();
    } finally {
      await artifact.close();
    }
    await link(temporary, file);
  } finally {
    await unlink(temporary);
  }
}

function metadata(
  snapshot: Snapshot,
  trial: Trial,
): BenchmarkArtifact['benchmark'] {
  return {
    experimentId: snapshot.plan.manifest.experimentId,
    caseId: trial.caseId,
    repetition: trial.repetition,
    layoutHash: trial.layoutHash,
    source: snapshot.source,
    ...(trial.variant
      ? { matchId: trial.matchId!, variantId: trial.variant.id }
      : {}),
  };
}

function validateArtifact(
  input: unknown,
  snapshot: Snapshot,
  trial: Trial,
): BenchmarkArtifact {
  if (input === null || typeof input !== 'object')
    throw new Error('Invalid run artifact');
  const run = input as BenchmarkArtifact;
  const { manifest } = snapshot.plan;
  if (
    !isDeepStrictEqual(run.benchmark, metadata(snapshot, trial)) ||
    run.fixture !== trial.fixture ||
    run.seed !== trial.seed ||
    run.provider !== trial.provider ||
    run.modelId !== trial.modelId ||
    run.engineVersion !== manifest.engineVersion ||
    run.harnessVersion !== manifest.harnessVersion ||
    (manifest.harnessVersion === harnessVersion &&
      !isDeepStrictEqual(
        run.harness,
        trial.variant?.harness ?? harnessStrategySchema.parse({}),
      )) ||
    !isDeepStrictEqual(run.configuration, manifest.budgets) ||
    !/^[0-9a-f-]{36}$/i.test(run.runId) ||
    run.conversationId !== run.runId ||
    !Array.isArray(run.toolCalls) ||
    !Array.isArray(run.executionEvents)
  ) {
    throw new Error(
      `Run artifact does not match the frozen trial ${trial.caseId}`,
    );
  }
  replayRun(run);
  return run;
}

async function readRuns(directory: string, snapshot: Snapshot) {
  const runs = new Map<string, BenchmarkArtifact>();
  const unique = new Set<string>();
  const files = new Set(await readdir(join(directory, 'trials')));
  for (const trial of snapshot.plan.cases) {
    const filename = `${trial.caseId}.json`;
    if (!files.delete(filename)) continue;
    const run = validateArtifact(
      await readJson(join(directory, 'trials', filename)),
      snapshot,
      trial,
    );
    if (unique.has(run.runId)) throw new Error(`Duplicate run ID ${run.runId}`);
    unique.add(run.runId);
    runs.set(trial.caseId, run);
  }
  if ([...files].some((name) => name.endsWith('.json')))
    throw new Error(
      'Experiment trial directory contains an unexpected JSON file',
    );
  return runs;
}

export async function readExperiment(directory: string) {
  const stored = (await readJson(
    join(directory, 'manifest.json'),
  )) as Partial<Snapshot> | null;
  if (
    stored?.schemaVersion !== 1 ||
    !['provider', 'mock', 'scripted'].some(
      (source) => source === stored.source,
    ) ||
    !stored.plan ||
    !isDeepStrictEqual(stored.plan, planExperiment(stored.plan.manifest))
  ) {
    throw new Error(
      'Experiment snapshot is invalid or uses a different engine or harness version',
    );
  }
  const snapshot = stored as Snapshot;
  return {
    snapshot,
    runs: [...(await readRuns(directory, snapshot)).values()],
  };
}

export async function runExperiment(options: BenchmarkOptions) {
  const { directory, source, signal } = options;
  const plan = planExperiment(options.manifest);
  if (plan.manifest.harnessVersion !== harnessVersion)
    throw new Error(
      'Execute or resume using the harness version recorded in the experiment manifest',
    );
  const snapshot: Snapshot = { schemaVersion: 1, source, plan };
  await mkdir(directory, { recursive: true });
  const lockPath = join(directory, '.lock');
  const lock = await open(lockPath, 'wx', 0o600).catch((error: unknown) => {
    if (hasCode(error, 'EEXIST'))
      throw new Error(
        'Experiment is locked. Remove .lock only after verifying the previous runner has exited.',
      );
    throw error;
  });

  try {
    await lock.writeFile(`pid=${process.pid}\n`);
    await mkdir(join(directory, 'trials'), { recursive: true });
    const manifestPath = join(directory, 'manifest.json');
    try {
      const previous = await readJson(manifestPath);
      if (!isDeepStrictEqual(previous, snapshot))
        throw new Error(
          'Cannot resume with a different experiment snapshot or execution source',
        );
    } catch (error) {
      if (!hasCode(error, 'ENOENT')) throw error;
      await publishJson(manifestPath, snapshot);
    }

    const completed = await readRuns(directory, snapshot);
    const runIds = new Set([...completed.values()].map(({ runId }) => runId));
    const pending = plan.cases.filter((trial) => !completed.has(trial.caseId));
    const cap = plan.manifest.estimatedSpendingLimitUsd;
    let reserved = plan.cases
      .filter((trial) => completed.has(trial.caseId))
      .reduce((sum, trial) => sum + micros(trial.estimatedUsdPerRun), 0);
    let cursor = 0;
    let stoppedByEstimate = false;
    let failed = false;
    let failure: unknown;
    options.onProgress?.({
      completed: completed.size,
      total: plan.cases.length,
    });

    function claim() {
      if (failed || stoppedByEstimate || signal?.aborted) return undefined;
      const trial = pending[cursor];
      if (!trial) return undefined;
      const estimate = micros(trial.estimatedUsdPerRun);
      if (cap !== undefined && reserved + estimate > micros(cap)) {
        stoppedByEstimate = true;
        return undefined;
      }
      reserved += estimate;
      cursor++;
      return trial;
    }

    async function worker() {
      for (let trial = claim(); trial; trial = claim()) {
        try {
          const artifact = validateArtifact(
            {
              ...(await options.execute(trial, plan.manifest)),
              benchmark: metadata(snapshot, trial),
            },
            snapshot,
            trial,
          );
          if (runIds.has(artifact.runId))
            throw new Error('Executor produced a duplicate run ID');
          runIds.add(artifact.runId);
          await publishJson(
            join(directory, 'trials', `${trial.caseId}.json`),
            artifact,
          );
          completed.set(trial.caseId, artifact);
          options.onProgress?.({
            completed: completed.size,
            total: plan.cases.length,
            run: artifact,
          });
        } catch (error) {
          if (!failed) failure = error;
          failed = true;
        }
      }
    }
    await Promise.all(
      Array.from(
        { length: Math.min(plan.manifest.concurrency, pending.length) },
        () => worker(),
      ),
    );
    if (failed) throw failure;
    return {
      status:
        completed.size === plan.cases.length
          ? 'complete'
          : signal?.aborted
            ? 'interrupted'
            : 'estimated_limit',
      completed: completed.size,
      total: plan.cases.length,
      estimatedUsdReserved:
        plan.estimatedUsdForPlan === null ? null : reserved / 1_000_000,
    } as const;
  } finally {
    try {
      await lock.close();
    } finally {
      await unlink(lockPath);
    }
  }
}
