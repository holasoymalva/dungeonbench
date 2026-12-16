# DungeonBench — Competition Readiness Audit & Handoff Report

**Audit Date:** 2026-12-16
**Submission Target:** [DEV.to Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)
**Submission Deadline:** December 27, 2026 at 11:59 p.m. PST (11 days remaining)
**Repository:** `/Users/malva/Documents/dungeonbench` (`https://github.com/holasoymalva/dungeonbench`)

---

## 1. Executive Summary

**Bottom Line:** The DungeonBench codebase is **engineering-complete, architecturally sound, and passes all static checks, 82 unit tests, production build, site verification, and all 10 experiment manifest dry runs**. However, **it is NOT ready to submit today** because the local `runs/` directory (containing the real autonomous agent trials and reports from `smoke-v2` and `pilot-v2`) was lost in the laptop theft and is gitignored.

**Can it be submitted competitively without further feature development?**

- **Feature development:** **YES — zero new product features are needed.** The deterministic engine, OpenAI harness, manual Sentry Agent Tracing (`@sentry/node` 11.26.0), deterministic history compaction (`compactHistory`), matched benchmark runner, sanitized public exporter, and 5-view isometric Phaser/React static web app are all implemented and unit-tested.
- **Evidence, deployment, and submission assets:** **NO — cannot submit as-is.** You must:
  1. Commit the verified uncommitted optimization/error-sanitization work (after reviewing the diff).
  2. Install Playwright's Chromium binary locally so `pnpm test:e2e` passes (currently 6/6 fail due to missing browser executable on the recovered Mac).
  3. Execute the low-cost OpenAI matched comparison experiment (`experiments/competition-fork-comparison.json`, 4 trials, estimated ~\$0.08 USD) with live Sentry Agent Tracing enabled (`SENTRY_TRACES_SAMPLE_RATE=1.0`), plus optionally re-run `experiments/pilot-v2-openai.json` (2 trials, ~\$0.04 USD) so real autonomous JSON artifacts exist on disk for public catalog export.
  4. Export the validated public catalog (`apps/web/public/data/catalog.json` currently has `runs: []`) and deploy the static site (`apps/web/dist/`).
  5. Capture real Sentry dashboard screenshots (AI Agents Overview, Models, Tools, AI Spans, Conversations) from the Sentry web UI for the executed traces.
  6. Record a ~90-second demo video and write the DEV.to article from `evidence/phase-8/dev-article-outline.md`.

---

## 2. Current Git Revision and Working Tree Status

- **Branch:** `main`, tracking `origin/main` (up to date with remote)
- **HEAD Commit:** `18a888aec2b953f88301c6beead78b2ca86bdfeb` (`pilot-8.2`, committed 2026-12-11 by Leon Martin)
- **Recent History:**
  - `18a888a` `pilot-8.2` — Added `smoke-v2.json`, `pilot-v2.json`, `real-agent-replay.png`, `real-pilot-leaderboard.png`, and web/public schema updates.
  - `8124211` `fase 8` — Static site release verifier (`verify-site.mjs`), Vite Open Graph/license bundling, E2E expansion, Phase 8 evidence packet & DEV outline.
  - `301d61f` `step 7` — Comparison, reporting, and observability in `apps/web`.
  - `2175f7d` `Add static pixel-art dungeon replay viewer`
  - `98b2c69` `Add matched harness optimization experiments`
  - `13691d1` `Add benchmark runner and baseline experiment plans`
  - `e6fd96e` `Add Sentry Agent Tracing for DungeonBench`

### Uncommitted Working Tree Changes (14 modified, 4 untracked; +550/-26 lines)

**Modified tracked files (unstaged):**

- `.gitignore`, `.prettierignore` — Ignore `.pnpm-store/`.
- `README.md`, `docs/experiments.md` — Document OpenAI-only continuation (`pilot-v2-openai.json`) and sanitized provider error recording.
- `apps/cli/src/main.ts` — Add `--compact-history` CLI flag wired into `harnessStrategySchema`.
- `packages/agent-harness/src/strategy.ts` (+188/-...) — Implement deterministic context compaction (`compactHistory` flag) with structured `memory` (`visited`, `discovered`, `lastKnownInventory`) + `priorSteps` + `latest`.
- `packages/agent-harness/src/run.ts` — Integrate `compactHistory` metrics (`promptGrowthBytes`, `compactionApplied`, `compactionSavedBytes`, `historyEntries`, `compactedEntries`, `totalCompactionSavedBytes`, `compactedTurns`) and `sanitizeProviderFailure` on `APICallError`.
- `packages/agent-harness/src/index.ts` — Export `sanitizeProviderFailure`.
- `packages/agent-harness/src/strategy.test.ts`, `run.test.ts`, `observability.test.ts` — Add comprehensive unit tests for compaction, sanitized provider errors, and Sentry span compaction attributes.
- `packages/benchmark/src/public.ts` — Allow optional `compactHistory: z.boolean().optional()` in `publicReplay` schema.
- `packages/telemetry/src/contracts.ts`, `packages/telemetry/src/index.ts` — Add `TraceModelContext` and Sentry span attributes for prompt growth, compaction savings, and `dungeonbench.provider_error`.

