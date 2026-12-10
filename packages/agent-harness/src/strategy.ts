import { z } from 'zod';

export const strategies = ['baseline-v1', 'optimized-v1'] as const;

export const harnessStrategySchema = z
  .strictObject({
    strategy: z.enum(strategies).default('baseline-v1'),
    flags: z
      .strictObject({
        showRemainingModelTurns: z.boolean().default(false),
        showRemainingMeasuredTokens: z.boolean().default(false),
      })
      .prefault({}),
  })
  .superRefine(({ strategy, flags }, context) => {
    if (strategy === 'baseline-v1' && Object.values(flags).some(Boolean)) {
      context.addIssue({
        code: 'custom',
        path: ['flags'],
        message: 'baseline-v1 cannot enable experimental flags',
      });
    }
  });

export type HarnessSelection = z.input<typeof harnessStrategySchema>;
export type HarnessConfiguration = z.output<typeof harnessStrategySchema>;

export function preparePrompt(
  history: readonly unknown[],
  configuration: HarnessConfiguration,
  remaining: { modelTurnsAfterCurrent: number; measuredTokens: number | null },
) {
  const baseline = JSON.stringify(history);
  const { showRemainingModelTurns, showRemainingMeasuredTokens } =
    configuration.flags;
  if (!showRemainingModelTurns && !showRemainingMeasuredTokens)
    return { baseline, sent: baseline };
  const budgets = {
    ...(showRemainingModelTurns
      ? { modelTurnsAfterCurrentRequest: remaining.modelTurnsAfterCurrent }
      : {}),
    ...(showRemainingMeasuredTokens
      ? {
          measuredTokensRemainingBeforeCurrentRequest: remaining.measuredTokens,
        }
      : {}),
  };
  return { baseline, sent: JSON.stringify({ history, budgets }) };
}
