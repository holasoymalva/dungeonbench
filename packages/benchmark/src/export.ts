import { createGame, type GameState } from '@dungeonbench/dungeon-engine';
import { replayRun, type RunRecord } from '@dungeonbench/agent-harness';
import { isDeepStrictEqual } from 'node:util';
import { buildReport } from './report.js';
import { readExperiment, type BenchmarkArtifact } from './runner.js';
import { publicCatalog, publicReplay, recordedSpans } from './public.js';
import type { RunSource } from './manifest.js';

export function exportReplay(
  input: unknown,
  source: RunSource,
  includeTrace = false,
) {
  let state: GameState | undefined;
  const { events, result } = replayRun(input, (frame) => {
    state ??= frame.state;
  });
  const initial = state!;
  const run = input as Partial<RunRecord>;
  const { fixture } = initial;
  const variantId = (input as Partial<BenchmarkArtifact>).benchmark?.variantId;
  let seed: string | undefined;
  // The original seed is arbitrary user text. Find a public seed for the exact initial layout.
  for (let index = 0; index < 256; index++) {
    const candidate = 'public-' + index;
    if (isDeepStrictEqual(createGame(fixture, candidate).map, initial.map)) {
      seed = candidate;
      break;
    }
  }
  if (!seed) throw new Error('No public seed reproduces the recorded layout');
  const model =
    source === 'scripted'
      ? {}
      : {
          modelId: run.modelId,
          variantId,
          provider: run.provider,
          harness: run.harness,
          harnessVersion: run.harnessVersion,
          usage: run.usage,
          reportedCost:
            run.costSource === 'provider' ? run.reportedCost : undefined,
          durationMs: run.durationMs,
          modelCalls: run.modelCalls,
          diagnostics: run.diagnostics,
          spans: recordedSpans(run.executionEvents ?? []),
        };
  const output = publicReplay.parse({
    ...model,
    schemaVersion: 1,
    publicVersion: 1,
    source,
    engineVersion: run.engineVersion,
    fixture,
    seed,
    gameEvents: events,
    result,
    configuration: run.configuration,
    runId: run.runId,
    terminationReason: run.terminationReason,
    ...(includeTrace && source === 'provider'
      ? {
          conversationId: run.conversationId,
          telemetry: run.telemetry?.traceId
            ? { traceId: run.telemetry.traceId }
            : undefined,
        }
      : {}),
  });
  replayRun(output);
  return output;
}

export async function exportExperiment(
  directory: string,
  includeTrace = false,
) {
  const { snapshot, runs } = await readExperiment(directory);
  const summary = buildReport(snapshot, runs);
  const report =
    summary.source === 'provider'
      ? {
          source: summary.source,
          experimentId: summary.configuration.experimentId,
          engineVersion: summary.configuration.engineVersion,
          harnessVersion: summary.configuration.harnessVersion,
          plannedTrials: summary.plannedTrials,
          recordedTrials: summary.recordedTrials,
          distinctLayoutsPlanned: summary.distinctLayoutsPlanned,
          models: summary.models.map((row) => ({
            ...row,
            invalidActions: runs
              .filter(
                (run) =>
                  run.provider === row.provider &&
                  run.modelId === row.modelId &&
                  (run.benchmark.variantId ?? null) === row.variantId,
              )
              .flatMap((run) => run.toolCalls)
              .filter(
                (call) =>
                  call.outcome === 'invalid_tool' ||
                  call.outcome === 'invalid_action',
              ).length,
          })),
          comparisons: summary.comparisons,
        }
      : undefined;
  return publicCatalog.parse({
    publicVersion: 1,
    kind: 'dungeonbench-catalog',
    runs: runs.map((run) => exportReplay(run, snapshot.source, includeTrace)),
    report,
  });
}