**Untracked files:**

- `experiments/competition-fork-comparison.json` — 4-trial OpenAI `gpt-4.1-mini` matched comparison (`baseline-v1` vs `optimized-v1` with `compactHistory: true`) on `fork-v1` (`baseline-a`, `baseline-f`), with `estimatedSpendingLimitUsd: 0.1`.
- `experiments/pilot-v2-openai.json` — 2-trial OpenAI-only continuation (`easy`, `fork-v1`, seed `baseline-a`).
- `packages/agent-harness/src/provider-error.ts` — Allowlisted HTTP status & error code sanitizer (prevents raw provider error text leakage).
- `packages/agent-harness/src/provider-error.test.ts` — Unit tests for `sanitizeProviderFailure`.

**Local environment status (`.env`):**

- Present at repo root (gitignored). Verified variable names only (no secrets read): `OPENAI_API_KEY`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`, `SENTRY_CAPTURE_PROMPTS`, `SENTRY_CAPTURE_RESPONSES` are all **SET**.
- `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, and `SENTRY_AUTH_TOKEN` are **NOT SET**.
- `runs/` directory: **DOES NOT EXIST** on disk.

---

## 3. Actual Implementation Status

| Subsystem                                                        | Status                                                      | Details & Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :--------------------------------------------------------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dungeon Engine** (`packages/dungeon-engine` v0.2.0)            | **Complete**                                                | Pure deterministic TypeScript engine with 6 tools (`look_around`, `move`, `inspect`, `pick_up`, `open_door`, `check_inventory`), fixtures (`easy`, `medium`, `hard`, `fork-v1`, `gallery-v1`), seeded traps, and trusted reference solver (`src/solver.ts`). 23/23 tests pass.                                                                                                                                                                                                                                                                      |
| **OpenAI Integration** (`apps/cli/src/providers.ts`)             | **Complete**                                                | Uses Vercel AI SDK `7.1.4` + `@ai-sdk/openai` `^4.0.133` (Chat Completions via `.chat(modelId)`). Reads raw `prompt_tokens`, `completion_tokens`, `total_tokens`, `cached_tokens`, `reasoning_tokens`. Exact model IDs passed with no substitution.                                                                                                                                                                                                                                                                                                 |
| **Anthropic & Google Removal**                                   | **Removed from active experiments; adapters retained**      | **Active manifests** (`smoke-v2.json`, `pilot-v2-openai.json`, `competition-fork-comparison.json`) are **OpenAI-only**. `README.md` and `docs/experiments.md` explicitly state Anthropic and Google stay out of the continuation. `@ai-sdk/anthropic` (`4.0.119`) and `@ai-sdk/google` (`4.0.138`) remain in `apps/cli/src/providers.ts` and historical manifests (`pilot.json`, `pilot-v2.json`, `baseline.json`) so old manifests remain valid; do not restore them to active runs.                                                               |
| **Agent Harness & Strategies** (`packages/agent-harness` v0.4.0) | **Complete (uncommitted compaction)**                       | `baseline-v1` (strictly rejects flags, sends full JSON history) and `optimized-v1` (`showRemainingModelTurns`, `showRemainingMeasuredTokens`, and newly added `compactHistory`). Full run-limit enforcement (`maxModelTurns`, `tokenBudget`, `timeoutMs`, `actionBudget`), diagnostics, and sanitized provider failure codes (`provider-error.ts`).                                                                                                                                                                                                 |
| **Context Compaction** (`compactHistory`)                        | **Implemented & unit-tested; NOT experimentally validated** | Implemented in `packages/agent-harness/src/strategy.ts` (lines 87–209), wired into `run.ts`, CLI `--compact-history`, `public.ts`, and Sentry spans. Unit-tested in `strategy.test.ts`, `run.test.ts`, `observability.test.ts`. **Zero live provider runs have been executed with `compactHistory: true`.**                                                                                                                                                                                                                                         |
| **Sentry Instrumentation** (`packages/telemetry`)                | **Complete**                                                | Manual instrumentation via `@sentry/node` `11.26.0` with `defaultIntegrations: false` and `traceLifecycle: 'stream'`. Emits `gen_ai.invoke_agent` -> sibling `gen_ai.chat` & `gen_ai.execute_tool` spans, sets `Sentry.setConversationId(run.conversationId)` in an isolation scope, scrubs API keys/DSN, and attaches `dungeonbench.*` attributes including compaction metrics (`compaction_applied`, `compaction_saved_bytes`, `prompt_growth_bytes`, `input_token_growth`, `total_compaction_saved_bytes`, `compacted_turns`, `provider_error`). |
| **Benchmark Runner & Public Export** (`packages/benchmark`)      | **Complete**                                                | Manifest validation (`manifest.ts`), atomic trial persistence & resume (`runner.ts`), spending-limit reservation, paired comparison reports (`comparisons.ts`, `report.ts`), and sanitized public export (`export.ts` — replaces private seeds with equivalent `public-N` seeds, verifies deterministic replay, optional `--include-trace`). 22/22 tests pass.                                                                                                                                                                                      |
| **Static Web Viewer** (`apps/web`)                               | **Complete**                                                | React 19.2 + Vite 8.4.2 + Phaser 3.90.0 isometric pixel-art renderer. Five hash-routed views: **Replay Chamber** (spectator/agent vision toggle, scrubber, speed, expanded modal, offline local run JSON import), **Battle Arena** (2–3 synchronized replays by action or elapsed time), **Leaderboard** (sortable provider stats), **Observability** (local span waterfall, diagnostics, configurable HTTPS Sentry URL template with `{traceId}`), and **Methodology**.                                                                            |
| **Placeholder Workspaces** (`apps/api`, `packages/shared`)       | **Empty stubs**                                             | Only contain minimal `package.json` files; unused in the static architecture.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

