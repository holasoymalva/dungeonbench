import { harnessStrategySchema } from '@dungeonbench/agent-harness';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  readExperiment,
  type BenchmarkArtifact,
  type Snapshot,
} from './runner.js';

import { compareVariants } from './comparisons.js';

function distribution(values: readonly (number | null | undefined)[]) {
  const observed = values
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
    .sort((a, b) => a - b);
  const n = observed.length;
  const percentile = (q: number) => observed[Math.ceil(q * n) - 1] ?? null;
  return {
    n,
    missing: values.length - n,
    mean: n ? observed.reduce((sum, value) => sum + value, 0) / n : null,
    median: n
      ? (observed[Math.floor((n - 1) / 2)]! + observed[Math.floor(n / 2)]!) / 2
      : null,
    p90: percentile(0.9),
    p95: percentile(0.95),
  };
}

function metrics(runs: readonly BenchmarkArtifact[]) {
  const metric = (
    read: (run: BenchmarkArtifact) => number | null | undefined,
  ) => distribution(runs.map(read));
  const prompts = runs.flatMap((run) =>
    run.executionEvents.filter((event) => event.type === 'model_started'),
  );
  return {
    baselinePromptBytes: distribution(
      prompts.map((event) => event.baselinePromptBytes),
    ),
    sentPromptBytes: distribution(
      prompts.map((event) => event.sentPromptBytes),
    ),
    inputTokens: metric((run) => run.usage?.inputTokens),
    outputTokens: metric((run) => run.usage?.outputTokens),
    totalTokens: metric((run) => run.usage?.totalTokens),
    cachedInputTokens: metric((run) => run.cachedInputTokens),
    modelCalls: metric((run) => run.modelCalls),
    toolCalls: metric((run) => run.toolCallCount),
    invalidToolArguments: metric(
      (run) =>
        run.toolCalls.filter(
          (call) => call.outcome === 'invalid_tool' && call.name !== null,
        ).length,
    ),
    unknownToolCalls: metric(
      (run) =>
        run.toolCalls.filter(
          (call) => call.outcome === 'invalid_tool' && call.name === null,
        ).length,
    ),
    gameRuleRejections: metric(
      (run) =>
        run.toolCalls.filter((call) => call.outcome === 'invalid_action')
          .length,
    ),
    repeatedToolCalls: metric((run) => run.diagnostics?.repeatedToolCalls),
    repeatedObservations: metric(
      (run) => run.diagnostics?.repeatedObservations,
    ),
    longestInvalidStreak: metric(
      (run) => run.diagnostics?.longestInvalidStreak,
    ),
    revisits: metric((run) => run.diagnostics?.revisits),
    movementCycles: metric((run) => run.diagnostics?.movementCycles),
    promptGrowthBytes: metric((run) => run.diagnostics?.promptGrowthBytes),
    inputTokenGrowth: metric((run) => run.diagnostics?.inputTokenGrowth),
    inputOutputTokenRatio: metric(
      (run) => run.diagnostics?.inputOutputTokenRatio,
    ),
    durationMs: metric((run) => run.durationMs),
    modelLatencyMs: distribution(
      runs.flatMap((run) =>
        run.executionEvents.flatMap((event) =>
          event.type === 'model_finished' || event.type === 'model_interrupted'
            ? [event.durationMs]
            : [],
        ),
      ),
    ),
    toolLatencyMs: distribution(
      runs.flatMap((run) =>
        run.toolCalls
          .filter(
            (call) => call.executed || call.outcome === 'infrastructure_error',
          )
          .map((call) => call.durationMs),
      ),
    ),
  };
}

function costs(runs: readonly BenchmarkArtifact[]) {
  const groups = new Map<
    string,
    { source: string; currency: string; amounts: number[] }
  >();
  let missing = 0;
  for (const run of runs) {
    if (!run.reportedCost || !run.costSource) {
      missing++;
      continue;
    }
    const { amount, currency } = run.reportedCost;
    const key = `${run.costSource}/${currency}`;
    const group = groups.get(key) ?? {
      source: run.costSource,
      currency,
      amounts: [],
    };
    group.amounts.push(amount);
    groups.set(key, group);
  }
  return {
    missing,
    bySourceAndCurrency: [...groups.values()].map(
      ({ source, currency, amounts }) => ({
        source,
        currency,
        total: amounts.reduce((sum, value) => sum + value, 0),
        ...distribution(amounts),
      }),
    ),
  };
}

