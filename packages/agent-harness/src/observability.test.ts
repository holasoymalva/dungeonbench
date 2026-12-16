import { configureTelemetry } from '@dungeonbench/telemetry';
import { APICallError } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { replayRun, runDungeon } from './index.js';

type Response = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;
type WireSpan = {
  name: string;
  trace_id: string;
  span_id: string;
  parent_span_id?: string;
  start_timestamp: number;
  end_timestamp: number;
  status: 'ok' | 'error';
  attributes: Record<string, { value: unknown }>;
};

const secret = 'API_SECRET_CANARY';
const seed = 'SEED_CANARY';
const base = {
  provider: 'openai',
  fixture: 'easy',
  seed,
  configuration: { maxModelTurns: 4, timeoutMs: 2000, tokenBudget: 10000 },
} as const;

function memoryTelemetry(overrides: NodeJS.ProcessEnv = {}) {
  const spans: WireSpan[] = [];
  const runtime = configureTelemetry(
    {
      SENTRY_DSN: 'https://public@example.invalid/1',
      SENTRY_ENVIRONMENT: 'test',
      SENTRY_RELEASE: 'test-release',
      OPENAI_API_KEY: secret,
      ...overrides,
    },
    () => ({
      send: async (envelope) => {
        for (const [header, payload] of envelope[1]) {
          if (header.type === 'span') {
            const value =
              typeof payload === 'string' ? JSON.parse(payload) : payload;
            spans.push(...(value as { items: WireSpan[] }).items);
          }
        }
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  );
  if (!runtime.telemetry) throw new Error('Expected local SDK client');
  return { ...runtime, spans, telemetry: runtime.telemetry };
}

const attr = (span: WireSpan | undefined, key: string) =>
  span?.attributes[key]?.value;
const tool = (
  name: string,
  input = '{}',
  id = name,
): Response['content'][number] => ({
  type: 'tool-call',
  toolName: name,
  toolCallId: id,
  input,
});
const move = (direction: string) =>
  tool('move', JSON.stringify({ direction }), secret);
function reply(
  content: Response['content'],
  input: number | undefined,
  output: number | undefined,
): Response {
  return {
    content: content.map((part, index) =>
      part.type === 'tool-call'
        ? { ...part, toolCallId: part.toolCallId + '-' + index }
        : part,
    ),
    finishReason: { unified: 'tool-calls', raw: undefined },
    usage: {
      inputTokens: {
        total: input,
        noCache: undefined,
        cacheRead: input === undefined ? undefined : 20,
        cacheWrite: undefined,
      },
      outputTokens: { total: output, text: undefined, reasoning: undefined },
    },
    response: { modelId: 'gpt-4.1-mini-2025-04-14' },
    warnings: [],
  };
}

describe('Sentry Agent Tracing', () => {
  it('emits one run with model and tool siblings, safe inputs, usage and failure categories', async () => {
    const { telemetry, spans, flush } = memoryTelemetry({
      SENTRY_CAPTURE_PROMPTS: 'true',
      SENTRY_CAPTURE_RESPONSES: 'true',
    });
    const model = new MockLanguageModelV4({
      modelId: 'gpt-4.1-mini',
      doGenerate: [
        reply(
          [
            { type: 'reasoning', text: 'PRIVATE_REASONING_CANARY' },
            { type: 'text', text: 'FREE_TEXT_CANARY' },
            move('north'),
            tool('inspect', '{"secret":"RAW_ARGUMENT_CANARY"}', secret),
            tool('UNKNOWN_TOOL_CANARY'),
            move('east'),
          ],
          100,
          8,
        ),
        reply([move('west')], 150, 12),
      ],
    });
    const run = await runDungeon({
      ...base,
      model,
      telemetry,
      configuration: { ...base.configuration, maxModelTurns: 2 },
    });
    expect(await flush()).toBe('flushed');
    const root = spans.find(
      (span) => attr(span, 'sentry.op') === 'gen_ai.invoke_agent',
    );
    const models = spans.filter(
      (span) => attr(span, 'sentry.op') === 'gen_ai.chat',
    );
    const tools = spans.filter(
      (span) => attr(span, 'sentry.op') === 'gen_ai.execute_tool',
    );
    expect(spans).toHaveLength(8);
    expect(models).toHaveLength(2);
    expect(tools).toHaveLength(5);
    expect(root).toBeDefined();
    expect(root?.status).toBe('ok');
    expect(attr(root, 'gen_ai.agent.name')).toBe('DungeonBench');
    expect(attr(root, 'dungeonbench.action_budget')).toBe(16);
    expect(attr(root, 'dungeonbench.token_budget')).toBe(10000);
    expect(attr(root, 'dungeonbench.termination_reason')).toBe(
      'model_turn_limit',
    );
    expect(run.telemetry).toMatchObject({
      status: 'sampled',
      traceId: root?.trace_id,
    });
    expect(run.conversationId).toBe(run.runId);
    expect(run.cachedInputTokens).toBe(40);
    expect(run.costSource).toBeNull();
    expect(run.result.steps).toBe(5);
    for (const item of spans) {
      expect(item.end_timestamp).toBeGreaterThanOrEqual(item.start_timestamp);
      expect(item.trace_id).toBe(run.telemetry.traceId);
      expect(attr(item, 'gen_ai.conversation.id')).toBe(run.conversationId);
      expect(attr(item, 'dungeonbench.run_id')).toBe(run.runId);
      if (item !== root) {
        expect(item.parent_span_id).toBe(root?.span_id);
        expect(item.start_timestamp).toBeGreaterThanOrEqual(
          root!.start_timestamp,
        );
        expect(item.end_timestamp).toBeLessThanOrEqual(root!.end_timestamp);
      }
    }
    const first = models[0];
    const firstTool = tools[0];
    expect(first!.end_timestamp).toBeLessThanOrEqual(
      firstTool!.start_timestamp,
    );
    expect(attr(first, 'gen_ai.response.model')).toBe(
      'gpt-4.1-mini-2025-04-14',
    );
    expect(attr(first, 'gen_ai.usage.input_tokens')).toBe(100);
    expect(attr(first, 'gen_ai.usage.output_tokens')).toBe(8);
    expect(attr(first, 'gen_ai.usage.total_tokens')).toBe(108);
    expect(attr(first, 'gen_ai.usage.cache_read.input_tokens')).toBe(20);
    expect(attr(first, 'gen_ai.response.finish_reasons')).toBe(
      '["tool-calls"]',
    );
    expect(attr(first, 'gen_ai.input.messages')).toContain('observation');
    expect(attr(first, 'gen_ai.output.messages')).toContain('"id":"1-1"');
    expect(firstTool?.status).toBe('error');
    expect(attr(firstTool, 'dungeonbench.reason')).toBe('Wall');
    expect(attr(firstTool, 'gen_ai.tool.call.arguments')).toBe(
      '{"direction":"north"}',
    );
    expect(attr(firstTool, 'gen_ai.tool.call.id')).toBe(
      run.toolCalls[0]?.traceCallId,
    );
    expect(attr(firstTool, 'dungeonbench.remaining_actions')).toBe(15);
    expect(attr(tools[1], 'gen_ai.tool.call.arguments')).toBeUndefined();
    expect(tools.map((span) => attr(span, 'dungeonbench.outcome'))).toEqual([
      'invalid_action',
      'invalid_tool',
      'invalid_tool',
      'ok',
      'ok',
    ]);
    expect(JSON.stringify(spans)).not.toMatch(
      /CANARY|openedDoors|triggeredTraps|collectedKeys|solver/,
    );
    expect(replayRun(run).events).toEqual(run.gameEvents);
  });

  it('keeps unavailable counts and default transcript content off the wire', async () => {
    const { telemetry, spans, flush } = memoryTelemetry();
    const model = new MockLanguageModelV4({
      doGenerate: [reply([move('east')], 100, undefined)],
    });
    const run = await runDungeon({ ...base, model, telemetry });
    await flush();
    const chat = spans.find(
      (span) => attr(span, 'sentry.op') === 'gen_ai.chat',
    );
    expect(run.terminationReason).toBe('usage_unavailable');
    expect(attr(chat, 'gen_ai.usage.input_tokens')).toBe(100);
    expect(attr(chat, 'gen_ai.usage.output_tokens')).toBeUndefined();
    expect(attr(chat, 'gen_ai.usage.total_tokens')).toBeUndefined();
    expect(attr(chat, 'gen_ai.input.messages')).toBeUndefined();
    expect(attr(chat, 'gen_ai.output.messages')).toBeUndefined();
  });

  it('preserves provider-reported USD cost on the model span and run', async () => {
    const { telemetry, spans, flush } = memoryTelemetry();
    const reportedCost = { amount: 0.004, currency: 'USD' };
    const model = new MockLanguageModelV4({
      doGenerate: [
        {
          ...reply([move('east')], 100, 10),
          providerMetadata: { mock: reportedCost },
        },
      ],
    });
    const run = await runDungeon({
      ...base,
      model,
      telemetry,
      configuration: { ...base.configuration, maxModelTurns: 1 },
      readReportedCost: (metadata) =>
        (metadata as { mock: typeof reportedCost }).mock,
    });
    await flush();
    const chat = spans.find(
      (span) => attr(span, 'sentry.op') === 'gen_ai.chat',
    );
    expect(attr(chat, 'gen_ai.cost.total_tokens')).toBe(reportedCost.amount);
    expect(attr(chat, 'dungeonbench.cost_currency')).toBe('USD');
    expect(run.reportedCost).toEqual(reportedCost);
    expect(run.costSource).toBe('provider');
  });

  it('ends model and run spans on provider exceptions without sending error text', async () => {
    const { telemetry, spans, flush } = memoryTelemetry();
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new APICallError({
          message: secret,
          url: 'https://example.invalid',
          requestBodyValues: { seed },
          statusCode: 401,
          data: { error: { type: 'authentication_error', message: secret } },
        });
      },
    });
    const run = await runDungeon({ ...base, model, telemetry });
    await flush();
    expect(run.terminationReason).toBe('provider_error');
    expect(spans).toHaveLength(2);
    expect(spans.every((span) => span.status === 'error')).toBe(true);
    const chat = spans.find(
      (span) => attr(span, 'sentry.op') === 'gen_ai.chat',
    );
    expect(attr(chat, 'error.type')).toBe('provider_error');
    expect(attr(chat, 'dungeonbench.provider_status')).toBe(401);
    expect(attr(chat, 'dungeonbench.provider_error')).toBe(
      'authentication_error',
    );
    expect(JSON.stringify(spans)).not.toMatch(/CANARY/);
  });

  it('ends timed out model spans even if the provider ignores cancellation', async () => {
    const { telemetry, spans, flush } = memoryTelemetry();
    const model = new MockLanguageModelV4({
      doGenerate: () => new Promise(() => {}),
    });
    const run = await runDungeon({
      ...base,
      model,
      telemetry,
      configuration: { ...base.configuration, timeoutMs: 70 },
    });
    await flush();
    expect(run.terminationReason).toBe('timeout');
    const chat = spans.find(
      (span) => attr(span, 'sentry.op') === 'gen_ai.chat',
    );
    expect(chat?.status).toBe('error');
    expect(attr(chat, 'error.type')).toBe('timeout');
  });

  it('preserves actions when tracing is disabled or a telemetry callback throws', async () => {
    const disabled = configureTelemetry({});
    expect(disabled.telemetry).toBeUndefined();
    expect(await disabled.flush()).toBe('not_attempted');
    expect(
      configureTelemetry({
        SENTRY_DSN: 'https://public@example.invalid/1',
        SENTRY_TRACES_SAMPLE_RATE: 'bad',
      }).initialStatus,
    ).toBe('error');
    const sequence = [
      reply([move('east')], 100, 10),
      reply([move('west')], 200, 20),
    ];
    const options = {
      ...base,
      configuration: { ...base.configuration, maxModelTurns: 2 },
    };
    const baseline = await runDungeon({
      ...options,
      model: new MockLanguageModelV4({ doGenerate: sequence }),
    });
    const traced = await runDungeon({
      ...options,
      model: new MockLanguageModelV4({ doGenerate: sequence }),
      telemetry: {
        startRun: () => ({
          startModel: () => {
            throw new Error('failed start');
          },
          startTool: () => () => {
            throw new Error('failed end');
          },
          finish: () => {
            throw new Error('failed finish');
          },
        }),
      },
    });
    expect(baseline.telemetry.status).toBe('disabled');
    expect(traced.telemetry.status).toBe('error');
    expect(traced.gameEvents).toEqual(baseline.gameEvents);
    expect(traced.result).toEqual(baseline.result);
    expect(traced.usage).toEqual(baseline.usage);
  });

  it('computes diagnostics from known moves, repeated observations and usage', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [
        reply(
          [move('north'), move('north'), move('east'), move('west')],
          100,
          10,
        ),
        reply([move('east'), move('east'), tool('pick_up')], 200, 20),
        reply(
          [
            tool('open_door', '{"direction":"east"}'),
            move('east'),
            move('east'),
            move('east'),
          ],
          300,
          30,
        ),
      ],
    });
    const run = await runDungeon({ ...base, model });
    expect(run.result.status).toBe('won');
    expect(run.diagnostics).toMatchObject({
      repeatedToolCalls: 6,
      longestInvalidStreak: 2,
      repeatedObservations: 4,
      revisits: 2,
      movementCycles: 2,
      inputTokenGrowth: 200,
      inputOutputTokenRatio: 10,
      executedToolCallsPerEscape: 11,
    });
    const sizes = run.diagnostics.contextByTurn.map(
      ({ promptBytes }) => promptBytes,
    );
    expect(sizes[1]).toBeGreaterThan(sizes[0]!);
    expect(sizes[2]).toBeGreaterThan(sizes[1]!);
    expect(run.diagnostics.promptGrowthBytes).toBe(sizes[2]! - sizes[0]!);
    const phase2Record = {
      schemaVersion: 1,
      fixture: run.fixture,
      seed,
      engineVersion: run.engineVersion,
      result: run.result,
      gameEvents: run.gameEvents,
    };
    expect(replayRun(phase2Record).result).toEqual(run.result);
  });

  it('instruments context growth and deterministic compaction metrics on Sentry spans', async () => {
    const runTraced = async (
      harness:
        | { strategy: 'baseline-v1' }
        | { strategy: 'optimized-v1'; flags: { compactHistory: true } },
    ) => {
      const { telemetry, spans, flush } = memoryTelemetry();
      const model = new MockLanguageModelV4({
        modelId: 'gpt-4.1-mini',
        doGenerate: [
          reply([move('east')], 100, 10),
          reply([move('east')], 140, 10),
          reply([tool('pick_up')], 170, 10),
        ],
      });
      const run = await runDungeon({
        ...base,
        model,
        telemetry,
        harness,
        configuration: { ...base.configuration, maxModelTurns: 3 },
      });
      expect(await flush()).toBe('flushed');
      const root = spans.find(
        (span) => attr(span, 'sentry.op') === 'gen_ai.invoke_agent',
      );
      const chats = spans
        .filter((span) => attr(span, 'sentry.op') === 'gen_ai.chat')
        .sort(
          (a, b) =>
            Number(attr(a, 'dungeonbench.turn')) -
            Number(attr(b, 'dungeonbench.turn')),
        );
      return { run, root, chats };
    };

    const control = await runTraced({ strategy: 'baseline-v1' });
    const compacted = await runTraced({
      strategy: 'optimized-v1',
      flags: { compactHistory: true },
    });

    expect(attr(control.root, 'dungeonbench.compacted_turns')).toBe(0);
    expect(
      attr(control.root, 'dungeonbench.total_compaction_saved_bytes'),
    ).toBe(0);
    expect(attr(control.root, 'dungeonbench.prompt_growth_bytes')).toBe(
      control.run.diagnostics.promptGrowthBytes,
    );
    expect(attr(control.root, 'dungeonbench.input_token_growth')).toBe(70);
    expect(attr(control.chats[1], 'dungeonbench.compaction_applied')).toBe(
      false,
    );
    expect(attr(control.chats[1], 'dungeonbench.compaction_saved_bytes')).toBe(
      0,
    );

    expect(attr(compacted.root, 'dungeonbench.harness_strategy')).toBe(
      'optimized-v1',
    );
    expect(attr(compacted.root, 'dungeonbench.harness_flags')).toEqual([
      'compactHistory',
    ]);
    expect(attr(compacted.root, 'dungeonbench.compacted_turns')).toBe(2);
    expect(
      Number(attr(compacted.root, 'dungeonbench.total_compaction_saved_bytes')),
    ).toBeGreaterThan(0);
    expect(
      Number(attr(compacted.root, 'dungeonbench.prompt_growth_bytes')),
    ).toBeLessThan(
      Number(attr(control.root, 'dungeonbench.prompt_growth_bytes')),
    );

    expect(attr(compacted.chats[0], 'dungeonbench.compaction_applied')).toBe(
      false,
    );
    expect(attr(compacted.chats[0], 'dungeonbench.prompt_growth_bytes')).toBe(
      0,
    );
    expect(attr(compacted.chats[2], 'dungeonbench.compaction_applied')).toBe(
      true,
    );
    expect(attr(compacted.chats[2], 'dungeonbench.history_entries')).toBe(3);
    expect(attr(compacted.chats[2], 'dungeonbench.compacted_entries')).toBe(2);
    expect(
      Number(attr(compacted.chats[2], 'dungeonbench.compaction_saved_bytes')),
    ).toBeGreaterThan(0);
    expect(
      Number(attr(compacted.chats[2], 'dungeonbench.sent_prompt_bytes')),
    ).toBeLessThan(
      Number(attr(compacted.chats[2], 'dungeonbench.baseline_prompt_bytes')),
    );
  });
});
