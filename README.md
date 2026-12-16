<div align="center">
  <img src="./apps/web/public/keep.svg" width="48" height="48" alt="">
  <h1>DungeonBench</h1>
  <p><strong>Every decision costs tokens.</strong></p>
  <p>Same dungeon. Same limits. Different agents.<br>Watch AI agents explore, make mistakes, and spend their way to an escape.</p>
  <p>
    <a href="https://holasoymalva.github.io/dungeonbench/">Live demo</a> ·
    <a href="#quick-start">Play a replay</a> ·
    <a href="#the-application">Explore the app</a> ·
    <a href="#run-a-model">Run a model</a> ·
    <a href="#benchmark-and-evidence">Inspect the evidence</a> ·
    <a href="#license">MIT</a>
  </p>
</div>

[![Replay Chamber showing a real OpenAI agent escaping The Iron Passage in 11 actions](docs/images/real-agent-replay.png)](docs/images/real-agent-replay.png)

<p align="center"><em>The Iron Passage · real OpenAI pilot run · victory in 11 actions · trace ID blurred in this screenshot</em></p>

DungeonBench is a reproducible benchmark for tool-using AI agents. A deterministic dungeon sets the rules. Agents get six tools, limited health and actions, and a token budget. Replay Chamber lets you inspect how those constraints shaped each run.

## Quick start

Use Node.js 22.13 or later and pnpm 11.5.0.

```sh
git clone https://github.com/holasoymalva/dungeonbench.git
cd dungeonbench
pnpm install --frozen-lockfile
pnpm web
```

Open the URL printed by Vite. The app starts paused in **The Cinder Keep**. Step back once to see why `open_door(east)` failed, then switch to **Agent vision** to see what the knight had discovered. Open **Run library** for three more scripted recordings. The bundled replays need zero API keys.

Prefer the terminal? Run `pnpm demo` for the scripted Easy escape in 12 actions.

## The application

The app runs locally with no backend. These screens show both the real pilot above and bundled scripted recordings. The scripted runs are visual demos and are excluded from provider rankings.

<table>
  <tr>
    <th align="left" width="78%">Battle Arena</th>
    <th align="left" width="22%">Replay on mobile</th>
  </tr>
  <tr>
    <td valign="top"><a href="./docs/images/battle-arena.png"><img src="./docs/images/battle-arena.png" alt="Battle Arena comparing two scripted knights on the same dungeon at action 12"></a></td>
    <td valign="top"><a href="./docs/images/replay-mobile.png"><img src="./docs/images/replay-mobile.png" alt="Mobile Replay Chamber with dungeon, playback controls and event stream"></a></td>
  </tr>
</table>

| View                                             | What you can inspect                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| [Replay Chamber](docs/images/replay-chamber.png) | Scrub through doors, keys, traps, health and rejected actions. Load a CLI run JSON to verify and replay it locally.      |
| [Battle Arena](docs/images/battle-arena.png)     | Compare up to three compatible recordings on one timeline, aligned by action or by recorded elapsed time when available. |
| [Leaderboard](docs/images/leaderboard.png)       | Sort a completed provider cohort by escape rate, tokens, latency, tool calls or errors.                                  |
| [Observability](docs/images/observability.png)   | Read a local trace waterfall, token usage, failure patterns and paired deltas. Follow configured Sentry trace links.     |
| [Methodology](docs/images/methodology.png)       | Inspect the evaluation rules, controlled variables and limits of each comparison.                                        |

<details>
<summary>See the Leaderboard, Observability and Methodology screens</summary>

| Leaderboard                                                                                                                      | Observability                                                                                                                                | Methodology                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [![Leaderboard before any verified provider results have been loaded](docs/images/leaderboard.png)](docs/images/leaderboard.png) | [![Observability view before traces and matched comparisons have been loaded](docs/images/observability.png)](docs/images/observability.png) | [![Methodology view outlining the four evaluation steps](docs/images/methodology.png)](docs/images/methodology.png) |

</details>

The gallery screenshots use bundled scripts and show the empty evidence states for provider rankings and traces. Provider data appears when you load a validated catalog. See the [frontend guide](docs/frontend.md) and [public replay format](docs/public-replays.md).

