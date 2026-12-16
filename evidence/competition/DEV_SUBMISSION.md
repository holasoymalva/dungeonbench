---
title: 'Every Decision Costs Tokens: Tracing & Debugging a Dungeon-Playing AI Agent with Sentry'
published: false
description: 'How manual Sentry Agent Tracing exposed quadratic prompt growth in an autonomous dungeon-playing AI agent, how deterministic history compaction cut tokens by 31.6%, and the prompt-caching tradeoff telemetry revealed.'
tags: sentrychallenge, ai, observability, typescript
---

_This is a submission for the [DEV.to Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)._

## What I Built

**DungeonBench** is an open-source, deterministic benchmark and pixel-art replay observatory for tool-using AI agents.

The premise is simple: **trap an AI agent inside a dungeon where every decision costs tokens.**

- **Deterministic engine (`@dungeonbench/dungeon-engine` v0.2.0):** Pure TypeScript game rules with zero I/O, deterministic seeded trap placement, and a trusted reference solver kept strictly on the runner side.
- **Strict agent boundary:** The agent receives **six tools** (`look_around`, `move`, `inspect`, `pick_up`, `open_door`, `check_inventory`), limited health, an action budget, and a **30,000-token budget**. It only sees local observations and normalized tool feedback — never the full map, never the seed, and never hidden traps.
- **Static Replay Observatory (`apps/web`):** A zero-backend React 19 + Vite 8 + Phaser 3 isometric pixel-art web app with five views:
  1. **Replay Chamber:** Scrub through verified actions, inspect rejected tool calls, and toggle **Spectator view** vs. **Agent vision**.
  2. **Battle Arena:** Compare two or three runs side-by-side on the exact same dungeon layout and seed, synchronized by action or recorded elapsed time.
  3. **Leaderboard:** Sort verified provider runs by escape rate, median tokens, model latency, tool calls, and invalid actions.
  4. **Observability:** Inspect a local span waterfall, token growth, diagnostics, paired baseline-vs-optimized deltas, and configurable Sentry trace links.
  5. **Methodology:** Documents controlled variables, denominators, and experimental limits.

![Battle Arena comparing real baseline-v1 vs optimized-v1 gpt-4.1-mini runs on The Cinder Keep](https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/battle-arena.png)
_Real autonomous `gpt-4.1-mini` runs on The Cinder Keep (`fork-v1`, seed `baseline-a`) at action 18: `baseline-v1` (left) hits the 30,000-token budget (`30,020` tokens) and stops, while `optimized-v1` with `compactHistory` (right) is still running with `20,427` total tokens across all 24 turns._

---

## Demo

