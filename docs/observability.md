# Sentry Agent Tracing

DungeonBench uses Sentry Node SDK 11.26.0 with Vercel AI SDK 7.1.4 and the OpenAI adapter 4.0.133. Create a Node.js project in Sentry and use its DSN. Set the following in the shell or a local `.env`, starting from `.env.example`.

| Variable                    | Purpose                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`            | OpenAI credential for live gameplay.                                                                                         |
| `SENTRY_DSN`                | Node.js project DSN. Omit it to disable tracing.                                                                             |
| `SENTRY_ENVIRONMENT`        | Optional filter for grouping runs, such as `dungeonbench-smoke`.                                                             |
| `SENTRY_RELEASE`            | Optional release or commit identifier.                                                                                       |
| `SENTRY_TRACES_SAMPLE_RATE` | Fraction of runs sampled, between 0 and 1. Defaults to 1 with a DSN. Use 1.0 for challenge experiments and 0 to disable.     |
| `SENTRY_CAPTURE_PROMPTS`    | Set to `true` to record the static instructions and approved observation history sent in model requests. Defaults to false.  |
| `SENTRY_CAPTURE_RESPONSES`  | Set to `true` to record the validated tool requests from model responses and safe tool outcome summaries. Defaults to false. |

## Span hierarchy and conversations

```text
invoke_agent DungeonBench                 gen_ai.invoke_agent
├── chat <model ID>                       gen_ai.chat
├── execute_tool <tool name>              gen_ai.execute_tool
├── chat <model ID>                       gen_ai.chat
└── ...
```

The embedded Sentry SDK streams its AI spans. The CLI initializes it before starting gameplay. Model and tool spans are siblings so tool processing is excluded from the model span. The root records the run, model, fixture, harness version, budgets and outcome. The model span records the requested and returned model IDs, measured latency, finish reason, known usage and safe error categories. Tool spans record validated arguments, local action index, remaining actions and outcome. Calls skipped because of a limit are marked `skipped`. Game rule rejections and invalid model arguments mark the tool span as failed. Infrastructure exceptions have their own category, and ordinary game losses leave the agent span successful as an execution.

Sentry supports automatic Vercel AI instrumentation for this version. DungeonBench uses the documented manual conventions because the automatic integration wraps every `generateText` call in its own agent span, reads SDK-normalized usage, and can expose unchecked model output when content capture is enabled. Tool execution also happens outside `generateText`. Automatic integrations are disabled so each action and model call creates a single AI span. [Vercel AI integration](https://docs.sentry.io/platforms/javascript/guides/node/configuration/integrations/vercelai/), [manual instrumentation](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/manual-instrumentation/).

The run UUID doubles as its opaque conversation ID. Every AI span uses the supported `setConversationId` mechanism in an isolation scope and carries `gen_ai.conversation.id`. Tool spans and opt-in model outputs share a generated turn and call ID. The run artifact stores the conversation ID and sampled trace ID for lookup. Content capture adds transcript detail; the conversation timeline can still correlate spans with both flags off. [Sentry Conversations](https://docs.sentry.io/product/agents/conversations/).

## Data and accounting

The telemetry package receives structured run metadata and safe projections. It receives no seed, full map, undiscovered trap positions, solver output, raw provider exception text, raw invalid arguments, or private reasoning. Free-form model text is excluded even with response capture enabled. Validated tool names and arguments are part of action diagnostics independently of transcript capture. Keep run artifacts private because they include the seed and replay events.

Usage uses measured provider counts. OpenAI counts are read from its raw usage object so omitted fields stay unknown. Unknown values are omitted from spans and stored as JSON `null` in the record. Cache reads are a subset of input tokens. The harness records provider cost and currency only when supplied. It can send a reported USD cost using Sentry's cost attribute. Otherwise, Sentry can estimate cost for known models based on usage and its pricing catalog. A dashboard estimate or zero for unavailable pricing is not a provider charge. [Sentry model costs](https://docs.sentry.io/product/agents/costs/).

Local diagnostics count calls that repeat a previously executed normalized action, the longest invalid streak, repeated observations ignoring the remaining step count, and successful moves that revisit a prior position. A movement cycle is a revisit within the previous eight successful moves. The record includes prompt bytes and measured input tokens per turn, first-to-last growth, the input/output token ratio when defined, and executed tool calls per escape for winning runs. Diagnostics are observational.

## Smoke test with a real model and Sentry project

Configure `OPENAI_API_KEY` and `SENTRY_DSN` privately in the shell or `.env`. Review the [workload estimate](challenge-evidence.md#workload-and-spend-estimate) and obtain authorization for paid execution. Start with the checked-in smoke manifest. Keep prompt and response capture off unless the operator explicitly approves a controlled transcript test.

```sh
pnpm build
pnpm dungeonbench benchmark --config experiments/smoke.json --dry-run
```

After approval, run this single trial:

```sh
SENTRY_ENVIRONMENT=dungeonbench-smoke SENTRY_TRACES_SAMPLE_RATE=1.0 \
  SENTRY_CAPTURE_PROMPTS=false SENTRY_CAPTURE_RESPONSES=false \
  pnpm dungeonbench benchmark --config experiments/smoke.json