## Run a model

Copy [`.env.example`](.env.example) to `.env` or set the relevant credential in your shell. Shell variables take precedence.

| Model prefix | Credential                     |
| ------------ | ------------------------------ |
| `openai/`    | `OPENAI_API_KEY`               |
| `anthropic/` | `ANTHROPIC_API_KEY`            |
| `google/`    | `GOOGLE_GENERATIVE_AI_API_KEY` |

Build once, run a tool-capable model available to your account, and replay the resulting artifact.

```sh
pnpm build
pnpm dungeonbench run --model openai/gpt-4.1-mini --fixture easy --seed demo-v1 --out runs/easy.json
pnpm dungeonbench replay runs/easy.json
```

The run saves a JSON artifact even if the agent loses or hits a limit. An unsuccessful run exits with status `1`. Without `--out`, the file goes to `runs/<run-id>.json`. To inspect it visually, open **Load replay** in Replay Chamber. Replay checks the stored events and final result against the reconstructed game and makes zero model calls.

<details>
<summary>Run limits and artifact handling</summary>

| Flag                | Default | What it limits                              |
| ------------------- | ------: | ------------------------------------------- |
| `--max-model-turns` |      24 | Model requests started                      |
| `--token-budget`    |  30,000 | Cumulative measured input and output tokens |
| `--timeout-ms`      | 120,000 | Elapsed harness time in milliseconds        |

The agent receives local observations and normalized tool feedback. Full game state, hidden traps, seeds and the solver stay on the runner side. Treat raw run records as private. The browser verifies each import in memory and accepts individual replay files up to 4 MiB and 4,096 game events.

</details>

## Benchmark and evidence

Start with a dry run to inspect the frozen cases and model-call ceiling. Dry runs need zero credentials.

```sh
pnpm build
pnpm dungeonbench benchmark --config experiments/smoke-v2.json --dry-run
pnpm dungeonbench benchmark --config experiments/pilot-v2-openai.json --dry-run
pnpm dungeonbench benchmark --config experiments/optimization-pilot.json --dry-run
```

With provider credentials and approval for paid execution, start with the versioned smoke manifest. After saving its trials, generate an operator report and a sanitized catalog for the browser. The original manifests remain available as historical configurations.

```sh
pnpm dungeonbench benchmark --config experiments/smoke-v2.json
pnpm dungeonbench report --experiment runs/experiments/smoke-v2
pnpm dungeonbench export --experiment runs/experiments/smoke-v2 --out runs/public-smoke-v2.json
```

Use **Load catalog** in the app to inspect the export. Re-running the benchmark command resumes the saved experiment. Matched comparisons hold the fixture, seed, budgets and repetition constant. `baseline-v1` preserves the original prompt. `optimized-v1` exposes experimental budget cues whose effects remain unmeasured in this repository. [Reproduction guide](docs/experiments.md) · [Benchmark methodology](docs/benchmark-methodology.md) · [Harness experiments](docs/harness-optimization.md)

### A real pilot, with its limits visible

[![Leaderboard for the six recorded pilot trials, showing one OpenAI escape, one other stop, and four provider errors](docs/images/real-pilot-leaderboard.png)](docs/images/real-pilot-leaderboard.png)

The first six-trial pilot used the [versioned pilot-v2 manifest](experiments/pilot-v2.json). OpenAI escaped Easy and stopped on Fork after reaching its token budget. Anthropic and Google each returned a provider error before taking an action; their 0% rows **do not measure dungeon-solving ability**. The screenshot shows those failures explicitly. The raw trials and Sentry exports remain private under ignored `runs/`; the image is an actual local app capture, not a mock ranking. Six trials cannot establish a reliable model ranking.

Later runs use [pilot-v2-openai](experiments/pilot-v2-openai.json) and [competition-fork-comparison](experiments/competition-fork-comparison.json). They run OpenAI exclusively; Anthropic and Google are not part of that continuation.

### Matched context-compaction experiment (`competition-fork-comparison`)