export function buildReport(
  snapshot: Snapshot,
  runs: readonly BenchmarkArtifact[],
) {
  const { plan, source } = snapshot;
  const groups = plan.manifest.models.flatMap((model) =>
    (plan.manifest.variants ?? [null]).map((variant) => ({
      ...model,
      variantId: variant?.id ?? null,
      harness: variant?.harness ?? harnessStrategySchema.parse({}),
    })),
  );
  const models = groups.map(({ provider, modelId, variantId, harness }) => {
    const trials = plan.cases.filter(
      (entry) =>
        entry.provider === provider &&
        entry.modelId === modelId &&
        (entry.variant?.id ?? null) === variantId,
    );
    const recorded = runs.filter(
      (entry) =>
        entry.provider === provider &&
        entry.modelId === modelId &&
        (entry.benchmark.variantId ?? null) === variantId,
    );
    const escaped = recorded.filter((run) => run.result.status === 'won');
    const terminationReasons: Record<string, number> = Object.create(
      null,
    ) as Record<string, number>;
    const traces = new Map<
      string,
      {
        runId: string;
        traceId: string;
        conversationId: string;
        terminationReason: string;
      }
    >();
    for (const run of recorded) {
      terminationReasons[run.terminationReason] =
        (terminationReasons[run.terminationReason] ?? 0) + 1;
      if (run.telemetry?.traceId && !traces.has(run.terminationReason)) {
        traces.set(run.terminationReason, {
          runId: run.runId,
          traceId: run.telemetry.traceId,
          conversationId: run.conversationId,
          terminationReason: run.terminationReason,
        });
      }
    }
    const gameFailures = recorded.filter((run) =>
      ['health', 'step_budget'].includes(run.terminationReason),
    ).length;
    const providerFailures = terminationReasons.provider_error ?? 0;
    const toolInfrastructureFailures = terminationReasons.tool_error ?? 0;
    return {
      provider,
      modelId,
      variantId,
      harness,
      planned: trials.length,
      recorded: recorded.length,
      distinctLayoutsRecorded: new Set(
        recorded.map((run) => run.benchmark.layoutHash),
      ).size,
      successful: escaped.length,
      unsuccessful: recorded.length - escaped.length,
      successRate: recorded.length ? escaped.length / recorded.length : null,
      gameFailures,
      providerFailures,
      toolInfrastructureFailures,
      otherStops:
        recorded.length -
        escaped.length -
        gameFailures -
        providerFailures -
        toolInfrastructureFailures,
      terminationReasons,
      allRuns: metrics(recorded),
      successfulRuns: metrics(escaped),
      allRunCost: costs(recorded),
      successfulRunCost: costs(escaped),
      traces: [...traces.values()],
    };
  });
  return {
    schemaVersion: 1,
    source,
    configuration: plan.manifest,
    plannedTrials: plan.cases.length,
    recordedTrials: runs.length,
    distinctLayoutsPlanned: plan.distinctLayouts,
    distinctLayoutsRecorded: new Set(
      runs.map((run) => run.benchmark.layoutHash),
    ).size,
    estimatedUsdForPlan: plan.estimatedUsdForPlan,
    maxProviderRequests: plan.maxProviderRequests,
    models,
    comparisons: compareVariants(snapshot, runs),
    limitations: [
      'Success rate uses all recorded trials, including provider errors. Unrecorded trials are shown separately.',
      'Samples from repeated trials on one layout are correlated. Small samples and incomplete schedules limit comparisons.',
      'Latency and token counts use recorded measurements. Model latency includes interrupted calls. Tool latency excludes skipped calls.',
      'Provider accounting and tokenizers differ. Missing values are excluded from distributions and counted separately.',
      'Repeated actions and revisits are descriptive and can be part of a successful route.',
      'Trace IDs indicate locally recorded sampled spans. Remote ingestion may differ.',
      'Matched deltas use only pairs with measurements on both sides. In successful-only deltas both agents must have escaped.',
      'Smaller token counts alone do not establish an improvement when escape rates decline. Comparisons are descriptive.',
    ],
  };
}

type Summary = ReturnType<typeof buildReport>;
const display = (value: number | null): string =>
  value === null ? '—' : Number(value.toPrecision(6)).toString();
const csvValue = (value: string | number | null): string =>
  value === null
    ? ''
    : typeof value === 'number'
      ? String(value)
      : `"${value.replaceAll('"', '""')}"`;

