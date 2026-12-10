import { randomUUID } from 'node:crypto';
import { generateText, type LanguageModel, type LanguageModelUsage } from 'ai';
import {
  createGame,
  observe,
  step,
  type AgentAction,
  type FixtureId,
  type GameEvent,
} from '@dungeonbench/dungeon-engine';
import enginePackage from '@dungeonbench/dungeon-engine/package.json' with { type: 'json' };
import { dungeonTools, isToolName, parseTool, type ToolName } from './tools.js';

export const engineVersion = enginePackage.version;

export interface RunConfig {
  maxModelTurns: number;
  tokenBudget: number;
  timeoutMs: number;
}

export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}

export interface ReportedCost {
  amount: number;
  currency: string;
}

export type TerminationReason =
  | 'victory'
  | 'health'
  | 'step_budget'
  | 'model_turn_limit'
  | 'token_budget'
  | 'usage_unavailable'
  | 'timeout'
  | 'provider_error'
  | 'no_tool_calls';

export interface ToolCallRecord {
  turn: number;
  id: string;
  name: ToolName | null;
  action: AgentAction | null;
  executed: boolean;
  outcome: 'ok' | 'invalid_tool' | 'invalid_action' | 'skipped';
}

export type ExecutionEvent =
  | { type: 'model_started'; turn: number; maxOutputTokens: number }
  | {
      type: 'model_finished';
      turn: number;
      durationMs: number;
      usage: TokenUsage;
      reportedCost: ReportedCost | null;
    }
  | {
      type: 'model_interrupted';
      turn: number;
      durationMs: number;
      reason: 'provider_error' | 'timeout';
    }
  | { type: 'tool_call'; call: ToolCallRecord }
  | { type: 'terminated'; reason: TerminationReason };

export interface RunRecord {
  schemaVersion: 1;
  runId: string;
  timestamp: string;
  engineVersion: string;
  fixture: FixtureId;
  seed: string;
  provider: string;
  modelId: string;
  configuration: RunConfig;
  gameEvents: GameEvent[];
  toolCalls: ToolCallRecord[];
  executionEvents: ExecutionEvent[];
  usage: TokenUsage;
  reportedCost: ReportedCost | null;
  modelCalls: number;
  toolCallCount: number;
  result: {
    status: 'won' | 'failed' | 'stopped';
    steps: number;
    health: number;
  };
  terminationReason: TerminationReason;
  durationMs: number;
}

interface RunOptions {
  model: Exclude<LanguageModel, string>;
  provider: string;
  fixture: FixtureId;
  seed: string;
  configuration: RunConfig;
  /** An adapter may read provider usage before SDK normalization changes missing fields. */
  readReportedUsage?: (raw: LanguageModelUsage['raw']) => TokenUsage;
  /** An adapter may return a cost explicitly reported by its provider. */
  readReportedCost?: (providerMetadata: unknown) => ReportedCost | null;
}

const instructions = `Escape the dungeon alive. Use a dungeon tool to take each action.
Use the latest observation and earlier tool feedback to decide. Coordinates increase east and south.
Keys must be picked up on their tile and are spent opening adjacent locked doors.
Inspect can reveal a local trap. Each tool call costs a step, even when it fails.
Avoid repeating failed actions. Keep taking actions until you escape.`;
const unknownUsage: TokenUsage = {
  inputTokens: null,
  outputTokens: null,
  totalTokens: null,
};

