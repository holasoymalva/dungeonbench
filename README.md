# DungeonBench

**Every decision costs tokens.**

AI agents explore a deterministic dungeon with six tools, limited actions and a token budget. Watch a replay in the browser, or run a model from the CLI and inspect the decisions that led to its escape or failure.

![The Cinder Keep in the DungeonBench replay viewer, showing a scripted knight, a rejected door action and the replay timeline](docs/images/replay-chamber.png)

## Quick start

Use Node.js 22.13 or later and pnpm 11.5.0.

```sh
pnpm install --frozen-lockfile
pnpm web
```

Open the local URL printed by Vite. The viewer starts paused at action 9 of a scripted run through **The Cinder Keep**. Drag the timeline to the start, step backward to see the missing-key error, or select **Play**. **Run library** includes two escapes and an action-budget failure. **Spectator view** toggles the map to the cells the agent has observed so far.

**Load replay** reads a CLI run or benchmark trial JSON locally. The viewer checks its events and final result against the engine before displaying it. Run tokens and duration refer to the whole imported run. A dash marks missing usage. Scripts have no model measurements. Imported files stay in browser memory until replaced or the page is closed.

```sh
pnpm --filter @dungeonbench/web build
pnpm --filter @dungeonbench/web preview
```

Serve `apps/web/dist/` from a static host. The viewer bundles its fonts and artwork and requires no API keys or backend. Browser import limits are 4 MiB and 4,096 game events. Replay speed controls presentation time independently of provider latency.

For the terminal demo:

```sh
pnpm demo
```

The demo plays the easy fixture with seed `demo-v1`. It shows a wall collision, a locked door, key collection, and a successful escape in 12 actions.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

To exercise the production viewer with Playwright:

```sh
pnpm --filter @dungeonbench/web exec playwright install chromium
pnpm test:e2e
```

With an existing Google Chrome installation, use `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`.

## Workspace

| Location                  | Role                                                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `packages/dungeon-engine` | Pure game rules, fixed fixtures, observation types, and a reference solver under the `/solver` entry point |
| `packages/agent-harness`  | Provider-independent model loop, usage accounting, run records, and offline replay                         |
| `apps/cli`                | Scripted demo, autonomous runs, and replay                                                                 |
| `packages/telemetry`      | Optional Sentry Agent Tracing and Conversations integration                                                |
| `packages/benchmark`      | Experiment planning, scheduling, and reporting                                                             |
| `packages/shared`         | Reserved for shared contracts                                                                              |
| `apps/web`                | Static React replay viewer with a Phaser pixel-art renderer                                                |
| `apps/api`                | Reserved for future serving needs                                                                          |

See [architecture](docs/architecture.md), [benchmark design](docs/benchmark-design.md), and [engineering conventions](AGENTS.md).

## Autonomous gameplay

Set the relevant credential in the shell or copy `.env.example` to `.env`. Shell variables take precedence.

| Model prefix | Credential                     |
| ------------ | ------------------------------ |
| `openai/`    | `OPENAI_API_KEY`               |
| `anthropic/` | `ANTHROPIC_API_KEY`            |
| `google/`    | `GOOGLE_GENERATIVE_AI_API_KEY` |

Use a tool-capable model available to your account. The example uses [GPT-4.1 mini](https://platform.openai.com/docs/models/gpt-4.1-mini).

```sh
pnpm install
pnpm build
pnpm dungeonbench run --model openai/gpt-4.1-mini --fixture easy --seed demo-v1 --out runs/easy.json
pnpm dungeonbench replay runs/easy.json
```

The run sends the starting observation, then asks the model to choose tools until the game or an execution limit ends. The CLI prints the outcome and the JSON path. A run that ends through a limit or provider failure is saved with its termination reason. The command exits with status 1 for an unsuccessful run. Without `--out`, the file goes to `runs/<run-id>.json`. Output files are created without overwriting previous runs.

| Flag                | Default | What it limits                              |
| ------------------- | ------: | ------------------------------------------- |
| `--max-model-turns` |      24 | Model requests started                      |
| `--token-budget`    |  30,000 | Cumulative measured input and output tokens |
| `--timeout-ms`      | 120,000 | Elapsed time for the full harness run       |

Replay takes the recorded actions and runs them against the recorded fixture, seed, and engine version. It checks the regenerated events and final result against the record and makes zero model calls.

## Benchmark experiments

Preview the frozen work before making provider requests.

```sh
pnpm build
pnpm dungeonbench benchmark --config experiments/baseline.json --dry-run
```

With credentials configured, run the smaller `experiments/smoke.json` first. Running the same command again resumes saved work. Generate a report with `pnpm dungeonbench report --experiment runs/experiments/smoke`. See [experiment setup](docs/experiments.md) and [benchmark methodology](docs/benchmark-methodology.md).

## Harness experiments

`baseline-v1` is the default and preserves the original gameplay prompt. Phase 5 adds matched strategy trials and two experimental budget cues. See [harness optimization](docs/harness-optimization.md) for the evidence status and comparison protocol.

```sh
pnpm dungeonbench benchmark --config experiments/optimization-pilot.json --dry-run
```

## Sentry Agent Tracing

Set `SENTRY_DSN` and `SENTRY_TRACES_SAMPLE_RATE=1.0` to trace a controlled run. The CLI prints the same trace and conversation IDs saved in the run file. Tracing is optional, and conversation content capture is off by default. See [observability setup and verification](docs/observability.md).

## Model boundary

The model sees the six dungeon tools, local observations, and normalized action feedback. The engine state, map, seed, fixture layout, solver, runner metadata, and undiscovered traps stay on the runner side. The CLI stores run JSON in a local artifact that includes the seed and ordered game events. Treat it as trusted data. Provider credentials are used for authentication. They stay out of prompts, artifacts, and telemetry.

## Known limitations

- Replay is deterministic for a recorded action sequence and engine version. Real model choices can vary between runs.
- Token accounting uses reported counts. Any aggregate that includes an unknown count is JSON `null`. The provider reports input usage after a request, so one request can reach or exceed the total budget. The harness caps requested output, then stops before applying tool calls from a response that reaches the budget or has an unknown total.
- The three direct adapters record cost as `null` when their endpoints report usage without a per-response price. DungeonBench makes no cost estimates in its artifacts. Sentry can calculate separate dashboard estimates from reported usage.
- The model receives the accumulated observations and normalized feedback at each turn, so input usage grows over a run. All six tools share the engine's action budget. Calls in one response are processed in order, with any calls after game termination recorded as skipped.