function toCsv(report: Summary): string {
  const rows: (string | number | null)[][] = [
    [
      'source',
      'provider',
      'model_id',
      'variant',
      'cohort',
      'kind',
      'metric',
      'n',
      'missing',
      'mean',
      'median',
      'p90',
      'p95',
      'value',
      'unit',
      'reference_model',
      'control_variant',
      'baseline_mean',
      'treatment_mean',
      'percent_difference',
    ],
  ];
  for (const model of report.models) {
    const prefix = [
      report.source,
      model.provider,
      model.modelId,
      model.variantId,
    ];
    for (const [name, value] of Object.entries({
      planned: model.planned,
      recorded: model.recorded,
      successful: model.successful,
      unsuccessful: model.unsuccessful,
      successRate: model.successRate,
      gameFailures: model.gameFailures,
      providerFailures: model.providerFailures,
      toolInfrastructureFailures: model.toolInfrastructureFailures,
      otherStops: model.otherStops,
    })) {
      rows.push([
        ...prefix,
        'all',
        'outcome',
        name,
        null,
        null,
        null,
        null,
        null,
        null,
        value,
        null,
      ]);
    }
    for (const [reason, count] of Object.entries(model.terminationReasons)) {
      rows.push([
        ...prefix,
        'all',
        'termination',
        reason,
        null,
        null,
        null,
        null,
        null,
        null,
        count,
        null,
      ]);
    }
    for (const [cohort, distributions, costs] of [
      ['all', model.allRuns, model.allRunCost],
      ['successful', model.successfulRuns, model.successfulRunCost],
    ] as const) {
      for (const [name, stats] of Object.entries(distributions)) {
        rows.push([
          ...prefix,
          cohort,
          'distribution',
          name,
          stats.n,
          stats.missing,
          stats.mean,
          stats.median,
          stats.p90,
          stats.p95,
          null,
          null,
        ]);
      }
      rows.push([
        ...prefix,
        cohort,
        'cost',
        'unknown',
        null,
        costs.missing,
        null,
        null,
        null,
        null,
        null,
        null,
      ]);
      for (const cost of costs.bySourceAndCurrency) {
        rows.push([
          ...prefix,
          cohort,
          'cost',
          cost.source,
          cost.n,
          null,
          cost.mean,
          cost.median,
          cost.p90,
          cost.p95,
          cost.total,
          cost.currency,
        ]);
      }
    }
  }
  for (const comparison of report.comparisons) {
    const [provider, modelId] = comparison.treatmentModel.split('/');
    const prefix = [report.source, provider!, modelId!, comparison.treatment];
    const writeDelta = (
      cohort: string,
      metric: string,
      value: typeof comparison.success,
      unit: string | null = null,
    ) =>
      rows.push([
        ...prefix,
        cohort,
        'matched_difference',
        metric,
        value.n,
        value.missing,
        null,
        null,
        null,
        null,
        value.absolute,
        unit,
        comparison.referenceModel,
        comparison.control,
        value.baselineMean,
        value.treatmentMean,
        value.percent,
      ]);
    writeDelta('all-matched', 'successRate', comparison.success, 'fraction');
    for (const [metric, value] of Object.entries({
      plannedPairs: comparison.planned,
      missingControlTrials: comparison.missingBaselineTrials,
      missingTreatmentTrials: comparison.missingTreatmentTrials,
      escapesGained: comparison.gains,
      escapesLost: comparison.losses,
    }))
      rows.push([
        ...prefix,
        'all-matched',
        'matched_count',
        metric,
        null,
        null,
        null,
        null,
        null,
        null,
        value,
        null,
        comparison.referenceModel,
        comparison.control,
      ]);
    for (const [cohort, result] of [
      ['all-matched', comparison.allMatched],
      ['both-successful', comparison.bothSuccessful],
    ] as const) {
      for (const [metric, value] of Object.entries(result.measurements))
        writeDelta(cohort, metric, value);
      for (const cost of result.cost)
        writeDelta(cohort, 'recordedCost', cost, cost.sourceAndCurrency);
    }
  }
  return (
    rows
      .map((row) =>
        Array.from({ length: rows[0]!.length }, (_, index) =>
          csvValue(row[index] ?? null),
        ).join(','),
      )
      .join('\n') + '\n'
  );
}

