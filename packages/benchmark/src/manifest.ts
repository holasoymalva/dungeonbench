import { createHash } from 'node:crypto';
import { harnessStrategySchema } from '@dungeonbench/agent-harness';
import { createGame, fixtureIds } from '@dungeonbench/dungeon-engine';
import enginePackage from '@dungeonbench/dungeon-engine/package.json' with { type: 'json' };
import harnessPackage from '@dungeonbench/agent-harness/package.json' with { type: 'json' };
import { z } from 'zod';

const amount = z
  .number()
  .nonnegative()
  .max(100_000)
  .refine(
    (usd) => Math.abs(Math.round(usd * 1_000_000) - usd * 1_000_000) < 1e-7,
    'Use no more than six USD decimals',
  );
const model = z.strictObject({
  provider: z.enum(['openai', 'anthropic', 'google']),
  modelId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/),
  estimatedUsdPerRun: amount.optional(),
});
const modelReference = model.pick({ provider: true, modelId: true });
const variant = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  harness: harnessStrategySchema,
});
export const manifestSchema = z
  .strictObject({
    experimentId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    engineVersion: z.literal(enginePackage.version),
    harnessVersion: z.union([
      z.literal(harnessPackage.version),
      z.literal('0.3.0'),
    ]),
    variants: z.array(variant).min(2).max(4).optional(),
    crossModelReference: modelReference.optional(),
    models: z.array(model).min(1).max(32),
    fixtures: z.array(z.enum(fixtureIds)).min(1),
    seeds: z.array(z.string().min(1).max(128)).min(1).max(128),
    repetitions: z.int().min(1).max(100),
    budgets: z.strictObject({
      tokenBudget: z.int().positive(),
      actionBudget: z.int().positive(),
      maxModelTurns: z.int().min(1).max(10_000),
      timeoutMs: z.int().min(1).max(2_147_483_647),
    }),
    concurrency: z.int().min(1).max(32).default(1),
    estimatedSpendingLimitUsd: amount.optional(),
  })
  .superRefine((value, ctx) => {
    for (const [field, list] of [
      [
        'models',
        value.models.map(({ provider, modelId }) => `${provider}/${modelId}`),
      ],
      ['fixtures', value.fixtures],
      ['seeds', value.seeds],
      ['variants', value.variants?.map(({ id }) => id) ?? []],
    ] as const) {
      if (new Set(list).size !== list.length)
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Duplicate entries',
        });
    }
    if (
      value.models.length *
        value.fixtures.length *
        value.seeds.length *
        value.repetitions *
        (value.variants?.length ?? 1) >
      10_000
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'At most 10,000 runs per experiment',
      });
    }
    if (value.variants) {
      const controls = value.variants.filter(
        (entry) => entry.harness.strategy === 'baseline-v1',
      );
      const distinct = new Set(
        value.variants.map(({ harness }) => JSON.stringify(harness.flags)),
      );
      if (
        controls.length !== 1 ||
        distinct.size !== value.variants.length ||
        value.harnessVersion !== harnessPackage.version
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['variants'],
          message:
            'Use the current harness, one baseline-v1 control, and distinct flag sets',
        });
      }
    }
    if (value.crossModelReference) {
      const reference = value.crossModelReference;
      if (
        !value.variants ||
        value.models.length < 2 ||
        !value.models.some(
          ({ provider, modelId }) =>
            provider === reference.provider && modelId === reference.modelId,
        )
      )
        ctx.addIssue({
          code: 'custom',
          path: ['crossModelReference'],
          message:
            'Reference must be a listed model in a multi-model variant experiment',
        });
    }
    if (
      value.estimatedSpendingLimitUsd !== undefined &&
      value.models.some((entry) => entry.estimatedUsdPerRun === undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['models'],
        message:
          'Each model needs estimatedUsdPerRun when using a spending limit',
      });
    }
  });

type PlannedTrial = {
  caseId: string;
  fixture: (typeof fixtureIds)[number];
  seed: string;
  layoutHash: string;
  repetition: number;
  matchId?: string;
  variant?: z.output<typeof variant>;
} & z.output<typeof model>;

export type ExperimentManifest = z.infer<typeof manifestSchema>;
export type ModelSpec = z.infer<typeof model>;
export type Provider = ModelSpec['provider'];
export type RunSource = 'provider' | 'mock' | 'scripted';

const sha256 = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function planExperiment(input: unknown) {
  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success)
    throw new Error(
      `Invalid experiment manifest: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'manifest'}: ${i.message}`).join('; ')}`,
    );
  const manifest = parsed.data;
  const layouts = manifest.fixtures.flatMap((fixture) =>
    manifest.seeds.map((seed) => {
      const { map, player } = createGame(fixture, seed);
      return { fixture, seed, layoutHash: sha256({ map, player }) };
    }),
  );
  const cases = layouts.flatMap((layout, layoutIndex) =>
    Array.from(
      { length: manifest.repetitions },
      (_, index) => index + 1,
    ).flatMap((repetition) => {
      const matchId = sha256([
        manifest.experimentId,
        layout.fixture,
        layout.seed,
        repetition,
      ]);
      return manifest.models.flatMap((entry, modelIndex): PlannedTrial[] => {
        const base = { ...layout, ...entry, repetition };
        const caseKey = [
          manifest.experimentId,
          layout.fixture,
          layout.seed,
          repetition,
          entry.provider,
          entry.modelId,
        ];
        if (!manifest.variants) return [{ ...base, caseId: sha256(caseKey) }];
        // Rotate the order inside matched cases to balance which variant runs first.
        const offset =
          (layoutIndex + repetition - 1 + modelIndex) %
          manifest.variants.length;
        const ordered = [
          ...manifest.variants.slice(offset),
          ...manifest.variants.slice(0, offset),
        ];
        return ordered.map((variant) => ({
          ...base,
          matchId,
          variant,
          caseId: sha256([...caseKey, variant.id]),
        }));
      });
    }),
  );
  return {
    manifest,
    cases,
    distinctLayouts: new Set(layouts.map(({ layoutHash }) => layoutHash)).size,
    maxProviderRequests: cases.length * manifest.budgets.maxModelTurns,
    estimatedUsdForPlan: cases.every(
      (entry) => entry.estimatedUsdPerRun !== undefined,
    )
      ? cases.reduce(
          (total, entry) => total + micros(entry.estimatedUsdPerRun),
          0,
        ) / 1_000_000
      : null,
  };
}

export const micros = (usd?: number): number =>
  Math.round((usd ?? 0) * 1_000_000);
export type ExperimentPlan = ReturnType<typeof planExperiment>;
export type Trial = ExperimentPlan['cases'][number];