---

## 4. Architecture and Important Source Paths

```text
dungeonbench/
├── apps/
│   ├── cli/src/
│   │   ├── main.ts                 # CLI entry: run, replay, benchmark, report, export (--include-trace, --compact-history)
│   │   ├── providers.ts            # OpenAI / Anthropic / Google AI SDK adapters & raw token usage readers
│   │   └── demo.ts                 # Scripted terminal demo (`pnpm demo`)
│   └── web/
│       ├── vite.config.ts          # Relative base ('./'), LICENSE & dependency license bundling, DUNGEONBENCH_SITE_URL OG tags
│       ├── scripts/verify-site.mjs # Release allowlist, credential leak check, license parity, catalog replay verification
│       ├── e2e/replay.spec.ts      # 6 Playwright E2E tests (replay, offline import, mobile, arena, waterfall, leaderboard)
│       ├── public/data/catalog.json # Shipped public catalog (currently empty: `runs: []`)
│       └── src/
│           ├── App.tsx, Shell.tsx, Dungeon.tsx, Arena.tsx, Leaderboard.tsx, Observability.tsx, Methodology.tsx
│           ├── art/{dungeon.ts,sprites.ts}  # Original isometric pixel-art tiles & sprites
│           └── demos/{easy,fork-v1,fork-alternate,gallery-v1}.json  # 4 bundled scripted demonstrations
├── packages/
│   ├── dungeon-engine/src/         # engine.ts, fixtures.ts, solver.ts, types.ts (v0.2.0)
│   ├── agent-harness/src/          # run.ts, strategy.ts, tools.ts, diagnostics.ts, replay.ts, provider-error.ts (v0.4.0)
│   ├── benchmark/src/              # manifest.ts, runner.ts, report.ts, comparisons.ts, export.ts, public.ts
│   └── telemetry/src/              # contracts.ts, index.ts (Sentry Node SDK 11.26.0 manual Agent Tracing)
├── experiments/                    # 10 JSON experiment manifests (see Section 5)
├── docs/                           # architecture, benchmark-design, benchmark-methodology, challenge-evidence,
│                                   # deployment, experiments, frontend, harness-optimization, observability, public-replays
├── docs/images/                    # 8 PNG screenshots (6 scripted/empty-state + 2 real pilot captures)
└── evidence/                       # phase-7/README.md, phase-8/README.md, phase-8/dev-article-outline.md
```

---

## 5. Test and Build Results

All verification commands were executed on 2026-12-16 against the current working tree (no code modified during audit):

| Command             | Result         | Details                                                                                                                                                                                                                                                                                              |
| :------------------ | :------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`    | **PASS**       | `tsc --noEmit` exited with code 0.                                                                                                                                                                                                                                                                   |
| `pnpm lint`         | **PASS**       | `eslint .` exited with code 0.                                                                                                                                                                                                                                                                       |
| `pnpm format:check` | **PASS**       | `prettier --check .` — all matched files conform.                                                                                                                                                                                                                                                    |
| `pnpm test`         | **PASS**       | Vitest v4.1.12: **8 test files passed, 82/82 tests passed** (754 ms). _(Note: expected stderr warnings from `observability.test.ts` calling `Sentry.init()` multiple times across test cases.)_                                                                                                      |
| `pnpm build`        | **PASS**       | All 5 TS packages built; Vite built `apps/web/dist/` in 350 ms. _(Non-blocking warning: `phaser` chunk is 1,194.26 kB raw / 318.35 kB gzip.)_                                                                                                                                                        |
| `pnpm verify:site`  | **PASS**       | `Verified 20 static files and 0 catalog replays.`                                                                                                                                                                                                                                                    |
| `pnpm demo`         | **PASS**       | Scripted Easy (`demo-v1`) completed: `Result: won \| steps: 12/16 \| health: 3`.                                                                                                                                                                                                                     |
| `pnpm test:e2e`     | **FAIL (6/6)** | **Environment issue on recovered Mac:** `browserType.launch: Executable doesn't exist at /Users/malva/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell`. Fix: run `pnpm --filter @dungeonbench/web exec playwright install chromium`. |

