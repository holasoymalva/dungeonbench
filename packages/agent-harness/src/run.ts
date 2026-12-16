import { randomUUID } from 'node:crypto';
import {
  APICallError,
  generateText,
  type LanguageModel,
  type LanguageModelUsage,
} from 'ai';
import {
  createGame,
  observe,
  step,
  type AgentAction,
  type FixtureId,
  type GameEvent,
} from '@dungeonbench/dungeon-engine';
import enginePackage from '@dungeonbench/dungeon-engine/package.json' with { type: 'json' };
import type {
  RunTelemetry,
  TraceSummary,
  TraceToolRequest,
} from '@dungeonbench/telemetry';
import harnessPackage from '../package.json' with { type: 'json' };
import { Diagnostics } from './diagnostics.js';
import { sanitizeProviderFailure } from './provider-error.js';
import { dungeonTools, isToolName, parseTool, type ToolName } from './tools.js';

import {
  harnessStrategySchema,
  preparePrompt,
  type HarnessConfiguration,
  type HarnessSelection,
  type HistoryEntry,
} from './strategy.js';

export const engineVersion = enginePackage.version;
export const harnessVersion = harnessPackage.version;

export interface RunConfig {
  maxModelTurns: number;
  tokenBudget: number;
  timeoutMs: number;
  actionBudget?: number;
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
  | 'tool_error'
  | 'no_tool_calls';

export interface ToolCallRecord {
  turn: number;
  id: string;
  name: ToolName | null;
  action: AgentAction | null;
  executed: boolean;
  outcome:
    | 'ok'
    | 'invalid_tool'
    | 'invalid_action'
    | 'skipped'
    | 'infrastructure_error';
  traceCallId: string;
  startedAtMs?: number;
  durationMs: number;
  actionIndex: number | null;
  remainingActions: number;
  reason?: string;
}

export type ExecutionEvent =
  | {
      type: 'model_started';
      startedAtMs?: number;
      turn: number;
      maxOutputTokens: number;
      baselinePromptBytes: number;
      sentPromptBytes: number;
      compactionApplied?: boolean;
      compactionSavedBytes?: number;
      historyEntries?: number;
      compactedEntries?: number;
    }
  | {
      type: 'model_finished';
      turn: number;
      durationMs: number;
      usage: TokenUsage;
      reportedCost: ReportedCost | null;
      cachedInputTokens: number | null;
      finishReason: string;
      responseModel: string;
      providerUsage?: Record<string, number>;
    }
  | {
      type: 'model_interrupted';
      turn: number;
      durationMs: number;
      reason: 'provider_error' | 'timeout';
      providerStatus?: number;
      providerError?: string;
    }
  | { type: 'tool_call'; call: ToolCallRecord }
  | { type: 'terminated'; reason: TerminationReason };

export interface RunRecord {
  schemaVersion: 1;
  runId: string;
  timestamp: string;
  harnessVersion: string;
  harness: HarnessConfiguration;
  conversationId: string;
  telemetry: TraceSummary & {
    flushStatus: 'flushed' | 'incomplete' | 'not_attempted';
  };
  diagnostics: ReturnType<Diagnostics['result']>;
  cachedInputTokens: number | null;
  costSource: 'provider' | null;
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

export interface RunOptions {
  model: Exclude<LanguageModel, string>;
  provider: string;
  fixture: FixtureId;
  seed: string;
  configuration: RunConfig;
  telemetry?: RunTelemetry;
  experimentId?: string;
  experimentVariant?: string;
  harness?: HarnessSelection;
  readProviderUsage?: (
    raw: LanguageModelUsage['raw'],
  ) => Record<string, number>;
  initialTelemetryStatus?: 'disabled' | 'error';
  /** An adapter may read provider usage before SDK normalization changes missing fields. */
  readReportedUsage?: (raw: LanguageModelUsage['raw']) => TokenUsage;
  readCachedInputTokens?: (raw: LanguageModelUsage['raw']) => number | null;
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
  const harness = harnessStrategySchema.parse(options.harness ?? {});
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

