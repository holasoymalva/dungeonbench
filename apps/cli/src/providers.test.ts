import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readExperiment, runExperiment } from '@dungeonbench/benchmark';
import { configureTelemetry } from '@dungeonbench/telemetry';
import { runDungeon } from '@dungeonbench/agent-harness';
import { describe, expect, it } from 'vitest';
import type { Provider } from '@dungeonbench/benchmark';
import { createRunnerModel, parseModel } from './providers.js';

const env = {
  OPENAI_API_KEY: 'test-openai-key',
  ANTHROPIC_API_KEY: 'test-anthropic-key',
  GOOGLE_GENERATIVE_AI_API_KEY: 'test-google-key',
};
const seed = 'PRIVATE_LAYOUT_SEED';

const responses = {
  openai: {
    id: 'completion',
    model: 'openai-model',
    created: 123,
    choices: [
      {
        index: 0,
        finish_reason: 'tool_calls',
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: 'request',
              type: 'function',
              function: { name: 'move', arguments: '{"direction":"east"}' },
            },
          ],
        },
      },
    ],
    usage: {
      prompt_tokens: 20,
      completion_tokens: 4,
      total_tokens: 24,
      prompt_tokens_details: { cached_tokens: 0 },
    },
  },
  anthropic: {
    id: 'message',
    type: 'message',
    role: 'assistant',
    model: 'anthropic-model',
    stop_reason: 'tool_use',
    stop_sequence: null,
    content: [
      {
        type: 'tool_use',
        id: 'request',
        name: 'move',
        input: { direction: 'east' },
      },
    ],
    usage: {
      input_tokens: 15,
      output_tokens: 4,
      cache_creation_input_tokens: 2,
      cache_read_input_tokens: 3,
    },
  },
  google: {
    modelVersion: 'google-model',
    candidates: [
      {
        content: {
          role: 'model',
          parts: [
            { functionCall: { name: 'move', args: { direction: 'east' } } },
          ],
        },
        finishReason: 'STOP',
      },
    ],
    usageMetadata: {
      promptTokenCount: 20,
      candidatesTokenCount: 3,
      thoughtsTokenCount: 1,
      totalTokenCount: 24,
      cachedContentTokenCount: 0,
    },
  },
};

function trial(provider: Provider, fetch: typeof globalThis.fetch) {
  return runDungeon({
    ...createRunnerModel(
      parseModel(`${provider}/${provider}-model`),
      env,
      fetch,
    ),
    seed,
    fixture: 'easy',
    experimentId: 'PRIVATE_EXPERIMENT',
    configuration: { tokenBudget: 100, maxModelTurns: 1, timeoutMs: 2000 },
  });
}

describe('direct provider adapters', () => {
  it.each([
    ['openai', 'api.openai.com', 'prompt_tokens', 20, 0],
    ['anthropic', 'api.anthropic.com', 'cache_creation_input_tokens', 2, 3],
    ['google', 'generativelanguage.googleapis.com', 'thoughtsTokenCount', 1, 0],
  ] as const)(
    'sends validated gameplay and preserves %s usage',
    async (provider, host, field, value, cached) => {
      const run = await trial(provider, async (input, init) => {
        const url = new URL(
          input instanceof Request ? input.url : String(input),
        );
        expect(url.hostname).toBe(host);
        const body = String(init?.body);
        expect(body).toContain('look_around');
        expect(body).toContain('check_inventory');
        expect(body).not.toMatch(
          /PRIVATE|test-openai-key|test-anthropic-key|test-google-key|solver|openedDoors|triggeredTraps/,
        );
        if (provider === 'google')
          expect(url.pathname).toContain(
            '/models/google-model:generateContent',
          );
        else expect(JSON.parse(body).model).toBe(`${provider}-model`);
        return Response.json(responses[provider]);
      });
      expect(run.modelCalls).toBe(1);
      expect(run.toolCalls[0]).toMatchObject({
        outcome: 'ok',
        action: { type: 'move', direction: 'east' },
      });
      expect(run.usage).toEqual({
        inputTokens: 20,
        outputTokens: 4,
        totalTokens: 24,
      });
      expect(run.cachedInputTokens).toBe(cached);
      expect(run.executionEvents).toContainEqual(
        expect.objectContaining({
          type: 'model_finished',
          providerUsage: expect.objectContaining({ [field]: value }),
        }),
      );
      expect(JSON.stringify(run)).not.toMatch(
        /test-openai-key|test-anthropic-key|test-google-key/,
      );
    },
  );

  it('keeps an unreported Google total and output count unknown', async () => {
    const run = await trial('google', async () =>
      Response.json({
        ...responses.google,
        usageMetadata: { promptTokenCount: 20 },
      }),
    );
    expect(run.usage).toEqual({
      inputTokens: 20,
      outputTokens: null,
      totalTokens: null,
    });
    expect(run.terminationReason).toBe('usage_unavailable');
    expect(run.result.steps).toBe(0);
  });

  it('fails before a request when the requested provider key is missing or provider is unknown', () => {
    expect(() =>
      createRunnerModel(parseModel('anthropic/exact-model'), {}),
    ).toThrow('ANTHROPIC_API_KEY');
    expect(() => parseModel('other/exact-model')).toThrow('Use --model');
  });
});