function add(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : a + b;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function getUsage(
  reader: RunOptions['readReportedUsage'],
  usage: LanguageModelUsage,
): TokenUsage {
  try {
    const reported = reader
      ? reader(usage.raw)
      : { ...usage, totalTokens: undefined };
    const inputTokens = count(reported.inputTokens);
    const outputTokens = count(reported.outputTokens);
    return {
      inputTokens,
      outputTokens,
      totalTokens:
        count(reported.totalTokens) ?? add(inputTokens, outputTokens),
    };
  } catch {
    return { ...unknownUsage };
  }
}

function getReportedCost(
  reader: RunOptions['readReportedCost'],
  metadata: unknown,
): ReportedCost | null {
  try {
    const cost = reader?.(metadata);
    return cost &&
      Number.isFinite(cost.amount) &&
      cost.amount >= 0 &&
      /^[A-Z]{3}$/.test(cost.currency)
      ? { amount: cost.amount, currency: cost.currency }
      : null;
  } catch {
    return null;
  }
}

export async function runDungeon(options: RunOptions): Promise<RunRecord> {
  const { model, provider, fixture, seed } = options;
  const configuration = { ...options.configuration };
  const { maxModelTurns, tokenBudget, timeoutMs } = configuration;
  if (
    [maxModelTurns, tokenBudget, timeoutMs].some(
      (limit) => !Number.isSafeInteger(limit) || limit < 1,
    ) ||
    timeoutMs > 2_147_483_647
  ) {
    throw new RangeError(
      'Run limits must be positive integers and timeoutMs must fit a Node timer',
    );
  }

  let state = createGame(fixture, seed);
  const started = performance.now();
  const timestamp = new Date().toISOString();
  const runId = randomUUID();
  const gameEvents: GameEvent[] = [];
  const toolCalls: ToolCallRecord[] = [];
  const executionEvents: ExecutionEvent[] = [];
  const costs: (ReportedCost | null)[] = [];
  let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  let modelCalls = 0;
  let reason: TerminationReason = 'model_turn_limit';
  // The model only receives this history of local observations and normalized feedback.
  const history: unknown[] = [{ observation: observe(state) }];

  for (let turn = 1; turn <= maxModelTurns; turn++) {
    const remainingMs = timeoutMs - (performance.now() - started);
    if (remainingMs <= 0) {
      reason = 'timeout';
      break;
    }

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Deadline exceeded'));
        controller.abort();
      }, Math.ceil(remainingMs));
    });

    const maxOutputTokens = Math.min(
      512,
      tokenBudget - (usage.totalTokens ?? 0),
    );
    const callStarted = performance.now();
    modelCalls++;
    executionEvents.push({ type: 'model_started', turn, maxOutputTokens });
    let response;
    try {
      response = await Promise.race([
        generateText({
          model,
          system: instructions,
          prompt: JSON.stringify(history),
          tools: dungeonTools,
          toolChoice: 'auto',
          maxOutputTokens,
          maxRetries: 0,
          abortSignal: controller.signal,
        }),
        deadline,
      ]);
    } catch {
      reason = controller.signal.aborted ? 'timeout' : 'provider_error';
      usage = { ...unknownUsage };
      costs.push(null);
      executionEvents.push({
        type: 'model_interrupted',
        turn,
        reason,
        durationMs: performance.now() - callStarted,
      });
      break;
    } finally {
      clearTimeout(timer);
    }

    const measured = getUsage(options.readReportedUsage, response.usage);
    usage = {
      inputTokens: add(usage.inputTokens, measured.inputTokens),
      outputTokens: add(usage.outputTokens, measured.outputTokens),
      totalTokens: add(usage.totalTokens, measured.totalTokens),
    };
    const reportedCost = getReportedCost(
      options.readReportedCost,
      response.providerMetadata,
    );
    costs.push(reportedCost);
    executionEvents.push({
      type: 'model_finished',
      turn,
      usage: measured,
      reportedCost,
      durationMs: performance.now() - callStarted,
    });

    const limit =
      performance.now() - started >= timeoutMs
        ? 'timeout'
        : usage.totalTokens === null
          ? 'usage_unavailable'
          : usage.totalTokens >= tokenBudget
            ? 'token_budget'
            : null;

    for (const request of response.toolCalls) {
      const name = isToolName(request.toolName) ? request.toolName : null;
      const action = request.invalid
        ? null
        : parseTool(request.toolName, request.input);
      const executed = limit === null && state.status === 'playing';
      const call: ToolCallRecord = {
        turn,
        id: request.toolCallId,
        name,
        action,
        executed,
        outcome: 'skipped',
      };
      if (executed) {
        const transition = step(state, action);
        state = transition.state;
        gameEvents.push(...transition.events);
        const error = transition.events.find(
          (event) => event.type === 'invalid_action',
        );
        call.outcome = !action
          ? 'invalid_tool'
          : error
            ? 'invalid_action'
            : 'ok';
        history.push({
          action,
          feedback: !action
            ? 'Invalid tool or arguments. Use a listed tool with valid arguments.'
            : (error?.reason ?? 'ok'),
          observation: transition.observation,
        });
      }
      toolCalls.push(call);
      executionEvents.push({ type: 'tool_call', call });
    }

    if (limit) {
      reason = limit;
      break;
    }
    if (state.status !== 'playing') {
      const failure = gameEvents.at(-1);
      reason =
        state.status === 'won'
          ? 'victory'
          : failure?.type === 'failed'
            ? failure.reason
            : 'step_budget';
      break;
    }
    if (response.toolCalls.length === 0) {
      reason = 'no_tool_calls';
      break;
    }
  }

  const firstCost = costs[0];
  const reportedCost =
    firstCost && costs.every((cost) => cost?.currency === firstCost.currency)
      ? {
          currency: firstCost.currency,
          amount: costs.reduce((total, cost) => total + (cost?.amount ?? 0), 0),
        }
      : null;
  executionEvents.push({ type: 'terminated', reason });
  return {
    schemaVersion: 1,
    runId,
    timestamp,
    engineVersion,
    fixture,
    seed,
    provider,
    modelId: model.modelId,
    configuration,
    gameEvents,
    toolCalls,
    executionEvents,
    usage: modelCalls ? usage : { ...unknownUsage },
    reportedCost,
    modelCalls,
    toolCallCount: toolCalls.length,
    result: {
      status: state.status === 'playing' ? 'stopped' : state.status,
      steps: state.steps,
      health: state.health,
    },
    terminationReason: reason,
    durationMs: performance.now() - started,
  };
}