function toMarkdown(report: Summary): string {
  const lines = [
    `# Experiment ${report.configuration.experimentId}`,
    '',
    `Source: **${report.source}**. Recorded trials: **${report.recordedTrials}/${report.plannedTrials}**. Distinct layouts recorded: **${report.distinctLayoutsRecorded}/${report.distinctLayoutsPlanned}**.`,
    '',
    '## Configuration',
    '',
    '```json',
    JSON.stringify(report.configuration, null, 2),
    '```',
    '',
    '## Model comparison',
    '',
    '| Model and variant | Recorded / planned | Escaped | Unsuccessful | Success rate | Game failures | Provider failures | Tool errors | Other stops |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.models.map(
      (model) =>
        `| \`${model.provider}/${model.modelId}${model.variantId ? ' / ' + model.variantId : ''}\` | ${model.recorded}/${model.planned} | ${model.successful} | ${model.unsuccessful} | ${model.successRate === null ? '—' : display(model.successRate * 100) + '%'} | ${model.gameFailures} | ${model.providerFailures} | ${model.toolInfrastructureFailures} | ${model.otherStops} |`,
    ),
    '',
  ];
  for (const model of report.models) {
    lines.push(
      `### ${model.provider}/${model.modelId}${model.variantId ? ' / ' + model.variantId : ''}`,
      '',
    );
    lines.push(
      'Termination counts: ' +
        (Object.entries(model.terminationReasons)
          .map(([reason, n]) => `\`${reason}\` ${n}`)
          .join(', ') || 'none recorded'),
      '',
    );
    for (const [title, distributions, cost] of [
      ['All recorded trials', model.allRuns, model.allRunCost],
      ['Successful trials', model.successfulRuns, model.successfulRunCost],
    ] as const) {
      lines.push(
        `#### ${title}`,
        '',
        '| Measurement | n | Missing | Mean | Median | P90 | P95 |',
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
      );
      for (const [measurement, stats] of Object.entries(distributions)) {
        lines.push(
          `| ${measurement} | ${stats.n} | ${stats.missing} | ${display(stats.mean)} | ${display(stats.median)} | ${display(stats.p90)} | ${display(stats.p95)} |`,
        );
      }
      lines.push(
        '',
        `Missing recorded cost: ${cost.missing}. Reported totals by source and currency: ${cost.bySourceAndCurrency.map((entry) => `${display(entry.total)} ${entry.currency} (${entry.source}, n=${entry.n})`).join(', ') || 'none'}.`,
        '',
      );
    }
    if (model.traces.length) {
      lines.push(
        'Representative locally recorded traces:',
        '',
        ...model.traces.map(
          (trace) =>
            `- ${trace.terminationReason}: trace \`${trace.traceId}\`, conversation \`${trace.conversationId}\`.`,
        ),
        '',
      );
    }
  }
  if (report.comparisons.length) lines.push('## Matched comparisons', '');
  for (const comparison of report.comparisons) {
    const success = comparison.success;
    lines.push(
      `### ${comparison.treatmentModel} / ${comparison.treatment} vs ${comparison.referenceModel} / ${comparison.control}`,
      '',
      `Matched: ${success.n}/${comparison.planned}. Missing control trials: ${comparison.missingBaselineTrials}. Missing treatment trials: ${comparison.missingTreatmentTrials}. Escapes gained: ${comparison.gains}. Escapes lost: ${comparison.losses}.`,
      '',
      `Escape rate change: ${display(success.absolute === null ? null : success.absolute * 100)} percentage points (${display(success.percent)}% relative).`,
      '',
    );
    for (const [label, group] of [
      ['All matched', comparison.allMatched],
      ['Both successful', comparison.bothSuccessful],
    ] as const) {
      lines.push(
        `#### ${label} (n=${group.pairs})`,
        '',
        '| Measurement | Paired n | Missing | Control mean | Treatment mean | Difference | Relative % |',
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
      );
      for (const [name, measure] of [
        ...Object.entries(group.measurements),
        ...group.cost.map(
          (cost) => [`Cost (${cost.sourceAndCurrency})`, cost] as const,
        ),
      ]) {
        lines.push(
          `| ${name} | ${measure.n} | ${measure.missing} | ${display(measure.baselineMean)} | ${display(measure.treatmentMean)} | ${display(measure.absolute)} | ${display(measure.percent)} |`,
        );
      }
      lines.push(
        '',
        `Pairs without comparable provider cost: ${group.costMissing}.`,
        '',
      );
    }
  }
  lines.push(
    '## Limitations',
    '',
    ...report.limitations.map((text) => `- ${text}`),
    '',
  );
  return lines.join('\n');
}

export async function writeReport(experimentDirectory: string) {
  const { snapshot, runs } = await readExperiment(experimentDirectory);
  const report = buildReport(snapshot, runs);
  const directory = join(experimentDirectory, 'reports', randomUUID());
  await mkdir(directory, { recursive: true, mode: 0o700 });
  for (const [name, contents] of [
    ['summary.json', JSON.stringify(report, null, 2) + '\n'],
    ['summary.csv', toCsv(report)],
    ['report.md', toMarkdown(report)],
  ] as const) {
    await writeFile(join(directory, name), contents, {
      flag: 'wx',
      mode: 0o600,
    });
  }
  return { directory, report };
}