it('correlates a concurrent mock experiment without duplicate spans or conversation crossover', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dungeonbench-traces-'));
  type Span = {
    trace_id: string;
    span_id: string;
    parent_span_id?: string;
    attributes: Record<string, { value: string }>;
  };
  const spans: Span[] = [];
  const telemetry = configureTelemetry(
    {
      SENTRY_DSN: 'https://public@example.invalid/1',
      SENTRY_TRACES_SAMPLE_RATE: '1.0',
    },
    () => ({
      send: async (envelope) => {
        for (const [header, body] of envelope[1]) {
          if (header.type === 'span') {
            const payload = typeof body === 'string' ? JSON.parse(body) : body;
            spans.push(...(payload as { items: Span[] }).items);
          }
        }
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  );
  try {
    const budgets = {
      tokenBudget: 100,
      actionBudget: 16,
      maxModelTurns: 1,
      timeoutMs: 2000,
    };
    await runExperiment({
      directory,
      manifest: {
        experimentId: 'mock-trace-isolation',
        engineVersion: '0.2.0',
        harnessVersion: '0.4.0',
        models: [
          { provider: 'openai', modelId: 'openai-model' },
          { provider: 'anthropic', modelId: 'anthropic-model' },
        ],
        fixtures: ['easy'],
        seeds: [seed],
        budgets,
        repetitions: 1,
        concurrency: 2,
        variants: [
          { id: 'control', harness: { strategy: 'baseline-v1' } },
          {
            id: 'candidate',
            harness: {
              strategy: 'optimized-v1',
              flags: { showRemainingMeasuredTokens: true },
            },
          },
        ],
      },
      source: 'mock',
      execute: (test, manifest) =>
        runDungeon({
          ...createRunnerModel(test, env, async () =>
            Response.json(responses[test.provider]),
          ),
          ...(telemetry.telemetry ? { telemetry: telemetry.telemetry } : {}),
          fixture: test.fixture,
          seed: test.seed,
          configuration: budgets,
          experimentId: manifest.experimentId,
          ...(test.variant
            ? {
                harness: test.variant.harness,
                experimentVariant: test.variant.id,
              }
            : {}),
        }),
    });
    expect(await telemetry.flush()).toBe('flushed');
    const { runs } = await readExperiment(directory);
    expect(spans).toHaveLength(12);
    expect(new Set(runs.map((run) => run.telemetry.traceId)).size).toBe(4);
    const attr = (span: Span, key: string) => span.attributes[key]?.value;
    for (const run of runs) {
      const trace = spans.filter(
        (span) => span.trace_id === run.telemetry.traceId,
      );
      expect(trace).toHaveLength(3);
      const root = trace.find(
        (span) => attr(span, 'sentry.op') === 'gen_ai.invoke_agent',
      )!;
      expect(attr(root, 'dungeonbench.result')).toBe('stopped');
      const chat = trace.find(
        (span) => attr(span, 'sentry.op') === 'gen_ai.chat',
      )!;
      const before = Number(attr(chat, 'dungeonbench.baseline_prompt_bytes'));
      const sent = Number(attr(chat, 'dungeonbench.sent_prompt_bytes'));
      expect(before).toBeGreaterThan(0);
      if (run.harness.strategy === 'baseline-v1') expect(sent).toBe(before);
      else expect(sent).toBeGreaterThan(before);
      expect(
        trace.filter((span) => span.parent_span_id === root.span_id),
      ).toHaveLength(2);
      for (const span of trace) {
        expect(attr(span, 'gen_ai.conversation.id')).toBe(run.conversationId);
        expect(attr(span, 'dungeonbench.experiment_id')).toBe(
          'mock-trace-isolation',
        );
        expect(attr(span, 'dungeonbench.harness_version')).toBe('0.4.0');
        expect(attr(span, 'dungeonbench.fixture')).toBe('easy');
        expect(attr(span, 'dungeonbench.harness_strategy')).toBe(
          run.harness.strategy,
        );
        expect(attr(span, 'dungeonbench.variant')).toBe(
          run.benchmark.variantId,
        );
      }
    }
    expect(JSON.stringify(spans)).not.toContain(seed);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