### Experiment Manifest Dry Runs (10/10 PASS — zero API calls made)

| Manifest                                                             | Status   | Providers / Models                                                          | Trials |        Distinct Layouts | Max Requests |                  Est. USD |
| :------------------------------------------------------------------- | :------- | :-------------------------------------------------------------------------- | -----: | ----------------------: | -----------: | ------------------------: |
| `experiments/competition-fork-comparison.json` _(active, untracked)_ | **PASS** | `openai/gpt-4.1-mini` (`baseline` vs `optimized` w/ `compactHistory: true`) |      4 | 2 (`fork-v1` × 2 seeds) |           96 | `$0.0768` (limit `$0.10`) |
| `experiments/pilot-v2-openai.json` _(active, untracked)_             | **PASS** | `openai/gpt-4.1-mini`                                                       |      2 |   2 (`easy`, `fork-v1`) |           48 |                    `null` |
| `experiments/smoke-v2.json`                                          | **PASS** | `openai/gpt-4.1-mini`                                                       |      1 |              1 (`easy`) |           24 |                    `null` |
| `experiments/smoke.json`                                             | **PASS** | `openai/gpt-4.1-mini-2025-04-14`                                            |      1 |              1 (`easy`) |           24 |                    `null` |
| `experiments/pilot-v2.json` _(historical)_                           | **PASS** | OpenAI + Anthropic + Google                                                 |      6 |                       2 |          144 |                    `null` |
| `experiments/pilot.json` _(historical)_                              | **PASS** | OpenAI + Anthropic + Google                                                 |      6 |                       2 |          144 |                    `null` |
| `experiments/baseline.json` _(historical)_                           | **PASS** | OpenAI + Anthropic + Google                                                 |     36 |                       6 |          864 |                    `null` |
| `experiments/optimization-pilot.json`                                | **PASS** | `openai/gpt-5.4-mini-2026-03-17`                                            |      2 |                       1 |           24 |                    `null` |
| `experiments/optimization-comparison.json`                           | **PASS** | `gpt-5.4-mini-2026-03-17` + `gpt-5.4-2026-03-05`                            |     32 |                       4 |          768 |                    `null` |
| `experiments/ablation.json`                                          | **PASS** | `openai/gpt-5.4-mini-2026-03-17`                                            |      8 |                       2 |          128 |                    `null` |

---

## 6. Verified Experimental Results

### A. Independently Verified from Checked-in Artifacts

1. **Real OpenAI Easy Pilot (`pilot-v2`, `openai/gpt-4.1-mini`, `baseline-v1`, fixture `easy` / "The Iron Passage")**
   - **Source:** `docs/images/real-agent-replay.png` (committed in `18a888a`).
   - **Verified Metrics:** Status = **Escaped (`victory`)**, Run tokens = **11,946 / 30,000**, Model calls = **11**, Action budget = **11 / 40**, Health = **3/3**, Run duration = **9.22 s**, Engine = `v0.2.0`, Trace ID = present but intentionally blurred in screenshot.
2. **Real 6-Trial Pilot Leaderboard (`pilot-v2`, engine `0.2.0`, harness `0.4.0`)**
   - **Source:** `docs/images/real-pilot-leaderboard.png` (committed in `18a888a`) and `README.md` lines 126–128.
   - **Verified Metrics:**
     - `openai/gpt-4.1-mini` (`baseline-v1`): **50% escape rate** (1 victory, `1 other stop`), `Samples: 2`, **Median tokens: 22,454.5** (`2 measured`), **Median latency: 791.64 ms** (per model call), **Median tool calls: 19**, **Invalid actions: 1**, Median cost: `—`.
     - `anthropic/claude-haiku-5-5` (`baseline-v1`): `0%` (`2 provider errors`), `Samples: 2`, `0 measured` tokens, Median latency `183.97 ms`, `0` tool calls.
     - `google/gemini-3.1-flash-lite` (`baseline-v1`): `0%` (`2 provider errors`), `Samples: 2`, `0 measured` tokens, Median latency `185.43 ms`, `0` tool calls.
   - **Mathematical Corroboration of Fork Pilot Trial:** Because `n = 2` for OpenAI, the verified median of `22,454.5` tokens combined with the verified Easy trial of `11,946` tokens yields `2 × 22,454.5 − 11,946 = 32,963` tokens for the Fork trial (and `2 × 19 − 11 = 27` tool calls). `README.md` line 128 confirms OpenAI stopped on Fork after reaching its 30,000 token budget.