pnpm dungeonbench replay runs/experiments/smoke/trials/*.json
pnpm dungeonbench report --experiment runs/experiments/smoke
pnpm dungeonbench export --experiment runs/experiments/smoke --out runs/public-smoke.json
```

The run artifact under `runs/experiments/smoke/trials/` is the private source of record. In Replay Chamber, use **Load replay** on that file and compare the result, steps, final health and tool outcomes to the CLI. Record deviations and preserve the original file. Keep any trace and conversation IDs in the operator record until reviewed for disclosure.

Verify remotely in the approved Sentry organization and Node.js project. Select the run time window and `dungeonbench-smoke` environment.

1. **Dashboards → AI Agents → Overview.** Locate `DungeonBench` and the matching trace, then open **AI Spans**. The root is `gen_ai.invoke_agent`. Compare its trace ID and `dungeonbench.experiment_id=smoke` to the local record.
2. **Models.** Check the recorded model, request durations, and measured input/output token counts. Compare per-turn values on `gen_ai.chat` with `model_finished` events. Treat Sentry's estimated cost separately from reported charges.
3. **Tools.** Inspect the `gen_ai.execute_tool` spans and correlate the order and outcomes to `toolCalls`. When the game rejected a tool call, verify the recorded error category and reason. Capture an observed failure when one exists.
4. **Conversations.** Search by the artifact's conversation ID and match the Timeline against the same run and trace. With content capture disabled, verify the correlation in the timeline.
5. Capture screenshots that support the claims, then review for private organization or transcript details before publishing.

Record each check as verified, missing, or not applicable with the run ID and time window. Local SDK test success and a completed flush are local observations. [Sentry AI Agents dashboards](https://docs.sentry.io/product/agents/dashboards/) · [Sentry Conversations](https://docs.sentry.io/product/agents/conversations/)

## Troubleshooting

- A record with `telemetry.status=disabled` indicates no DSN or zero sampling. Use 1.0 when debugging a controlled run.
- `sampled_out` means no trace ID was assigned for sending. `error` can indicate invalid configuration or an SDK failure.
- `flushStatus=flushed` means the SDK finished its flush within two seconds. It does not prove dashboard ingestion. If the trace is missing, check the DSN, project, environment, time range, and network access. `incomplete` means flushing failed or timed out.
- A model provider failure still produces a local run artifact when the run reached the harness. Check the provider status on the model span if available. An unset OpenAI key prevents a run from starting.
- Empty transcript content is expected with capture off. Conversation metadata remains available on the spans, and oversized content is omitted.

## Benchmark correlation

Filter AI spans by `dungeonbench.experiment_id`, `dungeonbench.harness_version`, `dungeonbench.fixture`, and `gen_ai.request.model`. On agent spans, `dungeonbench.result` and `dungeonbench.termination_reason` distinguish wins, losses, and stops. Reports list representative trace and conversation IDs by termination reason. The benchmark CLI flushes once for the batch, so individual trial artifacts keep `flushStatus=not_attempted`. Read the batch flush status in the terminal, then check remote ingestion separately.

For Phase 5, filter child and agent spans by `dungeonbench.harness_strategy`, `dungeonbench.variant`, and enabled `dungeonbench.harness_flags`. Model spans show `dungeonbench.baseline_prompt_bytes` and `dungeonbench.sent_prompt_bytes`. These fields measure the baseline form of the same turn's history and what was actually sent. They do not represent compaction. The agent, model, and tool spans retain the original conversation and trace correlation.
