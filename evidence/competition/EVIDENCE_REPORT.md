# DungeonBench — Competition Evidence Report

**Last Updated:** 2026-12-16
**Evaluated Code Revision:** `3ee8a23` (`engineVersion: 0.2.0`, `harnessVersion: 0.4.0`)
**Manifest:** `experiments/competition-fork-comparison.json`
**Operator Report Copy:** `evidence/competition/reports/report.md`, `summary.json`, `summary.csv`

---

## 1. Execution Status

| Experiment                                                                                                                                                          | Status                                                                                                                                   | Source of Record                                                                                                      |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| `competition-fork-comparison` (4 matched trials, OpenAI `gpt-4.1-mini`, `fork-v1`, `baseline-a` & `baseline-f`, `baseline-v1` vs `optimized-v1` + `compactHistory`) | **COMPLETED & REPLAY-VERIFIED (4/4)** — Sentry batch flush: `flushed` (local dispatch; remote ingestion requires Sentry UI verification) | `runs/experiments/competition-fork-comparison/`, `evidence/competition/reports/`, `apps/web/public/data/catalog.json` |
| `pilot-v2` (6 trials: OpenAI, Anthropic, Google; `easy` & `fork-v1`, `baseline-a`)                                                                                  | **PARTIALLY RECOVERED** (Raw JSONs lost in laptop theft; 2 verified app screenshots preserved in git commit `18a888a`)                   | `docs/images/real-agent-replay.png`, `docs/images/real-pilot-leaderboard.png`                                         |
| `smoke-v2` (1 trial: OpenAI `gpt-4.1-mini`, `easy`, `demo-v1`)                                                                                                      | **HISTORICAL / UNRECOVERED LOCALLY**                                                                                                     | Historical notes only (`5fc60f0d40f2478dbcf36dd9a3b37c4c`)                                                            |

---

## 2. Final Matched Competition Experiment (`competition-fork-comparison`)

**Controls:** Model `openai/gpt-4.1-mini`, fixture `fork-v1` (_The Cinder Keep_), seeds `baseline-a` & `baseline-f`, `tokenBudget: 30,000`, `actionBudget: 40`, `maxModelTurns: 24`, `timeoutMs: 120,000`, `maxRetries: 0`, `SENTRY_ENVIRONMENT=dungeonbench-competition`, `SENTRY_TRACES_SAMPLE_RATE=1.0`, `SENTRY_CAPTURE_PROMPTS=false`, `SENTRY_CAPTURE_RESPONSES=false`.

### A. Trial-by-Trial Measured Results (4/4 Trials Verified via Deterministic Replay)

| Seed         | Variant     | Strategy / Flags                  | Outcome   | Termination        | Steps |  HP | Input Tokens | Output Tokens | Total Tokens | Cached Input | Duration (ms) | Model Calls | Tool Calls (Failed / Skipped) | Prompt Growth (B) | Input Token Growth | Compaction Saved (B) | Compacted Turns |
| :----------- | :---------- | :-------------------------------- | :-------- | :----------------- | ----: | --: | -----------: | ------------: | -----------: | -----------: | ------------: | ----------: | :---------------------------- | ----------------: | -----------------: | -------------------: | --------------: |
| `baseline-a` | `baseline`  | `baseline-v1`                     | `stopped` | `token_budget`     |    18 |   1 |       29,770 |           250 |   **30,020** |       22,272 |        16,119 |          18 | 19 (0 / 1)                    |             7,886 |              2,484 |                    0 |               0 |
| `baseline-a` | `optimized` | `optimized-v1` (`compactHistory`) | `stopped` | `model_turn_limit` |    27 |   2 |       20,068 |           359 |   **20,427** |            0 |        17,179 |          24 | 27 (1 / 0)                    |             2,758 |                879 |          **105,411** |              23 |
| `baseline-f` | `baseline`  | `baseline-v1`                     | `stopped` | `token_budget`     |    18 |   2 |       29,838 |           247 |   **30,085** |       18,688 |        11,973 |          18 | 19 (1 / 1)                    |             7,876 |              2,482 |                    0 |               0 |
| `baseline-f` | `optimized` | `optimized-v1` (`compactHistory`) | `stopped` | `model_turn_limit` |    27 |   2 |       20,363 |           342 |   **20,705** |            0 |        18,142 |          24 | 27 (1 / 0)                    |             2,729 |                876 |          **108,089** |              23 |

### B. Matched Pair Deltas (`optimized` vs `baseline`, `n = 2` pairs)