3. **Bundled Scripted Demonstrations** (`apps/web/src/demos/*.json` — visual demos only, excluded from rankings):
   - `easy.json`: `won`, 12/16 steps, 3 HP (`public-0`).
   - `fork-v1.json`: `won`, 24/40 steps, 2 HP (`public-1`).
   - `fork-alternate.json`: `won`, 26/40 steps, 2 HP (`public-1`).
   - `gallery-v1.json`: `failed` (step budget exhausted), 6/6 steps, 2 HP (`public-5`).

### B. Historical Claims NOT Independently Recoverable from This Repository

Because `runs/` was gitignored and lost in the laptop theft, the following prior results **cannot be verified from local files** (and must not be cited as locally verified unless recovered from Sentry or reproduced):

- **Successful `smoke-v2` token count (`8,463` tokens)** — no JSON artifact or screenshot in repo.
- **Input token growth (`386` to `1,470` tokens)** — no JSON artifact or screenshot in repo.
- **Raw `pilot-v2` JSON artifacts** (including per-turn latencies, full event stream, and unblurred Trace/Conversation IDs) — lost; only the 2 PNG screenshots survive.
- **Baseline vs. `compactHistory` results** — never executed yet.

---

## 7. Available Sentry Evidence and Trace References

- **Local Sentry Configuration:** `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`, `SENTRY_CAPTURE_PROMPTS`, `SENTRY_CAPTURE_RESPONSES` are configured in `.env`.
- **Programmatic Remote Sentry Access:** **Not available** in this environment (`SENTRY_AUTH_TOKEN` is unset; no Sentry MCP/plugin account is connected).
- **Historical Trace IDs (unverified locally — check manually in Sentry UI):**
  - Successful smoke trace: `5fc60f0d40f2478dbcf36dd9a3b37c4c` _(not found in repo files)_
  - Initial failed smoke trace: `93936823c5384368a9ca0db2f5fc58ab` _(not found in repo files)_
  - `pilot-v2` trace IDs: blurred in `docs/images/real-agent-replay.png`; raw JSONs lost.
  - Conversation IDs: none stored in repo.
- **Sentry Screenshots in Repo:** **0** (all 8 PNGs in `docs/images/` are from the DungeonBench web app, not the Sentry dashboard).
- **Unit-Tested Sentry Span Coverage (`packages/agent-harness/src/observability.test.ts`):** Verifies `gen_ai.invoke_agent`, `gen_ai.chat`, `gen_ai.execute_tool`, `gen_ai.conversation.id`, token accounting, secret scrubbing, provider error codes, and compaction span attributes locally via a mock transport.

---

## 8. Optimization Implementation and Validation Status

- **Root Cause Targeted:** In `baseline-v1`, `preparePrompt` sends `JSON.stringify(history)` on every model turn, causing quadratic cumulative input-token growth as every prior full `Observation` (including repeated visible tile arrays) is resent on every turn. On `fork-v1` (a larger multi-room dungeon), `gpt-4.1-mini` hit the 30,000-token budget (`32,963` tokens) before escaping.
- **Implemented Fix (`compactHistory` in `packages/agent-harness/src/strategy.ts`):**
  - Activated via `strategy: "optimized-v1"` + `flags: { compactHistory: true }` (or CLI `--strategy optimized-v1 --compact-history`).
  - When `history.length > 1`, compacts all entries prior to `latest` into:
    - `memory`: deduplicated `visited` coordinates, compact `discovered` cell strings (`"x,y:tile[:key][:trap|safe]"`), and `lastKnownInventory` (if omitted from `latest`), kept consistent with `latest.observation`.
    - `priorSteps`: compact array of `{ action, feedback, position, health }`.
    - `latest`: full latest `HistoryEntry`.
  - Preserves the trusted boundary (no seed, no unvisited map, no hidden traps, no solver).
  - Emits per-turn and run-level compaction telemetry to both `RunRecord` and Sentry (`dungeonbench.compaction_applied`, `dungeonbench.compaction_saved_bytes`, `dungeonbench.prompt_growth_bytes`, `dungeonbench.total_compaction_saved_bytes`, `dungeonbench.compacted_turns`, `dungeonbench.input_token_growth`).
- **Validation Status:**
  - **Unit Tests:** **PASS** (`strategy.test.ts`, `run.test.ts`, `observability.test.ts`).
  - **Live Experimental Validation:** **NOT YET EXECUTED.** `experiments/competition-fork-comparison.json` is ready and dry-run verified to run a matched 4-trial A/B test (`baseline-v1` vs `optimized-v1` + `compactHistory: true` on `fork-v1` across seeds `baseline-a` and `baseline-f`).

---

## 9. Available and Missing Assets

### Available

- **Web App Screenshots (`docs/images/`):**
  - `real-agent-replay.png` (real `gpt-4.1-mini` Easy victory, 11,946 tokens, 9.22 s)
  - `real-pilot-leaderboard.png` (real 6-trial `pilot-v2` leaderboard)
  - `replay-chamber.png`, `replay-mobile.png`, `battle-arena.png`, `leaderboard.png`, `observability.png`, `methodology.png` (scripted / empty-state UI captures)
