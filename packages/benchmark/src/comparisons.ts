import type { BenchmarkArtifact, Snapshot } from './runner.js';

const mean = (values: readonly number[]) =>
  values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;

function measures(run: BenchmarkArtifact) {
  return {
    inputTokens: run.usage?.inputTokens,
    outputTokens: run.usage?.outputTokens,
    totalTokens: run.usage?.totalTokens,
    modelCalls: run.modelCalls,
    toolCalls: run.toolCallCount,
    invalidToolArguments: run.toolCalls.filter(
      (call) => call.outcome === 'invalid_tool' && call.name !== null,
    ).length,
    gameRuleRejections: run.toolCalls.filter(
      (call) => call.outcome === 'invalid_action',
    ).length,
    meanSentPromptBytes: mean(
      run.diagnostics?.contextByTurn
        .map(({ promptBytes }) => promptBytes)
        .filter(Number.isFinite) ?? [],
    ),
    promptGrowthBytes: run.diagnostics?.promptGrowthBytes,
    inputTokenGrowth: run.diagnostics?.inputTokenGrowth,
    movementCycles: run.diagnostics?.movementCycles,
    durationMs: run.durationMs,
    modelLatencyMs: mean(
      run.executionEvents
        .flatMap((event) =>
          event.type === 'model_finished' || event.type === 'model_interrupted'
            ? [event.durationMs]
            : [],
        )
        .filter(Number.isFinite),
    ),
    toolLatencyMs: mean(
      run.toolCalls
        .filter(
          (call) => call.executed || call.outcome === 'infrastructure_error',
        )
        .map((call) => call.durationMs)
        .filter(Number.isFinite),
    ),
  };
}

type Metric = keyof ReturnType<typeof measures>;
type Pair = readonly [BenchmarkArtifact, BenchmarkArtifact];
type Delta = ReturnType<typeof delta>;

const metricNames = [
  'inputTokens',
  'outputTokens',
  'totalTokens',
  'modelCalls',
  'toolCalls',
  'invalidToolArguments',
  'gameRuleRejections',
  'meanSentPromptBytes',
  'promptGrowthBytes',
  'inputTokenGrowth',
  'movementCycles',
  'durationMs',
  'modelLatencyMs',
  'toolLatencyMs',
] as const satisfies readonly Metric[];

function delta(
  values: readonly (readonly [number, number])[],
  eligible: number,
) {
  const baselineMean = mean(values.map(([baseline]) => baseline));
  const treatmentMean = mean(values.map(([, treatment]) => treatment));
  const absolute =
    baselineMean !== null && treatmentMean !== null
      ? treatmentMean - baselineMean
      : null;
  return {
    n: values.length,
    missing: eligible - values.length,
    baselineMean,
    treatmentMean,
    absolute,
    percent:
      absolute !== null && baselineMean
        ? (100 * absolute) / baselineMean
        : null,
  };
}

function analyze(pairs: Pair[]) {
  const values = pairs.map(
    ([base, next]) => [measures(base), measures(next)] as const,
  );
  const measurements = Object.fromEntries(
    metricNames.map((name) => [
      name,
      delta(
        values.flatMap(([base, next]) => {
          const a = base[name];
          const b = next[name];
          return typeof a === 'number' &&
            Number.isFinite(a) &&
            typeof b === 'number' &&
            Number.isFinite(b)
            ? [[a, b] as const]
            : [];
        }),
        pairs.length,
      ),
    ]),
  ) as Record<Metric, Delta>;
  const knownCosts = new Map<string, [number, number][]>();
  for (const [base, next] of pairs) {
    if (
      !base.reportedCost ||
      !next.reportedCost ||
      !base.costSource ||
      base.costSource !== next.costSource ||
      base.reportedCost.currency !== next.reportedCost.currency
    )
      continue;
    const key = `${base.costSource}/${base.reportedCost.currency}`;
    const values = knownCosts.get(key) ?? [];
    values.push([base.reportedCost.amount, next.reportedCost.amount]);
    knownCosts.set(key, values);
  }
  return {
    pairs: pairs.length,
    measurements,
    cost: [...knownCosts.entries()].map(([sourceAndCurrency, values]) => ({
      sourceAndCurrency,
      ...delta(values, pairs.length),
    })),
    costMissing:
      pairs.length -
      [...knownCosts.values()].reduce((sum, values) => sum + values.length, 0),
  };
}

function compare(
  referenceModel: string,
  treatmentModel: string,
  control: string,
  treatment: string,
  planned: number,
  runs: readonly BenchmarkArtifact[],
) {
  const forVariant = (model: string, variant: string) =>
    new Map(
      runs.flatMap((run) =>
        run.benchmark.matchId &&
        `${run.provider}/${run.modelId}` === model &&
        run.benchmark.variantId === variant
          ? [[run.benchmark.matchId, run] as const]
          : [],
      ),
    );
  const baseline = forVariant(referenceModel, control);
  const variants = forVariant(treatmentModel, treatment);
  const pairs: Pair[] = [];
  for (const [match, before] of baseline) {
    const after = variants.get(match);
    if (after) pairs.push([before, after]);
  }
  const won = (run: BenchmarkArtifact) => run.result.status === 'won';
  const bothWon = pairs.filter(([before, after]) => won(before) && won(after));
  return {
    referenceModel,
    treatmentModel,
    control,
    treatment,
    planned,
    missingBaselineTrials: planned - baseline.size,
    missingTreatmentTrials: planned - variants.size,
    gains: pairs.filter(([before, after]) => !won(before) && won(after)).length,
    losses: pairs.filter(([before, after]) => won(before) && !won(after))
      .length,
    success: delta(
      pairs.map(([before, after]) => [Number(won(before)), Number(won(after))]),
      pairs.length,
    ),
    allMatched: analyze(pairs),
    bothSuccessful: analyze(bothWon),
    pairs: pairs.map(([before, after]) => ({
      matchId: before.benchmark.matchId!,
      fixture: before.fixture,
      repetition: before.benchmark.repetition,
      baselineRunId: before.runId,
      treatmentRunId: after.runId,
    })),
  };
}

export function compareVariants(
  snapshot: Snapshot,
  runs: readonly BenchmarkArtifact[],
) {
  const { manifest } = snapshot.plan;
  const variants = manifest.variants;
  const control = variants?.find(
    (variant) => variant.harness.strategy === 'baseline-v1',
  );
  if (!control || !variants) return [];
  const planned =
    manifest.fixtures.length * manifest.seeds.length * manifest.repetitions;
  const reference = manifest.crossModelReference;
  const referenceId = reference && `${reference.provider}/${reference.modelId}`;
  return manifest.models.flatMap(({ provider, modelId }) => {
    const id = `${provider}/${modelId}`;
    return variants
      .filter(({ id }) => id !== control.id)
      .flatMap((variant) => [
        compare(id, id, control.id, variant.id, planned, runs),
        ...(referenceId && referenceId !== id
          ? [compare(referenceId, id, control.id, variant.id, planned, runs)]
          : []),
      ]);
  });
}
