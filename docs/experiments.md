# Running experiments

Use Node.js 22.13 or later and the pnpm version in the repository. From the workspace root:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dungeonbench benchmark --config experiments/smoke.json --dry-run
pnpm dungeonbench benchmark --config experiments/pilot.json --dry-run
pnpm dungeonbench benchmark --config experiments/baseline.json --dry-run
```

Dry runs validate the manifest and print the case IDs, hashes, and model-call ceiling. They require no provider or Sentry credentials and create no artifacts.

The active continuation is OpenAI only:

```sh
pnpm dungeonbench benchmark --config experiments/pilot-v2-openai.json --dry-run
```

`experiments/pilot-v2.json` remains the record of the six-trial run. Anthropic and Google stay out of the continuation. A provider failure records the HTTP status and an allowlisted error code. Response text is not stored.

## Configure providers

Copy `.env.example` to `.env` or export the keys. Shell variables take precedence. Enable only the credentials used by the selected manifest.

| Provider  | Credential                     | Adapter                                        |
| --------- | ------------------------------ | ---------------------------------------------- |
| OpenAI    | `OPENAI_API_KEY`               | `@ai-sdk/openai` 4.0.133, Chat Completions     |
| Anthropic | `ANTHROPIC_API_KEY`            | `@ai-sdk/anthropic` 4.0.119, Messages          |
| Google    | `GOOGLE_GENERATIVE_AI_API_KEY` | `@ai-sdk/google` 4.0.138, Gemini Developer API |

All use AI SDK 7.1.4. The runner sends the exact manifest model ID to the chosen endpoint and records the response model when the SDK provides it. It performs no model substitution. Confirm model access and tool support with the intended account. The included IDs are documented by [OpenAI](https://platform.openai.com/docs/models/gpt-4.1-mini), [Anthropic](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide), and [Google](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite).

OpenAI normalization reads raw prompt, completion, total, cached and reasoning counts when supplied. Anthropic input includes uncached, cache-read and cache-creation tokens. Gemini input includes prompt and any tool-use prompt tokens, and output includes candidate and thought tokens. When Gemini omits candidate counts but supplies a consistent total and input, the output is derived as their difference. Selected provider-specific numeric fields remain in each model event. Unknown counts stay null, and provider tokenizers, cache semantics and default model behavior differ. The endpoints used here generally do not report per-response charges.

## Execute and resume

After reviewing the dry-run workload and configuring credentials, execute only the scope you intend:

```sh
pnpm dungeonbench benchmark --config experiments/smoke.json
pnpm dungeonbench benchmark --config experiments/pilot.json
pnpm dungeonbench benchmark --config experiments/baseline.json
pnpm dungeonbench report --experiment runs/experiments/baseline
```

The default output is `runs/experiments/<experiment-id>`. Use `--out <directory>` to choose another location. The first execution writes `manifest.json` with the frozen plan. Trial files under `trials/` use a stable case ID as the filename and a unique execution and conversation ID in the artifact. Each completed file is published atomically without overwriting existing files.

Run the same invocation again to resume interrupted work. The runner verifies the manifest and replay of each saved trial, including trials that ended in a provider error. On Ctrl+C or SIGTERM, it stops scheduling new trials and waits for active ones to save. A hard kill can leave `.lock` and temporary files. Verify the original PID has exited before removing the lock. Unsaved trials can be reattempted and may have already incurred provider charges.

Sequential execution is the default. Set `concurrency` to raise it before the first run. To set an estimated spending limit, give every model an `estimatedUsdPerRun` and set `estimatedSpendingLimitUsd`. Values are operator-supplied in USD. The scheduler reserves each estimate before dispatch, including in-flight trials, and counts saved trials on resume. It stops scheduling at the first case that would exceed the limit. This is a planning control. Billed prices and tokens can differ, and an interrupted request can still incur cost.

## Read the output

Report generation creates a new directory under `reports/` with `summary.json`, `summary.csv` and `report.md`. It never requests a model. Replay an individual trial with `pnpm dungeonbench replay <trial.json>`. Use the experiment's recorded engine and harness versions to reopen its snapshot.

The artifact and report mark trials from the direct CLI as `provider`. Library callers can label fixtures from a mock model or script as `mock` or `scripted`; these sources cannot be mixed into the same experiment. Keep artifacts private because replay requires seed information.

To trace a live experiment, set the project DSN and `SENTRY_TRACES_SAMPLE_RATE=1.0`. Filter by `dungeonbench.experiment_id` or use the trace and conversation IDs in your report. Local SDK tests verify correlation. Live provider access and remote AI Agents ingestion require manual verification. See [observability](observability.md).

## Matched harness experiments

See [harness optimization](harness-optimization.md) for the strategy variants and their dry-run commands. Saved Phase 4 runs can still be replayed and reported. To continue an interrupted Phase 4 experiment, use its original 0.3.0 harness and frozen manifest. The manifests in the current checkout use 0.4.0 for fresh runs and preserve baseline behavior.