- **Preview & Branding:** `apps/web/public/dungeonbench-preview.jpg`, `apps/web/public/keep.svg`
- **Article Draft Outline:** `evidence/phase-8/dev-article-outline.md`
- **Storyboards:** `evidence/phase-7/README.md`, `evidence/phase-8/README.md`

### Missing (Required for Competitive Submission)

- **Live experimental artifacts (`runs/experiments/competition-fork-comparison/`):** Raw trial JSONs, `report.md`, `summary.json`, and sanitized public catalog.
- **Populated public catalog (`apps/web/public/data/catalog.json`):** Currently empty (`runs: []`); needs the verified real OpenAI runs so judges visiting the deployed URL immediately see real autonomous replays, Battle Arena baseline-vs-optimized comparisons, Leaderboard metrics, and Observability waterfalls.
- **Real Sentry Dashboard Screenshots (0/4+):**
  1. Sentry **AI Agents -> Overview** showing `DungeonBench` agent runs.
  2. Sentry **AI Spans / Trace View** comparing a `baseline-v1` trace (growing input tokens / budget hit) vs. an `optimized-v1` (`compactHistory`) trace (compaction attributes & saved bytes/tokens).
  3. Sentry **Models & Tools** breakdown showing per-turn token usage and failed tool call classification.
  4. Sentry **Conversations** timeline correlated by `gen_ai.conversation.id`.
- **DungeonBench Comparison Screenshots:** Battle Arena showing `baseline` vs `optimized` (`compactHistory`) side-by-side on `fork-v1`, plus Observability tab showing the local waterfall & paired comparison deltas.
- **90-Second Demo Video:** Not yet recorded or edited.
- **Final DEV.to Submission Post:** Only an outline exists in `evidence/phase-8/dev-article-outline.md`.

---

## 10. Deployment Instructions

- **Can it be deployed as a static website?** **YES.** `apps/web` compiles to a 100% static bundle in `apps/web/dist/` (20 files, zero backend, zero API keys, relative `./` asset paths, hash routing `#arena`, `#leaderboard`, `#observability`, `#methodology` so it works on any static host or subpath like GitHub Pages, Cloudflare Pages, Vercel, or Netlify without rewrite rules).
- **Exact Deployment Workflow:**
  1. After running and reviewing your approved experiment(s), export the sanitized public catalog (omit `--include-trace` unless you explicitly approve publishing trace/conversation IDs):
     ```sh
     pnpm dungeonbench export \
       --experiment runs/experiments/competition-fork-comparison \
       --out apps/web/public/data/catalog.json
     ```
     _(Alternative: keep `apps/web/public/data/catalog.json` empty in git and copy the export into `apps/web/dist/data/catalog.json` right before `pnpm verify:site`.)_
  2. Build with your approved HTTPS deployment URL so canonical and Open Graph URLs resolve cleanly:
     ```sh
     DUNGEONBENCH_SITE_URL=https://<your-domain-or-pages-url>/ pnpm build
     pnpm verify:site
     ```
  3. Preview locally and verify `#arena`, `#leaderboard`, `#observability`, playback, and zero network errors:
     ```sh
     pnpm --filter @dungeonbench/web preview --host 127.0.0.1
     ```
  4. Publish `apps/web/dist/` to your static host (e.g., GitHub Pages, Cloudflare Pages, or Vercel static deploy). Never deploy `runs/` or `.env`.

---

## 11. Video Production Readiness

- **Existing Video Pipeline:** **None.** No Remotion, FFmpeg scripts, or video recording harness exist in the repository.
- **Playwright-Capturable Application Scenes:** Once Chromium is installed (`pnpm --filter @dungeonbench/web exec playwright install chromium`), Playwright (`recordVideo` or scripted screenshots + screen recording) can cleanly capture all web app scenes at 1440×960 or 1920×1080:
  1. **Replay Chamber** — Isometric dungeon playback of the real `gpt-4.1-mini` run, stepping through a rejected action and toggling Spectator view vs. Agent vision.
  2. **Battle Arena** — Side-by-side synchronized playback of `baseline-v1` (hitting the 30k token budget on `fork-v1`) vs. `optimized-v1` (`compactHistory: true`) on the exact same dungeon layout and seed.
  3. **Observability Tab** — Local span waterfall, context growth bytes, and paired comparison deltas.
  4. **Leaderboard & Methodology Tabs** — Verified experiment cohort results and controlled methodology.
- **Assets Still Needed for a 90-Second YouTube Demo:**
  1. Real `baseline` vs. `optimized` replays loaded in `apps/web` (from `competition-fork-comparison`).
  2. Live screen captures or high-res screenshots of the **Sentry UI** (AI Agents Overview, Trace Waterfall with `dungeonbench.compaction_saved_bytes` & `gen_ai.usage.input_tokens`, and Conversations timeline) — must be recorded/captured in an authenticated browser session (with org slug redacted if desired).
  3. Short terminal clip (or slide) of `pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json`.
  4. Voiceover / captions + assembly (e.g., OBS / Screen Studio / QuickTime + iMovie/DaVinci/CapCut, or a quick Remotion/FFmpeg assembly if preferred).

