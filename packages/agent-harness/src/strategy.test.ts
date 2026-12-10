import { createGame, observe } from '@dungeonbench/dungeon-engine';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import {
  harnessStrategySchema,
  replayRun,
  runDungeon,
  type HarnessSelection,
} from './index.js';
import { preparePrompt } from './strategy.js';

const seed = 'HIDDEN_SEED_CANARY';
const system = `Escape the dungeon alive. Use a dungeon tool to take each action.
Use the latest observation and earlier tool feedback to decide. Coordinates increase east and south.
Keys must be picked up on their tile and are spent opening adjacent locked doors.
Inspect can reveal a local trap. Each tool call costs a step, even when it fails.
Avoid repeating failed actions. Keep taking actions until you escape.`;
type Result = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;

function response(direction: string, id: string): Result {
  return {
    content: [
      {
        type: 'tool-call',
        toolCallId: id,
        toolName: 'move',
        input: JSON.stringify({ direction }),
      },
    ],
    usage: {
      inputTokens: {
        total: 20,
        noCache: undefined,
        cacheRead: undefined,
        cacheWrite: undefined,
      },
      outputTokens: { total: 5, text: undefined, reasoning: undefined },
    },
    finishReason: { unified: 'tool-calls', raw: undefined },
    warnings: [],
  };
}

async function play(harness?: HarnessSelection) {
  const model = new MockLanguageModelV4({
    doGenerate: [
      response('east', 'outward'),
      response('west', 'legitimate-return'),
    ],
  });
  const run = await runDungeon({
    model,
    fixture: 'easy',
    provider: 'mock',
    seed,
    configuration: { maxModelTurns: 2, tokenBudget: 100, timeoutMs: 2000 },
    ...(harness ? { harness } : {}),
  });
  const wire = model.doGenerateCalls.map(
    ({ prompt, tools, toolChoice, maxOutputTokens }) => ({
      prompt,
      tools,
      toolChoice,
      maxOutputTokens,
    }),
  );
  const prompts = wire.map(({ prompt }) => {
    expect(prompt.map(({ role }) => role)).toEqual(['system', 'user']);
    const message = prompt.find(({ role }) => role === 'user');
    const part = message?.content[0];
    if (!part || typeof part !== 'object' || part.type !== 'text')
      throw new Error('Missing model prompt');
    return JSON.parse(part.text) as unknown;
  });
  return { run, wire, prompts };
}

describe('versioned strategies', () => {
  it('preserves the Phase 4 baseline prompt, tool schemas, turn options, and observation order', async () => {
    const implicit = await play();
    const explicit = await play({ strategy: 'baseline-v1' });
    const inert = await play({ strategy: 'optimized-v1' });
    expect(implicit.wire).toEqual(explicit.wire);
    expect(implicit.wire).toEqual(inert.wire);
    expect(implicit.wire[0]?.prompt[0]).toMatchObject({
      role: 'system',
      content: system,
    });
    const initial = { observation: observe(createGame('easy', seed)) };
    expect(implicit.prompts[0]).toEqual([initial]);
    expect(implicit.prompts[1]).toEqual([
      initial,
      {
        action: { type: 'move', direction: 'east' },
        feedback: 'ok',
        observation: expect.objectContaining({
          stepsRemaining: 15,
          position: { x: 2, y: 1 },
        }),
      },
    ]);
    expect(implicit.wire.map(({ maxOutputTokens }) => maxOutputTokens)).toEqual(
      [100, 75],
    );
    expect(implicit.wire[0]?.toolChoice).toEqual({ type: 'auto' });
    expect(implicit.wire[0]?.tools).toHaveLength(6);
    expect(explicit.run.gameEvents).toEqual(inert.run.gameEvents);
    expect(implicit.run.harness).toEqual({
      strategy: 'baseline-v1',
      flags: {
        showRemainingModelTurns: false,
        showRemainingMeasuredTokens: false,
      },
    });
  });

  it('can expose either budget independently, with only known resources and the same ordered history', async () => {
    const control = await play();
    const turns = await play({
      strategy: 'optimized-v1',
      flags: { showRemainingModelTurns: true },
    });
    const measured = await play({
      strategy: 'optimized-v1',
      flags: { showRemainingMeasuredTokens: true },
    });
    expect(turns.prompts[0]).toEqual({
      history: control.prompts[0],
      budgets: { modelTurnsAfterCurrentRequest: 1 },
    });
    expect(turns.prompts[1]).toEqual({
      history: control.prompts[1],
      budgets: { modelTurnsAfterCurrentRequest: 0 },
    });
    expect(measured.prompts[1]).toEqual({
      history: control.prompts[1],
      budgets: { measuredTokensRemainingBeforeCurrentRequest: 75 },
    });
    expect(turns.wire[0]?.tools).toEqual(control.wire[0]?.tools);
    expect(JSON.stringify(measured.wire)).not.toMatch(
      /HIDDEN_SEED_CANARY|solver|openedDoors|triggeredTraps|fixture|optimization/,
    );
    expect(measured.run.diagnostics.revisits).toBe(1);
    expect(measured.run.toolCalls.map(({ outcome }) => outcome)).toEqual([
      'ok',
      'ok',
    ]);
    expect(replayRun(measured.run).result).toEqual(control.run.result);
    const before = measured.run.executionEvents.find(
      (event) => event.type === 'model_started',
    );
    if (before?.type !== 'model_started')
      throw new Error('Missing context measurement');
    expect(before.sentPromptBytes).toBeGreaterThan(before.baselinePromptBytes);
  });

  it('preserves unknown usage and rejects unsupported, malformed, or baseline flags', () => {
    const flags = harnessStrategySchema.parse({
      strategy: 'optimized-v1',
      flags: { showRemainingMeasuredTokens: true },
    });
    const prompt = preparePrompt([], flags, {
      modelTurnsAfterCurrent: 1,
      measuredTokens: null,
    });
    expect(
      JSON.parse(prompt.sent).budgets
        .measuredTokensRemainingBeforeCurrentRequest,
    ).toBeNull();
    expect(
      harnessStrategySchema.safeParse({
        flags: { showRemainingModelTurns: true },
      }).success,
    ).toBe(false);
    expect(
      harnessStrategySchema.safeParse({
        strategy: 'optimized-v1',
        flags: { compactMemory: true },
      }).success,
    ).toBe(false);
    expect(harnessStrategySchema.safeParse({ strategy: 'next' }).success).toBe(
      false,
    );
  });
});
