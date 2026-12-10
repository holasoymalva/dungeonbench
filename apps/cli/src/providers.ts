import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { RunOptions, TokenUsage } from '@dungeonbench/agent-harness';
import type { ModelSpec, Provider } from '@dungeonbench/benchmark';

const keyNames: Record<Provider, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
};

export function parseModel(value: string): ModelSpec {
  const match =
    /^(openai|anthropic|google)\/([A-Za-z0-9][A-Za-z0-9._:-]{0,127})$/.exec(
      value,
    );
  if (!match?.[2])
    throw new Error(
      'Use --model openai/<model>, anthropic/<model>, or google/<model>',
    );
  return { provider: match[1] as Provider, modelId: match[2] };
}

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function nested(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

export function createRunnerModel(
  spec: ModelSpec,
  env: NodeJS.ProcessEnv = process.env,
  fetch?: typeof globalThis.fetch,
): Pick<
  RunOptions,
  | 'model'
  | 'provider'
  | 'readReportedUsage'
  | 'readCachedInputTokens'
  | 'readProviderUsage'
> {
  const keyName = keyNames[spec.provider];
  const apiKey = env[keyName]?.trim();
  if (!apiKey)
    throw new Error(`Set ${keyName} in the shell or repository .env`);
  const options = { apiKey, ...(fetch ? { fetch } : {}) };
  const model =
    spec.provider === 'openai'
      ? createOpenAI(options).chat(spec.modelId)
      : spec.provider === 'anthropic'
        ? createAnthropic(options)(spec.modelId)
        : createGoogleGenerativeAI(options)(spec.modelId);

  const usageDetails: NonNullable<RunOptions['readProviderUsage']> = (raw) => {
    const fields: Record<string, unknown> =
      spec.provider === 'openai'
        ? {
            prompt_tokens: raw?.prompt_tokens,
            completion_tokens: raw?.completion_tokens,
            total_tokens: raw?.total_tokens,
            cached_tokens: nested(raw?.prompt_tokens_details, 'cached_tokens'),
            reasoning_tokens: nested(
              raw?.completion_tokens_details,
              'reasoning_tokens',
            ),
          }
        : spec.provider === 'anthropic'
          ? {
              input_tokens: raw?.input_tokens,
              output_tokens: raw?.output_tokens,
              cache_read_input_tokens: raw?.cache_read_input_tokens,
              cache_creation_input_tokens: raw?.cache_creation_input_tokens,
              thinking_tokens: nested(
                raw?.output_tokens_details,
                'thinking_tokens',
              ),
            }
          : {
              promptTokenCount: raw?.promptTokenCount,
              candidatesTokenCount: raw?.candidatesTokenCount,
              totalTokenCount: raw?.totalTokenCount,
              thoughtsTokenCount: raw?.thoughtsTokenCount,
              cachedContentTokenCount: raw?.cachedContentTokenCount,
              toolUsePromptTokenCount: raw?.toolUsePromptTokenCount,
            };
    return Object.fromEntries(
      Object.entries(fields).flatMap(([key, value]) => {
        const count = number(value);
        return count === null ? [] : [[key, count]];
      }),
    );
  };

  const readReportedUsage: NonNullable<RunOptions['readReportedUsage']> = (
    raw,
  ): TokenUsage => {
    const usage = usageDetails(raw);
    if (spec.provider === 'openai')
      return {
        inputTokens: usage.prompt_tokens ?? null,
        outputTokens: usage.completion_tokens ?? null,
        totalTokens: usage.total_tokens ?? null,
      };
    if (spec.provider === 'anthropic')
      return {
        inputTokens:
          usage.input_tokens === undefined
            ? null
            : usage.input_tokens +
              (usage.cache_read_input_tokens ?? 0) +
              (usage.cache_creation_input_tokens ?? 0),
        outputTokens: usage.output_tokens ?? null,
        totalTokens: null,
      };
    const inputTokens =
      usage.promptTokenCount === undefined
        ? null
        : usage.promptTokenCount + (usage.toolUsePromptTokenCount ?? 0);
    const totalTokens = usage.totalTokenCount ?? null;
    return {
      inputTokens,
      outputTokens:
        usage.candidatesTokenCount !== undefined
          ? usage.candidatesTokenCount + (usage.thoughtsTokenCount ?? 0)
          : totalTokens !== null &&
              inputTokens !== null &&
              totalTokens >= inputTokens
            ? totalTokens - inputTokens
            : null,
      totalTokens,
    };
  };

  const readCachedInputTokens: NonNullable<
    RunOptions['readCachedInputTokens']
  > = (raw) => {
    const usage = usageDetails(raw);
    return (
      (spec.provider === 'openai'
        ? usage.cached_tokens
        : spec.provider === 'anthropic'
          ? usage.cache_read_input_tokens
          : usage.cachedContentTokenCount) ?? null
    );
  };
  return {
    model,
    provider: spec.provider,
    readReportedUsage,
    readCachedInputTokens,
    readProviderUsage: usageDetails,
  };
}