---

## 12. Critical Blockers

| Priority | Blocker                                                                               | Impact                                                                                                     | Resolution                                                                                                                            |
| :------- | :------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| **P0**   | **No live experimental artifacts on disk (`runs/` missing)**                          | Cannot prove optimization, cannot populate public catalog, cannot show real before/after data.             | Obtain owner approval and run `experiments/competition-fork-comparison.json` (~\$0.08 USD).                                           |
| **P0**   | **No real Sentry dashboard screenshots**                                              | Core judging criterion of the Sentry Agent Tracing Challenge.                                              | After running the live experiment with `SENTRY_TRACES_SAMPLE_RATE=1.0`, inspect traces in Sentry UI and capture redacted screenshots. |
| **P0**   | **Public catalog is empty (`apps/web/public/data/catalog.json`) & site not deployed** | Judges need a working live demo with real autonomous runs, not just scripted demos.                        | Export `competition-fork-comparison` to `catalog.json`, run `verify:site`, and deploy `apps/web/dist/`.                               |
| **P0**   | **DEV.to submission post & 90s demo video not produced**                              | Required deliverables before Dec 27, 2026 11:59 p.m. PST.                                                  | Draft article from `evidence/phase-8/dev-article-outline.md` with real numbers/screenshots; record & upload 90s YouTube video.        |
| **P1**   | **Playwright Chromium missing (`pnpm test:e2e` fails 6/6)**                           | Cannot verify E2E locally or use Playwright for automated scene capture.                                   | Run `pnpm --filter @dungeonbench/web exec playwright install chromium && pnpm test:e2e`.                                              |
| **P1**   | **Uncommitted changes (14 modified, 4 untracked)**                                    | Repository `HEAD` (`18a888a`) does not yet contain `compactHistory` or `competition-fork-comparison.json`. | Review `git diff`, verify E2E, and commit before running the evaluated experiment so `git rev-parse HEAD` matches the published code. |

---

## 13. Exact Commands Required to Complete the Submission

> **Note:** Do not run Step 3 (paid inference) or Step 6 (deployment) without explicit owner approval.

### Step 1: Fix Playwright E2E and Verify Full Suite (Free)

```sh
pnpm --filter @dungeonbench/web exec playwright install chromium
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm verify:site && pnpm format:check && pnpm test:e2e
```

### Step 2: Commit the Clean Compaction & Provider-Error Work (Free)

```sh
git status
git add .gitignore .prettierignore README.md docs/experiments.md \
  apps/cli/src/main.ts \
  packages/agent-harness/src/ \
  packages/benchmark/src/public.ts \
  packages/telemetry/src/ \
  experiments/competition-fork-comparison.json \
  experiments/pilot-v2-openai.json
git commit -m "Add deterministic history compaction and sanitized provider errors"
```

### Step 3: Execute Live OpenAI Matched Comparison with Sentry Tracing (**REQUIRES OWNER APPROVAL — Paid API**)

```sh
pnpm build
# Confirm dry-run plan first:
pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json --dry-run

# Execute 4 matched trials (2 baseline-v1 vs 2 optimized-v1 w/ compactHistory) on fork-v1:
SENTRY_ENVIRONMENT=dungeonbench-competition \
SENTRY_TRACES_SAMPLE_RATE=1.0 \
SENTRY_CAPTURE_PROMPTS=false \
SENTRY_CAPTURE_RESPONSES=false \
  pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json

# Generate operator report (summary.json, summary.csv, report.md with trace/conversation IDs):
pnpm dungeonbench report --experiment runs/experiments/competition-fork-comparison
```

_(Optional P1: Re-run `pilot-v2-openai.json` (2 trials, ~\$0.04 USD) if you also want a live Easy + Fork baseline artifact on disk.)_

### Step 4: Replay Parity Check & Public Catalog Export (Free)

```sh
# Verify deterministic offline replay on every saved trial:
for f in runs/experiments/competition-fork-comparison/trials/*.json; do
  pnpm dungeonbench replay "$f" > /dev/null && echo "OK: $f"
done

# Export sanitized public catalog for the web app (add --include-trace ONLY if owner approves public trace IDs):
pnpm dungeonbench export \
  --experiment runs/experiments/competition-fork-comparison \
  --out apps/web/public/data/catalog.json
```

### Step 5: Build & Verify Static Site for Deployment (Free)

```sh
DUNGEONBENCH_SITE_URL=https://<approved-static-host-url>/ pnpm build
pnpm verify:site
pnpm --filter @dungeonbench/web preview --host 127.0.0.1
```

### Step 6: Deploy Static Site (**REQUIRES OWNER APPROVAL**)

