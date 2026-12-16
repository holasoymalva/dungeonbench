import { z } from 'zod';
import type { RunRecord } from '@dungeonbench/agent-harness';

export const runSource = z.enum(['provider', 'scripted', 'mock']);
const count = z.number().int().nonnegative();
const value = z.number().nonnegative();
const label = z.string().min(1).max(160);
export const traceId = z.string().regex(/^[a-f0-9]{32}$/i);
export const runId = z.string().uuid();
const safeId = label.regex(/^[a-zA-Z0-9._:/-]+$/);
const amount = z.object({
  amount: value,
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export const budgets = z.object({
  actionBudget: count.optional(),
  tokenBudget: count.optional(),
  maxModelTurns: count.optional(),
  timeoutMs: count.optional(),
});
export const usage = z.object({
  inputTokens: count.nullable().optional(),
  outputTokens: count.nullable().optional(),
  totalTokens: count.nullable().optional(),
});
export const strategy = z.enum(['baseline-v1', 'optimized-v1']);
export const termination = z.enum([
  'victory',
  'health',
  'step_budget',
  'model_turn_limit',
  'token_budget',
  'usage_unavailable',
  'timeout',
  'provider_error',
  'tool_error',
  'no_tool_calls',
]);
export const diagnostics = z.object({
  repeatedToolCalls: count.optional(),
  repeatedObservations: count.optional(),
  movementCycles: count.optional(),
  promptGrowthBytes: z.number().nullable().optional(),
  inputTokenGrowth: z.number().nullable().optional(),
});
export const traceSpan = z.object({
  kind: z.enum(['model', 'tool']),
  turn: count,
  durationMs: value,
  startedAtMs: value.optional(),
  name: z.enum([
    'model',
    'look_around',
    'move',
    'inspect',
    'pick_up',
    'open_door',
    'check_inventory',
    'unknown_tool',
  ]),
  outcome: z.enum([
    'ok',
    'invalid_action',
    'invalid_tool',
    'skipped',
    'infrastructure_error',
    'provider_error',
    'timeout',
  ]),
  actionIndex: count.nullable().optional(),
  usage: usage.optional(),
  promptBytes: count.optional(),
});

export const publicReplay = z.object({
  schemaVersion: z.literal(1),
  publicVersion: z.literal(1),
  source: runSource,
  engineVersion: safeId,
  fixture: safeId,
  seed: z.string().regex(/^public-\d{1,3}$/),
  configuration: budgets.optional(),
  gameEvents: z.array(z.unknown()).max(4096),
  result: z.object({
    status: z.enum(['won', 'failed', 'stopped']),
    steps: count,
    health: count,
  }),
  runId: runId.optional(),
  conversationId: runId.optional(),
  telemetry: z.object({ traceId }).optional(),
  harness: z
    .object({
      strategy,
      flags: z
        .object({
          showRemainingModelTurns: z.boolean(),
          showRemainingMeasuredTokens: z.boolean(),
          compactHistory: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
  variantId: safeId.optional(),
  provider: safeId.optional(),
  modelId: safeId.optional(),
  harnessVersion: safeId.optional(),
  durationMs: value.optional(),
  modelCalls: count.optional(),
  usage: usage.optional(),
  reportedCost: amount.nullable().optional(),
  terminationReason: termination.optional(),
  diagnostics: diagnostics.optional(),
  spans: z.array(traceSpan).max(8192).optional(),
});

const distribution = z.object({
  n: count,
  missing: count,
  median: value.nullable(),
});
const delta = z.object({
  n: count,
  baselineMean: value.nullable(),
  treatmentMean: value.nullable(),
  absolute: z.number().nullable(),
});
const matched = z.object({
  referenceModel: safeId,
  treatmentModel: safeId,
  control: safeId,
  treatment: safeId,
  planned: count,
  gains: count,
  losses: count,
  success: delta,
  allMatched: z.object({
    measurements: z.object({
      totalTokens: delta,
      modelLatencyMs: delta,
      toolCalls: delta,
    }),
  }),
});
export const publicReport = z
  .object({
    source: z.literal('provider'),
    experimentId: safeId,
    engineVersion: safeId,
    harnessVersion: safeId,
    plannedTrials: count,
    recordedTrials: count,
    distinctLayoutsPlanned: count,
    models: z
      .array(
        z.object({
          provider: safeId,
          modelId: safeId,
          variantId: safeId.nullable(),
          harness: z.object({ strategy }),
          planned: count,
          recorded: count,
          successful: count,
          successRate: z.number().min(0).max(1).nullable(),
          providerFailures: count.optional(),
          gameFailures: count.optional(),
          otherStops: count.optional(),
          invalidActions: count,
          allRuns: z.object({
            totalTokens: distribution,
            modelLatencyMs: distribution,
            toolCalls: distribution,
          }),
          allRunCost: z.object({
            missing: count,
            bySourceAndCurrency: z.array(
              z.object({
                source: z.literal('provider'),
                currency: amount.shape.currency,
                median: value.nullable(),
                n: count,
              }),
            ),
          }),
        }),
      )
      .max(256),
    comparisons: z.array(matched).max(1024),
  })
  .refine(
    (report) =>
      report.models.reduce((sum, row) => sum + row.planned, 0) ===
        report.plannedTrials &&
      report.models.reduce((sum, row) => sum + row.recorded, 0) ===
        report.recordedTrials &&
      report.models.every(
        (row) =>
          row.successful <= row.recorded &&
          row.recorded <= row.planned &&
          row.successRate ===
            (row.recorded ? row.successful / row.recorded : null),
      ),
    'Inconsistent experiment counts',
  );

export const publicCatalog = z
  .object({
    publicVersion: z.literal(1),
    kind: z.literal('dungeonbench-catalog'),
    runs: z.array(publicReplay).max(256),
    report: publicReport.optional(),
  })
  .refine(({ runs, report }) => {
    const ids = runs.flatMap((run) => (run.runId ? [run.runId] : []));
    if (new Set(ids).size !== ids.length) return false;
    if (!report) return true;
    if (runs.length !== report.recordedTrials || ids.length !== runs.length)
      return false;
    if (
      runs.some(
        (run) =>
          run.source !== 'provider' ||
          run.engineVersion !== report.engineVersion ||
          run.harnessVersion !== report.harnessVersion,
      )
    )
      return false;
    const group = (row: {
      provider?: string | undefined;
      modelId?: string | undefined;
      variantId?: string | null | undefined;
    }) => JSON.stringify([row.provider, row.modelId, row.variantId ?? null]);
    const modelKeys = report.models.map(group);
    return (
      new Set(modelKeys).size === modelKeys.length &&
      runs.every((run) => modelKeys.includes(group(run))) &&
      report.models.every((row) => {
        const matches = runs.filter((run) => group(run) === group(row));
        return (
          matches.length === row.recorded &&
          matches.filter((run) => run.result.status === 'won').length ===
            row.successful &&
          matches.every(
            (run) =>
              (run.harness?.strategy ?? 'baseline-v1') === row.harness.strategy,
          )
        );
      })
    );
  }, 'Catalog run records do not match the provider report');
export type TraceSpan = z.infer<typeof traceSpan>;
export type PublicReport = z.infer<typeof publicReport>;

export function recordedSpans(
  events: readonly RunRecord['executionEvents'][number][],
) {
  const starts = new Map<
    number,
    { time: number | undefined; bytes: number | undefined }
  >();
  const spans: TraceSpan[] = [];
  for (const event of events) {
    if (event.type === 'model_started') {
      starts.set(event.turn, {
        time: event.startedAtMs,
        bytes: event.sentPromptBytes,
      });
    } else if (
      event.type === 'model_finished' ||
      event.type === 'model_interrupted'
    ) {
      const start = starts.get(event.turn);
      spans.push(
        traceSpan.parse({
          kind: 'model',
          name: 'model',
          turn: event.turn,
          durationMs: event.durationMs,
          startedAtMs: start?.time,
          promptBytes: start?.bytes,
          ...(event.type === 'model_finished'
            ? {
                outcome:
                  event.finishReason === 'error' ? 'provider_error' : 'ok',
                usage: event.usage,
              }
            : { outcome: event.reason }),
        }),
      );
    } else if (event.type === 'tool_call') {
      const { call } = event;
      spans.push(
        traceSpan.parse({
          kind: 'tool',
          name: call.name ?? 'unknown_tool',
          turn: call.turn,
          outcome: call.outcome,
          durationMs: call.durationMs,
          startedAtMs: call.startedAtMs,
          actionIndex: call.actionIndex,
        }),
      );
    }
  }
  return spans;
}
