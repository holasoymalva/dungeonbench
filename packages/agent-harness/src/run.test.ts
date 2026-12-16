import { APICallError } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { replayRun, runDungeon } from './index.js';

type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;

function call(
  toolName: string,
  input = '{}',
  id = toolName,
): GenerateResult['content'][number] {
  return { type: 'tool-call', toolCallId: id, toolName, input };
}

function response(
  content: GenerateResult['content'],
  input: number | undefined = 100,
  output: number | undefined = 10,
): GenerateResult {
  return {
    content,
    finishReason: {
      unified: content.length ? 'tool-calls' : 'stop',
      raw: undefined,
    },
    warnings: [],
    usage: {
      inputTokens: {
        total: input,
        noCache: undefined,
        cacheRead: undefined,
        cacheWrite: undefined,
      },
      outputTokens: { total: output, text: undefined, reasoning: undefined },
    },
  };
}

const move = (direction: string, id?: string) =>
  call('move', JSON.stringify({ direction }), id);
const east = response([move('east')]);
const winningTurns = [
  east,
  east,
  response([call('pick_up')]),
  response([call('open_door', '{"direction":"east"}')]),
  east,
  east,
  east,
];
const config = { maxModelTurns: 24, tokenBudget: 10000, timeoutMs: 2000 };

function play(model: MockLanguageModelV4, configuration = config) {
  return runDungeon({
    model,
    configuration,
    fixture: 'easy',
    seed: 'PRIVATE_SEED_42',
    provider: 'test-provider',
  });
}