Publish `apps/web/dist/` to the chosen static host (GitHub Pages, Cloudflare Pages, or Vercel), then verify the live URL, `#arena`, `#leaderboard`, `#observability`, and Open Graph preview image.

---

## 14. Prioritized, Timeboxed Completion Plan (Dec 16 – Dec 27, 2026)

| Priority | Task                                                                                                                                                                                                                                        | Timebox  | Target Date |
| :------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------- | :---------- |
| **P0**   | Install Playwright Chromium, run full CI check (`lint`, `typecheck`, `test`, `build`, `verify:site`, `format:check`, `test:e2e`), and commit uncommitted changes.                                                                           | 30 min   | Dec 16–17   |
| **P0**   | Get approval and run `experiments/competition-fork-comparison.json` with Sentry tracing enabled; generate `report.md` and verify replay parity.                                                                                             | 30 min   | Dec 17      |
| **P0**   | Inspect the 4 new traces (and optionally historical traces `5fc60f0d...` / `93936823...`) in the Sentry UI; capture and redact screenshots of AI Agents Overview, Models, Tools, AI Spans (before vs. after compaction), and Conversations. | 1 hr     | Dec 18      |
| **P0**   | Export sanitized public catalog to `apps/web/public/data/catalog.json`, build with `DUNGEONBENCH_SITE_URL`, run `verify:site`, and deploy `apps/web/dist/` to static hosting.                                                               | 1 hr     | Dec 19      |
| **P0**   | Record and edit the 90-second YouTube demo (Replay Chamber -> Sentry trace revealing quadratic token growth -> `compactHistory` fix -> Battle Arena side-by-side comparison -> Sentry before/after metrics).                                | 3 hrs    | Dec 20–21   |
| **P0**   | Write and polish the DEV.to submission post from `evidence/phase-8/dev-article-outline.md` using the official template, real numbers, Sentry screenshots, live demo URL, repo link, and `sentrychallenge` tag.                              | 2.5 hrs  | Dec 22–23   |
| **P1**   | Capture fresh Battle Arena & Observability screenshots showing the real `baseline-v1` vs. `compactHistory` comparison and update `README.md` + `evidence/phase-8/README.md`.                                                                | 1 hr     | Dec 23      |
| **P1**   | If `competition-fork-comparison` (n=2 pairs) shows a compelling signal and budget allows, optionally run a 2nd repetition or `pilot-v2-openai.json` for stronger sample size.                                                               | 45 min   | Dec 24      |
| **P0**   | Final QA pass (verify live URL, video playback, image links, zero leaked secrets/org slugs) and submit on DEV.to well ahead of the Dec 27 11:59 p.m. PST deadline.                                                                          | 1 hr     | Dec 25–26   |
| **P2**   | _(Skip unless all P0/P1 done)_ Run `ablation.json` or cross-model `gpt-5.4-mini` vs `gpt-5.4` comparison, or build a Remotion video pipeline.                                                                                               | Optional | Skip        |

---

## 15. Estimated API Costs and Actions Requiring Approval

Pricing basis: OpenAI `gpt-4.1-mini` standard text rates (\$0.40 / 1M input, \$1.60 / 1M output), planning scenario at 30,000 total tokens/trial (80% input / 20% output = \$0.0192/trial; worst-case 100% output = \$0.048/trial).

| Action                                                                                               | Priority | Trials | Max Model Calls | Planning Est. (USD) | Worst-Case Est. (USD) | Approval Needed                                                            |
| :--------------------------------------------------------------------------------------------------- | :------- | -----: | --------------: | ------------------: | --------------------: | :------------------------------------------------------------------------- |
| Run `experiments/competition-fork-comparison.json` (`gpt-4.1-mini`, `fork-v1`, 2 seeds × 2 variants) | **P0**   |      4 |              96 |        **\$0.0768** |           **\$0.192** | **Yes** (paid OpenAI API; manifest cap set to `\$0.10` estimated)          |
| Run `experiments/pilot-v2-openai.json` (`gpt-4.1-mini`, `easy` + `fork-v1`, `baseline-a`)            | **P1**   |      2 |              48 |        **\$0.0384** |           **\$0.096** | **Yes** (paid OpenAI API)                                                  |
| Run `experiments/smoke-v2.json` (`gpt-4.1-mini`, `easy`, `demo-v1`)                                  | **P2**   |      1 |              24 |        **\$0.0192** |           **\$0.048** | **Yes** (paid OpenAI API — skip if `competition-fork-comparison` succeeds) |
| Publish `apps/web/dist/` to public static host                                                       | **P0**   |      — |               — |              \$0.00 |                \$0.00 | **Yes** (public deployment & catalog disclosure)                           |
| Publish DEV.to article & YouTube video                                                               | **P0**   |      — |               — |              \$0.00 |                \$0.00 | **Yes** (public submission & Sentry screenshot redaction review)           |

**Total P0 Estimated API Spend:** **~\$0.08 USD** (under \$0.20 USD even in worst-case all-output pricing).