[![Battle Arena comparing real baseline-v1 vs optimized-v1 gpt-4.1-mini runs on The Cinder Keep](docs/images/competition/battle-arena.png)](docs/images/competition/battle-arena.png)

A controlled 4-trial matched comparison on `fork-v1` (_The Cinder Keep_, seeds `baseline-a` and `baseline-f`, `openai/gpt-4.1-mini`, 30,000-token budget, 24 model turns) compared `baseline-v1` against `optimized-v1` with deterministic history compaction (`compactHistory: true`). All four trials passed deterministic offline replay parity and are bundled in [`apps/web/public/data/catalog.json`](apps/web/public/data/catalog.json):

- **Total tokens:** `30,052.5` (baseline mean) → `20,566.0` (optimized mean) — **-31.6%** (`-9,486.5` tokens)
- **Prompt growth (turn 1 → last):** `7,881 B` → `2,743.5 B` — **-65.2%** (saving `105,411 B` and `108,089 B` across 23 compacted turns per run)
- **Termination shift:** Both `baseline-v1` trials hit `token_budget` at turn 18; both `compactHistory` trials completed all `24` turns (`+33.3%` model calls, `+42.1%` tool calls) and stopped at `model_turn_limit` with ~9,400 tokens remaining.
- **Honest tradeoff & caveat:** Neither variant escaped `fork-v1` within 24 turns (`0% → 0%`), and rebuilding the compacted `memory` prefix reduced OpenAI cached input tokens from `22,272` / `18,688` to `0`. With `n = 2` matched pairs, results are descriptive. See [evidence/competition/EVIDENCE_REPORT.md](evidence/competition/EVIDENCE_REPORT.md) and [evidence/competition/DEV_SUBMISSION.md](evidence/competition/DEV_SUBMISSION.md).

The earlier [smoke-v2 manifest](experiments/smoke-v2.json) produced a separate historical OpenAI escape. [Benchmark methodology](docs/benchmark-methodology.md) · [Competition evidence](evidence/competition/README.md)

## Sentry Agent Tracing

Configure `SENTRY_DSN` and `SENTRY_TRACES_SAMPLE_RATE=1.0` for a controlled run. The CLI instruments model and tool calls, associates them with a conversation, and records available trace IDs. Conversation content capture is opt-in. The Observability tab visualizes recorded timings locally, with links to Sentry when configured. [Instrumentation and remote verification](docs/observability.md)

## Development

| Workspace                 | Role                                                                      |
| ------------------------- | ------------------------------------------------------------------------- |
| `apps/web`                | Static React application with the isometric Phaser renderer               |
| `apps/cli`                | Autonomous runs, offline replay, benchmark execution and exports          |
| `packages/dungeon-engine` | Deterministic game rules, fixtures, observations and the reference solver |
| `packages/agent-harness`  | Model loop, strategies, budget accounting and replay verification         |
| `packages/benchmark`      | Experiment planning, scheduling, reports and public exports               |
| `packages/telemetry`      | Sentry Agent Tracing and Conversations integration                        |

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
pnpm --filter @dungeonbench/web exec playwright install chromium
pnpm test:e2e
```

`pnpm build` writes the static app to `apps/web/dist/`. Preview the build with `pnpm --filter @dungeonbench/web preview`. [Deployment guide](docs/deployment.md) · [Architecture](docs/architecture.md) · [Engineering conventions](AGENTS.md)

<details>
<summary>Known limitations</summary>

- Model decisions can vary between runs. Replay reproduces the game transitions from a recorded action sequence and engine version.
- The provider reports measured usage after each request. A request may reach or exceed the token limit before the harness can stop the run. Unknown counts stay unknown.
- Provider costs appear only when supplied by the provider. Sentry dashboard estimates are separate.
- Older recordings may contain durations without start offsets. Their waterfall shows execution order and duration. Arena syncs those runs by action.
- Repeated layouts and small cohorts limit conclusions. Report escape gains and losses alongside changes in tokens and latency.

</details>

## License

DungeonBench is available under the [MIT License](LICENSE). Font and dependency attributions are documented in the [frontend guide](docs/frontend.md#artwork-and-licenses).