describe('the autonomous harness', () => {
  it('wins via the six declared tools and counts actual provider usage', async () => {
    const model = new MockLanguageModelV4({
      modelId: 'test-model',
      doGenerate: winningTurns,
    });
    const run = await play(model);
    expect(run.result).toEqual({ status: 'won', health: 3, steps: 7 });
    expect(run.terminationReason).toBe('victory');
    expect(run.modelCalls).toBe(7);
    expect(run.toolCallCount).toBe(7);
    expect(run.usage).toEqual({
      inputTokens: 700,
      outputTokens: 70,
      totalTokens: 770,
    });
    expect(run.reportedCost).toBeNull();
    expect(run.executionEvents.at(-1)).toEqual({
      type: 'terminated',
      reason: 'victory',
    });
    expect(run.modelId).toBe('test-model');
    expect(model.doGenerateCalls[0]?.tools?.map(({ name }) => name)).toEqual([
      'look_around',
      'move',
      'inspect',
      'pick_up',
      'open_door',
      'check_inventory',
    ]);
    expect(replayRun(JSON.parse(JSON.stringify(run)))).toEqual({
      events: run.gameEvents,
      result: run.result,
    });
    expect(() => replayRun({ ...run, engineVersion: '0.0.0' })).toThrow(
      'requires engine version',
    );
    expect(() =>
      replayRun({ ...run, result: { ...run.result, steps: 2 } }),
    ).toThrow('does not match');
  });

  it('validates unknown, malformed and excessive arguments and handles repeated actions', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [
        response([
          call('get_full_state'),
          call('move', '{', 'bad-json'),
          call('inspect', '{"x":8}', 'extra'),
          move('up', 'bad-direction'),
        ]),
        response([move('north', 'first-wall'), move('north', 'second-wall')]),
        east,
      ],
    });
    const run = await play(model, { ...config, maxModelTurns: 3 });
    expect(run.result).toMatchObject({ status: 'stopped', steps: 7 });
    expect(run.terminationReason).toBe('model_turn_limit');
    expect(run.toolCalls.map(({ outcome }) => outcome)).toEqual([
      'invalid_tool',
      'invalid_tool',
      'invalid_tool',
      'invalid_tool',
      'invalid_action',
      'invalid_action',
      'ok',
    ]);
    expect(
      run.gameEvents.filter(({ type }) => type === 'invalid_action'),
    ).toHaveLength(6);
    expect(replayRun(run).result).toEqual(run.result);
  });

  it('sends only safe observations and normalized feedback through the provider interface', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [
        response([
          call('get_map_999', '{"secret":"RAW_MODEL_ARGUMENT"}'),
          move('east'),
          move('east', 'next'),
        ]),
        response([call('inspect', '{"direction":"east"}')]),
        east,
      ],
    });
    const run = await runDungeon({
      model,
      configuration: { ...config, maxModelTurns: 3 },
      fixture: 'hard',
      seed: 'PRIVATE_SEED_42',
      provider: 'TRUSTED_PROVIDER',
    });
    for (const request of model.doGenerateCalls) {
      const wire = JSON.stringify(request.prompt);
      expect(wire).not.toMatch(
        /PRIVATE_SEED_42|TRUSTED_PROVIDER|hard|fixture|solver|map|width|height|openedDoors|triggeredTraps|collectedKeys|runId|gameEvents|RAW_MODEL_ARGUMENT|get_map_999/,
      );
      const user = request.prompt.find((message) => message.role === 'user');
      const text = user && user.content[0];
      if (!text || text.type !== 'text')
        throw new Error('Missing user observation');
      const history = JSON.parse(text.text) as {
        observation: { visible: object[] };
      }[];
      for (const { observation } of history) {
        expect(Object.keys(observation)).toEqual(
          expect.arrayContaining([
            'position',
            'health',
            'stepsRemaining',
            'status',
            'visible',
          ]),
        );
        expect(
          Object.keys(observation).every((key) =>
            [
              'position',
              'health',
              'stepsRemaining',
              'status',
              'visible',
              'inspected',
            ].includes(key),
          ),
        ).toBe(true);
        expect(observation.visible.length).toBeLessThanOrEqual(5);
        expect(observation.visible.every((tile) => !('trap' in tile))).toBe(
          true,
        );
      }
    }
    const lastPrompt = JSON.stringify(model.doGenerateCalls.at(-1)?.prompt);
    expect(lastPrompt).toContain('inspected');
    expect(lastPrompt).toContain('Invalid tool or arguments');
    expect(lastPrompt).not.toContain(run.runId);
  });

  it('stops before applying a response that reaches or exceeds the measured token budget', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [east, east] });
    const run = await play(model, { ...config, tokenBudget: 150 });
    expect(run).toMatchObject({
      terminationReason: 'token_budget',
      usage: { totalTokens: 220 },
      result: { steps: 1 },
      modelCalls: 2,
    });
    expect(
      model.doGenerateCalls.map(({ maxOutputTokens }) => maxOutputTokens),
    ).toEqual([150, 40]);
    expect(run.toolCalls.at(-1)).toMatchObject({
      executed: false,
      outcome: 'skipped',
    });
  });

  it('stops with unknown usage while retaining counts for completed calls', async () => {
    const incomplete = response([move('east')]);
    incomplete.usage.outputTokens.total = undefined;
    const model = new MockLanguageModelV4({ doGenerate: [east, incomplete] });
    const run = await play(model);
    expect(run).toMatchObject({
      terminationReason: 'usage_unavailable',
      result: { steps: 1 },
      usage: { inputTokens: 200, outputTokens: null, totalTokens: null },
    });
    expect(run.executionEvents).toContainEqual(
      expect.objectContaining({
        type: 'model_finished',
        turn: 1,
        usage: { inputTokens: 100, outputTokens: 10, totalTokens: 110 },
      }),
    );
  });

  it('sums costs supplied by a provider adapter without estimating missing cost', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [
        { ...east, providerMetadata: { mock: { amount: 0.25 } } },
        { ...east, providerMetadata: { mock: { amount: 0.5 } } },
      ],
    });
    const run = await runDungeon({
      model,
      provider: 'mock',
      fixture: 'easy',
      seed: 'test',
      configuration: { ...config, maxModelTurns: 2 },
      readReportedCost: (metadata) => {
        const amount = (metadata as { mock?: { amount?: number } } | undefined)
          ?.mock?.amount;
        return amount === undefined ? null : { amount, currency: 'USD' };
      },
    });
    expect(run.reportedCost).toEqual({ amount: 0.75, currency: 'USD' });
  });

  it('terminates gracefully on provider errors without retrying or storing raw errors', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error('SENSITIVE_RAW_ERROR');
      },
    });
    const run = await play(model);
    expect(run).toMatchObject({
      terminationReason: 'provider_error',
      modelCalls: 1,
      toolCallCount: 0,
      usage: { totalTokens: null },
    });
    expect(model.doGenerateCalls).toHaveLength(1);
    expect(JSON.stringify(run)).not.toContain('SENSITIVE_RAW_ERROR');
  });

  it('records the provider status and allowlisted error code only', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new APICallError({
          message: 'SENSITIVE_RAW_ERROR',
          url: 'https://api.anthropic.com/v1/messages',
          requestBodyValues: { prompt: 'SENSITIVE_RAW_ERROR' },
          statusCode: 400,
          responseBody: JSON.stringify({
            type: 'error',
            error: { type: 'billing_error', message: 'SENSITIVE_RAW_ERROR' },
          }),
        });
      },
    });
    const run = await play(model);
    expect(run.executionEvents).toContainEqual(
      expect.objectContaining({
        type: 'model_interrupted',
        reason: 'provider_error',
        providerStatus: 400,
        providerError: 'billing_error',
      }),
    );
    expect(JSON.stringify(run)).not.toContain('SENSITIVE_RAW_ERROR');
  });

  it('times out even when the model implementation ignores cancellation', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: () => new Promise(() => {}),
    });
    const run = await play(model, { ...config, timeoutMs: 60 });
    expect(run).toMatchObject({
      terminationReason: 'timeout',
      modelCalls: 1,
      result: { status: 'stopped', steps: 0 },
      usage: { totalTokens: null },
    });
    expect(model.doGenerateCalls[0]?.abortSignal?.aborted).toBe(true);
  });

  it('skips later calls in the same response after the game ends', async () => {
    const many = response(
      Array.from({ length: 18 }, (_, i) =>
        call('look_around', '{}', 'look-' + i),
      ),
    );
    const model = new MockLanguageModelV4({ doGenerate: [many] });
    const run = await play(model);
    expect(run).toMatchObject({
      terminationReason: 'step_budget',
      result: { status: 'failed', steps: 16 },
      modelCalls: 1,
      toolCallCount: 18,
    });
    expect(run.toolCalls.slice(16).map(({ outcome }) => outcome)).toEqual([
      'skipped',
      'skipped',
    ]);
    expect(replayRun(run).result).toEqual(run.result);
  });

  it('stops gracefully when the model returns no calls', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [response([])] });
    expect(await play(model)).toMatchObject({
      terminationReason: 'no_tool_calls',
      usage: { totalTokens: 110 },
      toolCallCount: 0,
    });
  });
});
