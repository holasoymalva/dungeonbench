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
        compactHistory: false,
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
    expect(
      harnessStrategySchema.safeParse({
        strategy: 'baseline-v1',
        flags: { compactHistory: true },
      }).success,
    ).toBe(false);
    expect(harnessStrategySchema.safeParse({ strategy: 'next' }).success).toBe(
      false,
    );
  });

  it('deterministically compacts redundant historical observations while preserving essential agent memory', async () => {
    const toolResponse = (
      toolName: string,
      input: Record<string, unknown>,
      id: string,
    ): Result => ({
      content: [
        {
          type: 'tool-call',
          toolCallId: id,
          toolName,
          input: JSON.stringify(input),
        },
      ],
      usage: {
        inputTokens: {
          total: 25,
          noCache: undefined,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 5, text: undefined, reasoning: undefined },
      },
      finishReason: { unified: 'tool-calls', raw: undefined },
      warnings: [],
    });

    const script = () => [
      toolResponse('move', { direction: 'north' }, 't1'),
      toolResponse('check_inventory', {}, 't2'),
      toolResponse('inspect', { direction: 'east' }, 't3'),
      toolResponse('move', { direction: 'east' }, 't4'),
      toolResponse('move', { direction: 'east' }, 't5'),
      toolResponse('pick_up', {}, 't6'),
      toolResponse('move', { direction: 'west' }, 't7'),
    ];

    const runWith = async (harness: HarnessSelection) => {
      const model = new MockLanguageModelV4({ doGenerate: script() });
      const run = await runDungeon({
        model,
        fixture: 'easy',
        provider: 'mock',
        seed,
        configuration: {
          maxModelTurns: 7,
          tokenBudget: 1000,
          timeoutMs: 2000,
        },
        harness,
      });
      const prompts = model.doGenerateCalls.map(({ prompt }) => {
        const message = prompt.find(({ role }) => role === 'user');
        const part = message?.content[0];
        if (!part || typeof part !== 'object' || part.type !== 'text')
          throw new Error('Missing model prompt');
        return part.text;
      });
      return { run, prompts };
    };

    const baseline = await runWith({ strategy: 'baseline-v1' });
    const optimizedA = await runWith({
      strategy: 'optimized-v1',
      flags: { compactHistory: true },
    });
    const optimizedB = await runWith({
      strategy: 'optimized-v1',
      flags: { compactHistory: true },
    });

    // Deterministic output across identical runs.
    expect(optimizedA.prompts).toEqual(optimizedB.prompts);
    // Turn 1 has no historical observations to compact.
    expect(optimizedA.prompts[0]).toBe(baseline.prompts[0]);
    // Subsequent turns strictly reduce prompt size relative to baseline.
    for (let turn = 1; turn < optimizedA.prompts.length; turn++) {
      expect(Buffer.byteLength(optimizedA.prompts[turn]!)).toBeLessThan(
        Buffer.byteLength(baseline.prompts[turn]!),
      );
    }
    expect(optimizedA.run.diagnostics.promptGrowthBytes!).toBeLessThan(
      baseline.run.diagnostics.promptGrowthBytes!,
    );

    const lastPrompt = JSON.parse(optimizedA.prompts.at(-1)!) as {
      memory: {
        visited: string[];
        discovered: string[];
        lastKnownInventory?: { keys: number };
      };
      priorSteps: {
        action: unknown;
        feedback: string;
        position: { x: number; y: number };
        health: number;
      }[];
      latest: {
        action: unknown;
        feedback: string;
        observation: {
          position: { x: number; y: number };
          visible: unknown[];
        };
      };
    };

    // Preserves essential agent memory: visited tiles, inspected safety, updated key state, inventory, failed action feedback, and full latest observation.
    expect(lastPrompt.memory.visited).toContain('1,1');
    expect(lastPrompt.memory.visited).toContain('2,1');
    expect(lastPrompt.memory.visited).toContain('3,1');
    expect(lastPrompt.memory.discovered).toContain('2,1:floor:safe');
    // Key at (3,1) was picked up on turn 6, so discovered memory reflects the updated non-key state.
    expect(lastPrompt.memory.discovered).toContain('3,1:floor');
    expect(lastPrompt.memory.discovered).not.toContain('3,1:floor:key');
    expect(lastPrompt.memory.discovered).toContain('4,1:door');
    expect(lastPrompt.memory.lastKnownInventory).toEqual({ keys: 0 });
    expect(lastPrompt.priorSteps[0]).toMatchObject({
      action: { type: 'move', direction: 'north' },
      feedback: 'Wall',
      position: { x: 1, y: 1 },
    });
    expect(lastPrompt.latest.action).toEqual({ type: 'pick_up' });
    expect(lastPrompt.latest.observation.visible.length).toBeGreaterThan(0);

    // No trusted state leaks and identical replay outcome.
    expect(optimizedA.prompts.join('\n')).not.toMatch(
      /HIDDEN_SEED_CANARY|solver|openedDoors|triggeredTraps|collectedKeys/,
    );
    expect(replayRun(optimizedA.run).result).toEqual(baseline.run.result);
  });
});
