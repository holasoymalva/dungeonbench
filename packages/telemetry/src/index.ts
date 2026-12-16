import * as Sentry from '@sentry/node';
import type { RunTelemetry, TraceSummary } from './contracts.js';

export type {
  RunTelemetry,
  RunTrace,
  TraceModelContext,
  TraceSummary,
  TraceToolRequest,
} from './contracts.js';

type Attributes = NonNullable<
  Parameters<typeof Sentry.startInactiveSpan>[0]['attributes']
>;
type Span = ReturnType<typeof Sentry.startInactiveSpan>;

export interface TelemetryRuntime {
  telemetry?: RunTelemetry;
  initialStatus: 'disabled' | 'error';
  flush(): Promise<'flushed' | 'incomplete' | 'not_attempted'>;
}

const agentName = 'DungeonBench';
const maxContentBytes = 12_000;

function serializeContent(value: unknown): string | undefined {
  const json = JSON.stringify(value);
  return Buffer.byteLength(json) <= maxContentBytes ? json : undefined;
}

export function configureTelemetry(
  env: NodeJS.ProcessEnv = process.env,
  transport?: Sentry.NodeOptions['transport'],
): TelemetryRuntime {
  const inactive = (
    initialStatus: TelemetryRuntime['initialStatus'],
  ): TelemetryRuntime => ({
    initialStatus,
    flush: async () => 'not_attempted',
  });
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return inactive('disabled');
  const rawSampleRate = env.SENTRY_TRACES_SAMPLE_RATE?.trim();
  const tracesSampleRate = rawSampleRate ? Number(rawSampleRate) : 1;
  if (
    !Number.isFinite(tracesSampleRate) ||
    tracesSampleRate < 0 ||
    tracesSampleRate > 1
  )
    return inactive('error');
  if (tracesSampleRate === 0) return inactive('disabled');

  let client;
  try {
    client = Sentry.init({
      dsn,
      tracesSampleRate,
      ...(env.SENTRY_ENVIRONMENT?.trim()
        ? { environment: env.SENTRY_ENVIRONMENT.trim() }
        : {}),
      ...(env.SENTRY_RELEASE?.trim()
        ? { release: env.SENTRY_RELEASE.trim() }
        : {}),
      ...(transport ? { transport } : {}),
      defaultIntegrations: false,
      traceLifecycle: 'stream',
      sendClientReports: false,
      dataCollection: {
        userInfo: false,
        httpHeaders: false,
        httpBodies: [],
        stackFrameVariables: false,
        genAI: { inputs: false, outputs: false },
      },
      beforeSend: () => null,
    });
    if (!client?.getDsn()) return inactive('error');
  } catch {
    return inactive('error');
  }

  const inputs = env.SENTRY_CAPTURE_PROMPTS === 'true';
  const outputs = env.SENTRY_CAPTURE_RESPONSES === 'true';
  const secrets = [
    env.OPENAI_API_KEY?.trim(),
    env.ANTHROPIC_API_KEY?.trim(),
    env.GOOGLE_GENERATIVE_AI_API_KEY?.trim(),
    dsn,
  ].filter((value): value is string => Boolean(value));
  const clean = (text: string) =>
    secrets.reduce(
      (value, secret) => value.replaceAll(secret, '[Filtered]'),
      text,
    );
  const telemetry: RunTelemetry = {
    startRun(run) {
      const common: Attributes = {
        'gen_ai.agent.name': agentName,
        'gen_ai.conversation.id': run.conversationId,
        'gen_ai.provider.name': clean(run.provider),
        'gen_ai.request.model': clean(run.modelId),
        'dungeonbench.run_id': run.runId,
        'dungeonbench.experiment_id': run.experimentId
          ? clean(run.experimentId)
          : undefined,
        'dungeonbench.harness_version': run.harnessVersion,
        'dungeonbench.harness_strategy': run.harnessStrategy,
        'dungeonbench.harness_flags': run.harnessFlags
          ? [...run.harnessFlags]
          : undefined,
        'dungeonbench.variant': run.experimentVariant,
        'dungeonbench.fixture': run.fixture,
      };
      let fault = false;
      function start(
        operation: 'invoke_agent' | 'chat' | 'execute_tool',
        name: string,
        parentSpan: Span | null,
        attributes: Attributes,
      ) {
        return Sentry.withIsolationScope(() => {
          Sentry.setConversationId(run.conversationId);
          return Sentry.startInactiveSpan({
            op: `gen_ai.${operation}`,
            name: `${operation} ${clean(name)}`,
            parentSpan,
            attributes: {
              ...common,
              'gen_ai.operation.name': operation,
              ...attributes,
            },
          });
        });
      }
      const root = start('invoke_agent', agentName, null, {
        'dungeonbench.action_budget': run.actionBudget,
        'dungeonbench.token_budget': run.tokenBudget,
      });
      const traceId = root.isRecording() ? root.spanContext().traceId : null;
      function child(
        operation: 'chat' | 'execute_tool',
        name: string,
        attributes: Attributes,
      ) {
        try {
          return traceId ? start(operation, name, root, attributes) : undefined;
        } catch {
          fault = true;
          return undefined;
        }
      }
      function end(
        span: Span | undefined,
        attributes: Attributes,
        error?: string,
      ) {
        if (!span) return;
        try {
          span.setAttributes(attributes);
          span.setStatus(error ? { code: 2, message: error } : { code: 1 });
        } catch {
          fault = true;
        } finally {
          try {
            span.end();
          } catch {
            fault = true;
          }
        }
      }
      return {
        startModel(turn, maxOutputTokens, prompt, context) {
          const span = child('chat', run.modelId, {
            'gen_ai.request.max_tokens': maxOutputTokens,
            'dungeonbench.baseline_prompt_bytes': context?.baselinePromptBytes,
            'dungeonbench.sent_prompt_bytes': context?.sentPromptBytes,
            'dungeonbench.prompt_growth_bytes': context?.promptGrowthBytes,
            'dungeonbench.compaction_applied': context?.compactionApplied,
            'dungeonbench.compaction_saved_bytes':
              context?.compactionSavedBytes,
            'dungeonbench.history_entries': context?.historyEntries,
            'dungeonbench.compacted_entries': context?.compactedEntries,
            'dungeonbench.turn': turn,
            ...(inputs
              ? {
                  'gen_ai.system_instructions': clean(prompt.system),
                  'gen_ai.input.messages': serializeContent([
                    {
                      role: 'user',
                      parts: [{ type: 'text', content: clean(prompt.user) }],
                    },
                  ]),
                }
              : {}),
          });
          return (result) => {
            const cost = result.reportedCost;
            end(
              span,
              {
                'dungeonbench.duration_ms': result.durationMs,
                'dungeonbench.provider_status': result.providerStatus,
                'dungeonbench.provider_error': result.providerError,
                'gen_ai.response.model': result.responseModel
                  ? clean(result.responseModel)
                  : undefined,
                'gen_ai.response.finish_reasons': result.finishReason
                  ? JSON.stringify([result.finishReason])
                  : undefined,
                'gen_ai.usage.input_tokens': result.inputTokens ?? undefined,
                'gen_ai.usage.output_tokens': result.outputTokens ?? undefined,
                'gen_ai.usage.total_tokens': result.totalTokens ?? undefined,
                'gen_ai.usage.cache_read.input_tokens':
                  result.cachedInputTokens ?? undefined,
                ...(cost
                  ? {
                      'dungeonbench.reported_cost': cost.amount,
                      'dungeonbench.cost_currency': cost.currency,
                      'dungeonbench.cost_source': 'provider',
                      'gen_ai.cost.total_tokens':
                        cost.currency === 'USD' ? cost.amount : undefined,
                    }
                  : {}),
                ...(outputs && result.toolRequests
                  ? {
                      'gen_ai.output.messages': serializeContent([
                        {
                          role: 'assistant',
                          parts: result.toolRequests
                            .filter((request) => request.arguments !== null)
                            .map((request) => ({
                              type: 'tool_call',
                              id: request.id,
                              name: request.name,
                              arguments: JSON.stringify(request.arguments),
                            })),
                          finish_reason: result.finishReason,
                        },
                      ]),
                    }
                  : {}),
                'error.type': result.error,
              },
              result.error,
            );
          };
        },
        startTool(turn, request) {
          const span = child('execute_tool', request.name, {
            'gen_ai.tool.name': request.name,
            'gen_ai.tool.call.id': request.id,
            'gen_ai.tool.call.arguments': request.arguments
              ? JSON.stringify(request.arguments)
              : undefined,
            'dungeonbench.turn': turn,
          });
          return (result) => {
            end(
              span,
              {
                'dungeonbench.duration_ms': result.durationMs,
                'dungeonbench.outcome': result.outcome,
                'dungeonbench.action_index': result.actionIndex ?? undefined,
                'dungeonbench.remaining_actions': result.remainingActions,
                'dungeonbench.reason': result.reason,
                'gen_ai.tool.call.result': outputs
                  ? JSON.stringify({
                      outcome: result.outcome,
                      reason: result.reason,
                    })
                  : undefined,
                'error.type':
                  result.outcome === 'infrastructure_error'
                    ? 'tool_infrastructure'
                    : undefined,
              },
              result.outcome === 'ok' || result.outcome === 'skipped'
                ? undefined
                : result.outcome,
            );
          };
        },
        finish(result): TraceSummary {
          const infrastructure = [
            'provider_error',
            'tool_error',
            'timeout',
          ].includes(result.terminationReason);
          end(
            root,
            {
              'dungeonbench.duration_ms': result.durationMs,
              'dungeonbench.termination_reason': result.terminationReason,
              'dungeonbench.escaped': result.escaped,
              'dungeonbench.result': result.escaped
                ? 'won'
                : ['health', 'step_budget'].includes(result.terminationReason)
                  ? 'failed'
                  : 'stopped',
              'dungeonbench.steps': result.steps,
              'dungeonbench.prompt_growth_bytes':
                result.promptGrowthBytes ?? undefined,
              'dungeonbench.input_token_growth':
                result.inputTokenGrowth ?? undefined,
              'dungeonbench.total_compaction_saved_bytes':
                result.totalCompactionSavedBytes,
              'dungeonbench.compacted_turns': result.compactedTurns,
            },
            infrastructure ? result.terminationReason : undefined,
          );
          return {
            status: fault ? 'error' : traceId ? 'sampled' : 'sampled_out',
            traceId,
          };
        },
      };
    },
  };
  return {
    telemetry,
    initialStatus: 'disabled',
    async flush() {
      try {
        return (await client.flush(2000)) ? 'flushed' : 'incomplete';
      } catch {
        return 'incomplete';
      }
    },
  };
}