- **Live Static Web App (zero API keys required, bundles the 4 real `competition-fork-comparison` replays):** [https://holasoymalva.github.io/dungeonbench/](https://holasoymalva.github.io/dungeonbench/) (direct links: [Battle Arena](https://holasoymalva.github.io/dungeonbench/#arena) · [Leaderboard](https://holasoymalva.github.io/dungeonbench/#leaderboard) · [Observability](https://holasoymalva.github.io/dungeonbench/#observability))
- **90-Second Product Demo (YouTube):** `[BLOCKER: INSERT YOUTUBE VIDEO URL — upload evidence/competition/video/dungeonbench-demo-90s.mp4 after capturing authentic Sentry screenshots]`
- **Gameplay Preview:**

![DungeonBench isometric dungeon gameplay animation](https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/gameplay-demo.gif)

Judges can inspect the 4 real autonomous OpenAI replays directly in the browser with zero API keys — click **Battle Arena** (`/#arena`), **Leaderboard** (`/#leaderboard`), or **Observability** (`/#observability`), or load any CLI run JSON offline in **Replay Chamber**.

---

## Code

- **GitHub Repository:** [https://github.com/holasoymalva/dungeonbench](https://github.com/holasoymalva/dungeonbench)
- **Matched Experiment Manifest:** [`experiments/competition-fork-comparison.json`](https://github.com/holasoymalva/dungeonbench/blob/main/experiments/competition-fork-comparison.json)
- **Sanitized Public Catalog (4 verified real runs):** [`apps/web/public/data/catalog.json`](https://github.com/holasoymalva/dungeonbench/blob/main/apps/web/public/data/catalog.json)
- **Operator Benchmark Report:** [`evidence/competition/reports/report.md`](https://github.com/holasoymalva/dungeonbench/blob/main/evidence/competition/reports/report.md)

### Reproduce Locally

```sh
git clone https://github.com/holasoymalva/dungeonbench.git
cd dungeonbench
pnpm install --frozen-lockfile
pnpm build
pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json --dry-run
pnpm web
```

To re-run the live 4-trial OpenAI comparison with your own `OPENAI_API_KEY` and `SENTRY_DSN`:

```sh
SENTRY_ENVIRONMENT=dungeonbench-competition \
SENTRY_TRACES_SAMPLE_RATE=1.0 \
SENTRY_CAPTURE_PROMPTS=false \
SENTRY_CAPTURE_RESPONSES=false \
  pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json
pnpm dungeonbench report --experiment runs/experiments/competition-fork-comparison
```

_Credits:_ Isometric renderer built with [Phaser 3](https://phaser.io/), fonts [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans) & [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono) (SIL OFL), model adapter via [Vercel AI SDK](https://sdk.vercel.ai/), and agent telemetry via [Sentry Node SDK](https://docs.sentry.io/platforms/javascript/guides/node/) (`@sentry/node` 11.26.0).

---

## How I Traced My Agent with Sentry

Automatic AI SDK wrappers create a separate root agent span per `generateText` call and miss engine tool executions that happen outside the model SDK. Instead, DungeonBench implements **manual Sentry Agent Tracing** in [`packages/telemetry/src/index.ts`](https://github.com/holasoymalva/dungeonbench/blob/main/packages/telemetry/src/index.ts) with `defaultIntegrations: false` and `traceLifecycle: 'stream'`:

```text
invoke_agent DungeonBench                 (op: gen_ai.invoke_agent)
├── chat gpt-4.1-mini                     (op: gen_ai.chat)
├── execute_tool look_around              (op: gen_ai.execute_tool)
├── chat gpt-4.1-mini                     (op: gen_ai.chat)
├── execute_tool move                     (op: gen_ai.execute_tool)
└── ...
```

- **Sibling model and tool spans:** `gen_ai.chat` and `gen_ai.execute_tool` are siblings under `gen_ai.invoke_agent`, keeping engine execution time out of model latency.
- **Conversation correlation:** Each run's UUID is bound via `Sentry.withIsolationScope(() => Sentry.setConversationId(run.conversationId))` and `gen_ai.conversation.id`, correlating every turn in Sentry **Conversations** even with `SENTRY_CAPTURE_PROMPTS=false` and `SENTRY_CAPTURE_RESPONSES=false`.
- **Measured provider usage only:** Raw OpenAI Chat Completions usage (`prompt_tokens`, `completion_tokens`, `total_tokens`, `cached_tokens`) is attached to `gen_ai.usage.*` without fabricating unknown counts.
- **Safe failure classification & secret scrubbing:** API keys and DSNs are scrubbed. Game rule rejections (`invalid_action`, `invalid_tool`) mark `gen_ai.execute_tool` spans as failed while keeping `gen_ai.invoke_agent` intact as a valid game run. Provider HTTP errors emit only allowlisted status/error codes (`dungeonbench.provider_status`, `dungeonbench.provider_error`), never raw response bodies.
- **Compaction instrumentation:** Every model turn records `dungeonbench.baseline_prompt_bytes`, `dungeonbench.sent_prompt_bytes`, `dungeonbench.prompt_growth_bytes`, `dungeonbench.compaction_applied`, `dungeonbench.compaction_saved_bytes`, `dungeonbench.history_entries`, and `dungeonbench.compacted_entries`.

---

## What Went Wrong & What the Traces Revealed

### 1. Earlier Pilot Baseline (`pilot-v2`, `baseline-v1`)

In our earlier 6-trial pilot ([`docs/images/real-agent-replay.png`](https://github.com/holasoymalva/dungeonbench/blob/main/docs/images/real-agent-replay.png), [`docs/images/real-pilot-leaderboard.png`](https://github.com/holasoymalva/dungeonbench/blob/main/docs/images/real-pilot-leaderboard.png)), `openai/gpt-4.1-mini` escaped the simple corridor `easy` (_The Iron Passage_) in 11 actions and 11,946 tokens (`9.22 s`), but hit the 30,000-token budget on `fork-v1` (_The Cinder Keep_) without escaping (corroborated by the 22,454.5 median tokens across the two OpenAI pilot trials). Anthropic and Google failed with provider errors before taking any action, so continuation experiments were scoped exclusively to OpenAI. _(Historical note: an earlier `smoke-v2` run reportedly escaped `easy` in 8,463 tokens — trace `5fc60f0d40f2478dbcf36dd9a3b37c4c` — but raw artifacts from before device recovery are not in the repo and are treated as historical.)_

### 2. Root Cause in the Trace Waterfall

Inspecting the per-turn `gen_ai.chat` spans on `fork-v1` (`baseline-v1`, trace `f38fef89adbb4a0f98371fcb1374cd53`) immediately exposed the bug:

- Turn 1 sent **773 bytes** (**386 input tokens**).
- By Turn 18, the prompt had ballooned to **8,659 bytes** (**2,870 input tokens** — a **+7,886 byte / +2,484 token** growth in a single run!).
- Because `baseline-v1` serialized the entire `history` array (`JSON.stringify(history)`) on every turn, every past `Observation` (including full visible tile grids from 15 turns ago) was resent verbatim on every call. Cumulative input tokens grew quadratically, exhausting the 30,000-token budget at turn 18 (`30,020` tokens) and skipping the agent's final queued `move` action.

![DungeonBench Observability waterfall showing baseline quadratic prompt growth from 773 B to 8,659 B](https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/observability.png)

---

## What Changed in the Harness

In [`packages/agent-harness/src/strategy.ts`](https://github.com/holasoymalva/dungeonbench/blob/main/packages/agent-harness/src/strategy.ts), we added **deterministic history compaction** behind an explicit opt-in flag (`strategy: "optimized-v1"`, `flags: { compactHistory: true }`, CLI `--compact-history`):

- Keeps the latest observation in full (`latest`).
- Compacts all prior turns into a deduplicated `memory` object (`visited` coordinates, compact `"x,y:tile[:key][:trap|safe]"` `discovered` cells kept consistent with `latest`, and `lastKnownInventory`) plus a compact `priorSteps` log (`{ action, feedback, position, health }`).
- Preserves the trusted boundary completely (zero seed, zero unvisited map, zero hidden traps, zero solver access).

---

## Actual Matched Experimental Results

We ran the controlled 4-trial matched comparison ([`experiments/competition-fork-comparison.json`](https://github.com/holasoymalva/dungeonbench/blob/main/experiments/competition-fork-comparison.json)) on `openai/gpt-4.1-mini`, fixture `fork-v1`, seeds `baseline-a` and `baseline-f`, with identical budgets (`tokenBudget: 30,000`, `actionBudget: 40`, `maxModelTurns: 24`, `timeoutMs: 120,000`, `maxRetries: 0`). All 4 trials passed deterministic offline replay parity.

| Seed         | Variant                           | Termination        | Steps | Input Tokens | Output Tokens | Total Tokens | Cached Input | Duration (ms) | Model Calls | Tool Calls (Failed / Skipped) | Prompt Growth (B) | Compaction Saved (B) |
| :----------- | :-------------------------------- | :----------------- | ----: | -----------: | ------------: | -----------: | -----------: | ------------: | ----------: | :---------------------------- | ----------------: | -------------------: |
| `baseline-a` | `baseline-v1`                     | `token_budget`     |    18 |       29,770 |           250 |   **30,020** |       22,272 |        16,119 |          18 | 19 (0 / 1)                    |             7,886 |                    0 |
| `baseline-a` | `optimized-v1` (`compactHistory`) | `model_turn_limit` |    27 |       20,068 |           359 |   **20,427** |            0 |        17,179 |          24 | 27 (1 / 0)                    |             2,758 |          **105,411** |
| `baseline-f` | `baseline-v1`                     | `token_budget`     |    18 |       29,838 |           247 |   **30,085** |       18,688 |        11,973 |          18 | 19 (1 / 1)                    |             7,876 |                    0 |
| `baseline-f` | `optimized-v1` (`compactHistory`) | `model_turn_limit` |    27 |       20,363 |           342 |   **20,705** |            0 |        18,142 |          24 | 27 (1 / 0)                    |             2,729 |          **108,089** |

### Matched Pair Deltas (`n = 2` pairs, descriptive only)

- **Total tokens:** `30,052.5 → 20,566.0` (**-9,486.5 tokens, -31.57%**)
- **Input tokens:** `29,804.0 → 20,215.5` (**-9,588.5 tokens, -32.17%**)
- **Mean sent prompt size:** `4,801.08 B → 2,198.98 B` (**-54.20%**)
- **Prompt growth (turn 1 → last):** `7,881 B → 2,743.5 B` (**-65.19%**)
- **Input token growth (turn 1 → last):** `2,483 → 877.5` (**-64.66%**)
- **Model calls completed:** `18 → 24` (**+33.33%**, eliminating the `token_budget` stop on both seeds)
- **Tool calls executed:** `19 → 27` (**+42.11%**)
- **Mean per-call model latency:** `779.65 ms → 735.11 ms` (**-5.71%**)
- **Movement cycles:** `1.0 → 0.5` (**-50.0%**)
- **Escape rate:** `0% → 0%` (honest finding: neither variant escaped `fork-v1` within 24 model turns)

> **Important distinction — token reduction vs. provider billing:** The `-31.57%` reduction measures **total reported tokens**, not verified dollar savings on a provider invoice. OpenAI Chat Completions does not return per-call billed USD charges, and `baseline-v1` benefited from cached input tokens (`22,272` and `18,688`) whereas `optimized-v1` recorded `0` cached input tokens. Because cached input tokens are billed at a lower rate than uncached input tokens, lower total token counts do not automatically translate linearly into lower USD billing. No verified monetary savings or statistical significance are claimed from `n = 2` matched pairs.

![DungeonBench Leaderboard showing verified competition-fork-comparison results](https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/leaderboard.png)

---

## Sentry Screenshots & Trace References

> **`[BLOCKER: INSERT AUTHENTIC SENTRY SCREENSHOTS BEFORE PUBLISHING]`**
> Authentic Sentry dashboard captures are not yet in `docs/images/competition/sentry/` on `main`. Follow [`evidence/competition/SENTRY_CAPTURE_CHECKLIST.md`](https://github.com/holasoymalva/dungeonbench/blob/main/evidence/competition/SENTRY_CAPTURE_CHECKLIST.md) to capture redacted PNGs from the Sentry UI, commit them to `docs/images/competition/sentry/`, and replace these placeholders with their `raw.githubusercontent.com` image embeds:

1. **AI Agents Overview:** `[CAPTURE -> https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/sentry/sentry-ai-agents-overview.png]`
2. **Baseline Trace (`f38fef89adbb4a0f98371fcb1374cd53`):** `[CAPTURE -> https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/sentry/sentry-trace-baseline.png]`
3. **Optimized Trace (`b3bfaefcc4504debad8eb485343756de`):** `[CAPTURE -> https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/sentry/sentry-trace-optimized.png]`
4. **Conversations Timeline (`818e44fe-2768-4227-8862-cc0b699b6977`):** `[CAPTURE -> https://raw.githubusercontent.com/holasoymalva/dungeonbench/main/docs/images/competition/sentry/sentry-conversation-timeline.png]`

### Locally Recorded Trace & Conversation IDs (`environment: dungeonbench-competition`)

- `baseline-a` (`baseline-v1`): Trace `f38fef89adbb4a0f98371fcb1374cd53` · Conversation `dbeb8ad4-0e00-4573-b8bd-62193ab46465`
- `baseline-a` (`optimized-v1`): Trace `b3bfaefcc4504debad8eb485343756de` · Conversation `818e44fe-2768-4227-8862-cc0b699b6977`
- `baseline-f` (`baseline-v1`): Trace `902c29a82aad41e2b5f2eb2e94320696` · Conversation `b9a391f4-659e-48fa-b9c9-700b47f4392f`
- `baseline-f` (`optimized-v1`): Trace `2c2e10053bf848c7858f9d72123809a9` · Conversation `b828dee8-56b9-4d3f-916e-bc2e576c70c5`

---

## Bonus: Conversations, Failed Tools & Prompt Caching

Looking past top-level token totals, three concrete behaviors stood out directly from the recorded spans and usage metadata:

1. **Correlated Conversations without Transcript Leakage:** Every run binds its run UUID to `gen_ai.conversation.id` via `Sentry.setConversationId`, grouping all 18–24 `gen_ai.chat` turns and 19–27 `gen_ai.execute_tool` spans into one Sentry Conversation timeline even with `SENTRY_CAPTURE_PROMPTS=false` and `SENTRY_CAPTURE_RESPONSES=false`.
2. **Explicit Failed & Skipped Tool Classification:** Because every tool call is validated at the engine boundary before mutating state, expected game rule rejections (1 in `baseline-f` baseline, 1 in each optimized run) are marked `dungeonbench.outcome=invalid_action` with `dungeonbench.reason` on `gen_ai.execute_tool`, while calls queued after a token-budget breach (the turn 18 `move` in both `baseline-v1` runs) are explicitly recorded as `skipped` rather than silently dropped.
3. **The Prefix-Cache Tradeoff (`cachedInputTokens`):** Raw OpenAI usage telemetry revealed a subtle caching tradeoff:
   - `baseline-v1` hit OpenAI's automatic prompt cache heavily (**22,272** cached input tokens on `baseline-a`, **18,688** on `baseline-f`) because append-only JSON history kept the prompt prefix stable across turns.
   - `optimized-v1` (`compactHistory`) recorded **0 cached input tokens** on both runs because rebuilding the `memory` object at the start of the JSON payload mutated the prefix every turn.
   - Even with zero prefix caching, compaction still reduced total input tokens by **32.17%** and saved **105,411 B** (`baseline-a`) and **108,089 B** (`baseline-f`) across 23 compacted turns. Without raw per-turn provider usage in the traces, we would have missed that placing mutable memory at the _end_ of the prompt — or appending periodic compaction checkpoints — is the next engineering step to combine compaction savings with prefix-cache discounts (and to convert token reduction into clearer billing savings).

---

## Experimental Limitations

1. **Small sample size (`n = 2` matched pairs / 4 trials):** Descriptive engineering comparison on `fork-v1` only; no claim of statistical significance.
2. **Escape rate remained 0% on `fork-v1`:** Compaction solved the 30,000-token budget bottleneck (`token_budget → model_turn_limit`), showing that the next bottleneck is 24-turn spatial planning efficiency, not context bloat.
3. **Measured tokens vs. billed cost:** OpenAI Chat Completions reports measured token counts, not billed USD charges. Estimated list-rate cost for all 4 trials combined is ~$0.042 USD (standard uncached list rates, not an invoice), and actual billed differences between `baseline-v1` and `optimized-v1` depend on OpenAI's prompt-cache pricing. No verified monetary savings are claimed.
4. **Local flush vs. remote ingestion:** `Sentry batch flush: flushed` confirms client dispatch; remote dashboard ingestion must be verified directly in the Sentry UI.