  let state = createGame(fixture, seed, configuration.actionBudget);
  const started = performance.now();
  const timestamp = new Date().toISOString();
  const runId = randomUUID();
  const conversationId = runId;
  let traceFault = false;
  const safeTrace = <T>(call: () => T): T | undefined => {
    try {
      return call();
    } catch {
      traceFault = true;
      return undefined;
    }
  };
  const trace = safeTrace(() =>
    options.telemetry?.startRun({
      runId,
      conversationId,
      provider,
      modelId: model.modelId,
      fixture,
      harnessVersion,
      harnessStrategy: harness.strategy,
      harnessFlags: Object.entries(harness.flags)
        .filter(([, enabled]) => enabled)
        .map(([flag]) => flag),
      ...(options.experimentVariant
        ? { experimentVariant: options.experimentVariant }
        : {}),
      ...(options.experimentId ? { experimentId: options.experimentId } : {}),
      actionBudget: state.maxSteps,
      tokenBudget,
    }),
  );
  const gameEvents: GameEvent[] = [];
  const toolCalls: ToolCallRecord[] = [];
  const executionEvents: ExecutionEvent[] = [];
  const costs: (ReportedCost | null)[] = [];
  let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  let modelCalls = 0;
  let cachedInputTokens: number | null = 0;
  let reason: TerminationReason = 'model_turn_limit';
  // The model only receives this history of local observations and normalized feedback.
  const observation = observe(state);
  const history: HistoryEntry[] = [{ observation }];
  const diagnostics = new Diagnostics(observation);
  let firstSentPromptBytes: number | null = null;
  let totalCompactionSavedBytes = 0;
  let compactedTurns = 0;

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
    const prepared = preparePrompt(history, harness, {
      modelTurnsAfterCurrent: maxModelTurns - turn,
      measuredTokens:
        usage.totalTokens === null
          ? null
          : Math.max(0, tokenBudget - usage.totalTokens),
    });
    const prompt = prepared.sent;
    const systemBytes = Buffer.byteLength(instructions);
    const baselinePromptBytes =
      systemBytes + Buffer.byteLength(prepared.baseline);
    const promptBytes = systemBytes + Buffer.byteLength(prompt);
    firstSentPromptBytes ??= promptBytes;
    const promptGrowthBytes = promptBytes - firstSentPromptBytes;
    const compactionSavedBytes = prepared.compactionApplied
      ? baselinePromptBytes - promptBytes
      : 0;
    if (prepared.compactionApplied) {
      compactedTurns++;
      totalCompactionSavedBytes += compactionSavedBytes;
    }
    const endModel = safeTrace(() =>
      trace?.startModel(
        turn,
        maxOutputTokens,
        { system: instructions, user: prompt },
        {
          baselinePromptBytes,
          sentPromptBytes: promptBytes,
          promptGrowthBytes,
          compactionApplied: prepared.compactionApplied,
          compactionSavedBytes,
          historyEntries: prepared.historyEntries,
          compactedEntries: prepared.compactedEntries,
        },
      ),
    );
    const callStarted = performance.now();
    modelCalls++;
    executionEvents.push({
      type: 'model_started',
      startedAtMs: callStarted - started,
      turn,
      maxOutputTokens,
      baselinePromptBytes,
      sentPromptBytes: promptBytes,
      compactionApplied: prepared.compactionApplied,
      compactionSavedBytes,
      historyEntries: prepared.historyEntries,
      compactedEntries: prepared.compactedEntries,
    });
    let response;
    try {
      response = await Promise.race([
        generateText({
          model,
          system: instructions,
          prompt,
          tools: dungeonTools,
          toolChoice: 'auto',
          maxOutputTokens,
          maxRetries: 0,
          abortSignal: controller.signal,
        }),
        deadline,
      ]);
    } catch (error) {
      reason = controller.signal.aborted ? 'timeout' : 'provider_error';
      usage = { ...unknownUsage };
      cachedInputTokens = null;
      costs.push(null);
      const durationMs = performance.now() - callStarted;
      const failure =
        reason === 'provider_error' && APICallError.isInstance(error)
          ? sanitizeProviderFailure({
              ...(typeof error.statusCode === 'number'
                ? { status: error.statusCode }
                : {}),
              body: error.data,
              ...(error.responseBody === undefined
                ? {}
                : { responseBody: error.responseBody }),
            })
          : undefined;
      diagnostics.recordModel(turn, promptBytes, null);
      safeTrace(() =>
        endModel?.({
          durationMs,
          error: reason === 'timeout' ? 'timeout' : 'provider_error',
          ...(failure?.status === undefined
            ? {}
            : { providerStatus: failure.status }),
          ...(failure?.code === undefined
            ? {}
            : { providerError: failure.code }),
        }),
      );
      executionEvents.push({
        type: 'model_interrupted',
        turn,
        reason,
        durationMs,
        ...(failure?.status === undefined
          ? {}
          : { providerStatus: failure.status }),
        ...(failure?.code === undefined ? {} : { providerError: failure.code }),
      });
      break;
    } finally {
      clearTimeout(timer);
    }