| Metric                                  | Control Mean (`baseline-v1`) | Treatment Mean (`compactHistory`) |  Absolute Delta |               Relative % |
| :-------------------------------------- | ---------------------------: | --------------------------------: | --------------: | -----------------------: |
| **Total Tokens**                        |                     30,052.5 |                      **20,566.0** |    **-9,486.5** |              **-31.57%** |
| **Input Tokens**                        |                     29,804.0 |                      **20,215.5** |    **-9,588.5** |              **-32.17%** |
| **Output Tokens**                       |                        248.5 |                             350.5 |          +102.0 |                  +41.05% |
| **Mean Sent Prompt Bytes**              |                   4,801.08 B |                    **2,198.98 B** | **-2,602.10 B** |              **-54.20%** |
| **Prompt Growth Bytes (Turn 1 → Last)** |                    7,881.0 B |                     **2,743.5 B** |  **-5,137.5 B** |              **-65.19%** |
| **Input Token Growth (Turn 1 → Last)**  |                      2,483.0 |                         **877.5** |    **-1,605.5** |              **-64.66%** |
| **Model Calls Completed**               |        18.0 (`token_budget`) |     **24.0 (`model_turn_limit`)** |        **+6.0** |              **+33.33%** |
| **Tool Calls Executed**                 |                         19.0 |                          **27.0** |        **+8.0** |              **+42.11%** |
| **Mean Model Latency (per call)**       |                    779.65 ms |                     **735.11 ms** |   **-44.55 ms** |               **-5.71%** |
| **Total Run Duration**                  |                  14,046.5 ms |                       17,660.6 ms |     +3,614.1 ms | +25.73% _(6 more turns)_ |
| **Movement Cycles**                     |                          1.0 |                               0.5 |            -0.5 |                  -50.00% |
| **Game Rule Rejections**                |                          0.5 |                               1.0 |            +0.5 |                 +100.00% |
| **Escape Rate**                         |                     0% (0/2) |                          0% (0/2) |            0 pp |                        — |

### C. Key Technical Findings

1. **Token-budget wall eliminated:** Both `baseline-v1` trials exhausted the 30,000-token budget at turn 18 (`30,020` and `30,085` tokens), skipping their final queued `move` call. Both `compactHistory` trials ran all 24 model turns (`+33.3%` more turns, `+42.1%` more tool calls) while spending **31.6% fewer total tokens** (`20,427` and `20,705`), leaving ~9,400 tokens unused.
2. **Massive payload reduction:** Deterministic compaction saved **105,411 bytes** (`baseline-a`) and **108,089 bytes** (`baseline-f`) over 23 compacted turns each, cutting first-to-last prompt growth by **65.2%** (`7,881 B → 2,743.5 B`) and input token growth by **64.7%** (`2,483 → 877.5`).
3. **Hidden prefix-cache tradeoff discovered via raw provider telemetry:** `baseline-v1` achieved `22,272` and `18,688` cached input tokens because append-only history preserved a stable prefix for OpenAI prompt caching. `compactHistory` achieved **`0` cached input tokens** because rebuilding the `memory` object at the front of the JSON payload mutated the prefix on every turn. Even with zero prefix caching, compaction reduced total input tokens by **32.2%**; a future append-only or suffix-memory design could combine both wins.
4. **Honest escape-rate finding:** Neither variant escaped `fork-v1` within 24 model turns (`0% → 0%`). Compaction successfully removed the token-budget bottleneck and exposed the next bottleneck: spatial planning efficiency within a 24-turn limit.

### D. Locally Recorded Trace & Conversation References

_(Local SDK batch flush returned `flushed`. Remote Sentry dashboard ingestion must be verified in the Sentry UI — see `evidence/competition/SENTRY_CAPTURE_CHECKLIST.md`.)_

| Seed         | Variant     | Trace ID                           | Conversation ID                        |
| :----------- | :---------- | :--------------------------------- | :------------------------------------- |
| `baseline-a` | `baseline`  | `f38fef89adbb4a0f98371fcb1374cd53` | `dbeb8ad4-0e00-4573-b8bd-62193ab46465` |
| `baseline-a` | `optimized` | `b3bfaefcc4504debad8eb485343756de` | `818e44fe-2768-4227-8862-cc0b699b6977` |
| `baseline-f` | `baseline`  | `902c29a82aad41e2b5f2eb2e94320696` | `b9a391f4-659e-48fa-b9c9-700b47f4392f` |
| `baseline-f` | `optimized` | `2c2e10053bf848c7858f9d72123809a9` | `b828dee8-56b9-4d3f-916e-bc2e576c70c5` |

---

## 3. Prior Baseline Evidence (Recovered from Checked-in Screenshots)

- **OpenAI Easy Pilot (`pilot-v2`, `docs/images/real-agent-replay.png`):** `gpt-4.1-mini` (`baseline-v1`) escaped `easy` (_The Iron Passage_) in 11 actions, 11 model calls, `11,946 / 30,000` tokens, 3/3 HP, `9.22 s`.
- **Pilot Leaderboard (`pilot-v2`, `docs/images/real-pilot-leaderboard.png`):** OpenAI 50% escape rate (`22,454.5` median tokens, `791.64 ms` median latency, `19` median tool calls, `1` invalid action — corroborating `32,963` tokens on Fork); Anthropic and Google returned provider errors before taking any action.
- **Historical Smoke (`smoke-v2`, unrecovered locally):** Reportedly `8,463` tokens, input token growth `386 → 1,470`, trace IDs `5fc60f0d40f2478dbcf36dd9a3b37c4c` and `93936823c5384368a9ca0db2f5fc58ab`.

---

## 4. Limitations & Cost Accounting

- **Sample size (`n = 2` matched pairs / 4 trials):** Descriptive engineering evaluation only; no statistical significance is claimed.
- **Measured tokens vs. estimated cost:** OpenAI Chat Completions returns measured tokens (`totalTokens`), not billed USD charges. Using published `gpt-4.1-mini` list rates (`\$0.40`/1M input, `\$1.60`/1M output), the 4 measured trials (100,039 input + 1,198 output = 101,237 total tokens, ignoring prompt-cache discounts on baseline) correspond to an estimated list-rate cost of **~\$0.042 USD** (well under the \$0.0768 planning estimate and \$0.10 cap). This is a list-rate estimate, not a provider invoice.
