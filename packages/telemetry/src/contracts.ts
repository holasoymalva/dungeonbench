export interface TraceSummary {
  status: 'disabled' | 'sampled_out' | 'sampled' | 'error';
  traceId: string | null;
}

export interface TraceRunInput {
  runId: string;
  conversationId: string;
  provider: string;
  modelId: string;
  harnessVersion: string;
  harnessStrategy?: string;
  harnessFlags?: readonly string[];
  experimentVariant?: string;
  fixture: string;
  experimentId?: string;
  actionBudget: number;
  tokenBudget: number;
}

export interface TraceRunResult {
  durationMs: number;
  terminationReason: string;
  escaped: boolean;
  steps: number;
  promptGrowthBytes?: number | null;
  inputTokenGrowth?: number | null;
  totalCompactionSavedBytes?: number;
  compactedTurns?: number;
}

export interface TraceToolRequest {
  id: string;
  name: string;
  arguments: { direction?: string } | null;
}

export interface TraceModelResult {
  durationMs: number;
  error?: 'provider_error' | 'timeout';
  providerStatus?: number | undefined;
  providerError?: string | undefined;
  responseModel?: string | undefined;
  finishReason?: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  cachedInputTokens?: number | null;
  reportedCost?: { amount: number; currency: string } | null;
  toolRequests?: TraceToolRequest[];
}

export interface TraceToolResult {
  durationMs: number;
  outcome:
    | 'ok'
    | 'invalid_tool'
    | 'invalid_action'
    | 'skipped'
    | 'infrastructure_error';
  actionIndex: number | null;
  remainingActions: number;
  reason?: string | undefined;
}

export interface TraceModelContext {
  baselinePromptBytes: number;
  sentPromptBytes: number;
  promptGrowthBytes?: number;
  compactionApplied?: boolean;
  compactionSavedBytes?: number;
  historyEntries?: number;
  compactedEntries?: number;
}

export interface RunTrace {
  startModel(
    turn: number,
    maxOutputTokens: number,
    prompt: { system: string; user: string },
    context?: TraceModelContext,
  ): (result: TraceModelResult) => void;
  startTool(
    turn: number,
    request: TraceToolRequest,
  ): (result: TraceToolResult) => void;
  finish(result: TraceRunResult): TraceSummary;
}

export interface RunTelemetry {
  startRun(input: TraceRunInput): RunTrace;
}