    const durationMs = performance.now() - callStarted;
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
    let cached: number | null;
    try {
      cached = count(
        options.readCachedInputTokens
          ? options.readCachedInputTokens(response.usage.raw)
          : response.usage.inputTokenDetails.cacheReadTokens,
      );
    } catch {
      cached = null;
    }
    cachedInputTokens = add(cachedInputTokens, cached);
    diagnostics.recordModel(turn, promptBytes, measured.inputTokens);
    const requests = response.toolCalls.map((request, index) => {
      const name = isToolName(request.toolName) ? request.toolName : null;
      const action = request.invalid
        ? null
        : parseTool(request.toolName, request.input);
      const reported: TraceToolRequest = {
        id: `${turn}-${index + 1}`,
        name: name ?? 'unknown_tool',
        arguments: action
          ? 'direction' in action && action.direction
            ? { direction: action.direction }
            : {}
          : null,
      };
      return { request, name, action, reported };
    });
    let providerUsage: Record<string, number> | undefined;
    try {
      providerUsage = options.readProviderUsage?.(response.usage.raw);
    } catch {
      /* Normalized usage is still recorded. */
    }
    const finishReason = response.finishReason;
    const responseModel = response.response.modelId;
    safeTrace(() =>
      endModel?.({
        durationMs,
        responseModel,
        finishReason,
        ...(finishReason === 'error'
          ? { error: 'provider_error' as const }
          : {}),
        ...measured,
        cachedInputTokens: cached,
        reportedCost,
        toolRequests: requests.map(({ reported }) => reported),
      }),
    );
    executionEvents.push({
      type: 'model_finished',
      ...(providerUsage ? { providerUsage } : {}),
      turn,
      usage: measured,
      reportedCost,
      durationMs,
      cachedInputTokens: cached,
      finishReason,
      responseModel,
    });

    const limit =
      performance.now() - started >= timeoutMs
        ? 'timeout'
        : usage.totalTokens === null
          ? 'usage_unavailable'
          : usage.totalTokens >= tokenBudget
            ? 'token_budget'
            : null;

    for (const { request, name, action, reported } of requests) {
      const endTool = safeTrace(() => trace?.startTool(turn, reported));
      const toolStarted = performance.now();
      const call: ToolCallRecord = {
        turn,
        id: request.toolCallId,
        name,
        action,
        executed: false,
        outcome: 'skipped',
        traceCallId: reported.id,
        durationMs: 0,
        startedAtMs: toolStarted - started,
        actionIndex: null,
        remainingActions: state.maxSteps - state.steps,
      };
      if (limit === null && state.status === 'playing') {
        try {
          const transition = step(state, action);
          state = transition.state;
          gameEvents.push(...transition.events);
          const error = transition.events.find(
            (event) => event.type === 'invalid_action',
          );
          call.executed = true;
          call.actionIndex = state.steps;
          call.remainingActions = state.maxSteps - state.steps;
          call.outcome = !action
            ? 'invalid_tool'
            : error
              ? 'invalid_action'
              : 'ok';
          if (error) call.reason = error.reason;
          history.push({
            action,
            feedback: !action
              ? 'Invalid tool or arguments. Use a listed tool with valid arguments.'
              : (error?.reason ?? 'ok'),
            observation: transition.observation,
          });
          diagnostics.recordTool(action, call.outcome, transition.observation);
        } catch {
          call.outcome = 'infrastructure_error';
          call.reason = 'Tool execution failed';
          reason = 'tool_error';
        }
      }
      call.durationMs = performance.now() - toolStarted;
      safeTrace(() =>
        endTool?.({
          durationMs: call.durationMs,
          outcome: call.outcome,
          actionIndex: call.actionIndex,
          remainingActions: call.remainingActions,
          reason: call.reason,
        }),
      );
      toolCalls.push(call);
      executionEvents.push({ type: 'tool_call', call });
      if (reason === 'tool_error') break;
    }
    if (reason === 'tool_error') break;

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
  const durationMs = performance.now() - started;
  const escaped = state.status === 'won';
  const diagnosticSummary = diagnostics.result(usage, escaped);
  const summary = safeTrace(() =>
    trace?.finish({
      durationMs,
      terminationReason: reason,
      escaped,
      steps: state.steps,
      promptGrowthBytes: diagnosticSummary.promptGrowthBytes,
      inputTokenGrowth: diagnosticSummary.inputTokenGrowth,
      totalCompactionSavedBytes,
      compactedTurns,
    }),
  );
  const telemetry: RunRecord['telemetry'] = {
    status: traceFault
      ? 'error'
      : (summary?.status ?? options.initialTelemetryStatus ?? 'disabled'),
    traceId: summary?.traceId ?? null,
    flushStatus: 'not_attempted',
  };
  return {
    schemaVersion: 1,
    runId,
    timestamp,
    harnessVersion,
    harness,
    conversationId,
    telemetry,
    diagnostics: diagnosticSummary,
    cachedInputTokens: modelCalls ? cachedInputTokens : null,
    costSource: reportedCost ? 'provider' : null,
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
    durationMs,
  };
}
