# Experiment competition-fork-comparison

Source: **provider**. Recorded trials: **4/4**. Distinct layouts recorded: **2/2**.

## Configuration

```json
{
  "experimentId": "competition-fork-comparison",
  "engineVersion": "0.2.0",
  "harnessVersion": "0.4.0",
  "variants": [
    {
      "id": "baseline",
      "harness": {
        "strategy": "baseline-v1",
        "flags": {
          "showRemainingModelTurns": false,
          "showRemainingMeasuredTokens": false,
          "compactHistory": false
        }
      }
    },
    {
      "id": "optimized",
      "harness": {
        "strategy": "optimized-v1",
        "flags": {
          "showRemainingModelTurns": false,
          "showRemainingMeasuredTokens": false,
          "compactHistory": true
        }
      }
    }
  ],
  "models": [
    {
      "provider": "openai",
      "modelId": "gpt-4.1-mini",
      "estimatedUsdPerRun": 0.0192
    }
  ],
  "fixtures": ["fork-v1"],
  "seeds": ["baseline-a", "baseline-f"],
  "repetitions": 1,
  "budgets": {
    "tokenBudget": 30000,
    "actionBudget": 40,
    "maxModelTurns": 24,
    "timeoutMs": 120000
  },
  "concurrency": 1,
  "estimatedSpendingLimitUsd": 0.1
}
```

## Model comparison

| Model and variant                 | Recorded / planned | Escaped | Unsuccessful | Success rate | Game failures | Provider failures | Tool errors | Other stops |
| --------------------------------- | -----------------: | ------: | -----------: | -----------: | ------------: | ----------------: | ----------: | ----------: |
| `openai/gpt-4.1-mini / baseline`  |                2/2 |       0 |            2 |           0% |             0 |                 0 |           0 |           2 |
| `openai/gpt-4.1-mini / optimized` |                2/2 |       0 |            2 |           0% |             0 |                 0 |           0 |           2 |

### openai/gpt-4.1-mini / baseline

Termination counts: `token_budget` 2

#### All recorded trials

| Measurement           |   n | Missing |      Mean |   Median |      P90 |      P95 |
| --------------------- | --: | ------: | --------: | -------: | -------: | -------: |
| baselinePromptBytes   |  36 |       0 |   4801.08 |   4962.5 |     8214 |     8649 |
| sentPromptBytes       |  36 |       0 |   4801.08 |   4962.5 |     8214 |     8649 |
| inputTokens           |   2 |       0 |     29804 |    29804 |    29838 |    29838 |
| outputTokens          |   2 |       0 |     248.5 |    248.5 |      250 |      250 |
| totalTokens           |   2 |       0 |   30052.5 |  30052.5 |    30085 |    30085 |
| cachedInputTokens     |   2 |       0 |     20480 |    20480 |    22272 |    22272 |
| modelCalls            |   2 |       0 |        18 |       18 |       18 |       18 |
| toolCalls             |   2 |       0 |        19 |       19 |       19 |       19 |
| invalidToolArguments  |   2 |       0 |         0 |        0 |        0 |        0 |
| unknownToolCalls      |   2 |       0 |         0 |        0 |        0 |        0 |
| gameRuleRejections    |   2 |       0 |       0.5 |      0.5 |        1 |        1 |
| repeatedToolCalls     |   2 |       0 |        12 |       12 |       13 |       13 |
| repeatedObservations  |   2 |       0 |         8 |        8 |        9 |        9 |
| longestInvalidStreak  |   2 |       0 |       0.5 |      0.5 |        1 |        1 |
| revisits              |   2 |       0 |         1 |        1 |        2 |        2 |
| movementCycles        |   2 |       0 |         1 |        1 |        2 |        2 |
| promptGrowthBytes     |   2 |       0 |      7881 |     7881 |     7886 |     7886 |
| inputTokenGrowth      |   2 |       0 |      2483 |     2483 |     2484 |     2484 |
| inputOutputTokenRatio |   2 |       0 |   119.941 |  119.941 |  120.802 |  120.802 |
| durationMs            |   2 |       0 |   14046.5 |  14046.5 |  16119.5 |  16119.5 |
| modelLatencyMs        |  36 |       0 |   779.652 |  673.884 |  1237.68 |  1329.67 |
| toolLatencyMs         |  36 |       0 | 0.0779004 | 0.061104 | 0.148083 | 0.227458 |

Missing recorded cost: 2. Reported totals by source and currency: none.

#### Successful trials

| Measurement           |   n | Missing | Mean | Median | P90 | P95 |
| --------------------- | --: | ------: | ---: | -----: | --: | --: |
| baselinePromptBytes   |   0 |       0 |    — |      — |   — |   — |
| sentPromptBytes       |   0 |       0 |    — |      — |   — |   — |
| inputTokens           |   0 |       0 |    — |      — |   — |   — |
| outputTokens          |   0 |       0 |    — |      — |   — |   — |
| totalTokens           |   0 |       0 |    — |      — |   — |   — |
| cachedInputTokens     |   0 |       0 |    — |      — |   — |   — |
| modelCalls            |   0 |       0 |    — |      — |   — |   — |
| toolCalls             |   0 |       0 |    — |      — |   — |   — |
| invalidToolArguments  |   0 |       0 |    — |      — |   — |   — |
| unknownToolCalls      |   0 |       0 |    — |      — |   — |   — |
| gameRuleRejections    |   0 |       0 |    — |      — |   — |   — |
| repeatedToolCalls     |   0 |       0 |    — |      — |   — |   — |
| repeatedObservations  |   0 |       0 |    — |      — |   — |   — |
| longestInvalidStreak  |   0 |       0 |    — |      — |   — |   — |
| revisits              |   0 |       0 |    — |      — |   — |   — |
| movementCycles        |   0 |       0 |    — |      — |   — |   — |
| promptGrowthBytes     |   0 |       0 |    — |      — |   — |   — |
| inputTokenGrowth      |   0 |       0 |    — |      — |   — |   — |
| inputOutputTokenRatio |   0 |       0 |    — |      — |   — |   — |
| durationMs            |   0 |       0 |    — |      — |   — |   — |
| modelLatencyMs        |   0 |       0 |    — |      — |   — |   — |
| toolLatencyMs         |   0 |       0 |    — |      — |   — |   — |

Missing recorded cost: 0. Reported totals by source and currency: none.

Representative locally recorded traces:

- token_budget: trace `f38fef89adbb4a0f98371fcb1374cd53`, conversation `dbeb8ad4-0e00-4573-b8bd-62193ab46465`.

### openai/gpt-4.1-mini / optimized

Termination counts: `model_turn_limit` 2

#### All recorded trials

| Measurement           |   n | Missing |      Mean |    Median |      P90 |      P95 |
| --------------------- | --: | ------: | --------: | --------: | -------: | -------: |
| baselinePromptBytes   |  48 |       0 |    6646.9 |    6820.5 |    11565 |    11990 |
| sentPromptBytes       |  48 |       0 |   2198.98 |    2237.5 |     3394 |     3432 |
| inputTokens           |   2 |       0 |   20215.5 |   20215.5 |    20363 |    20363 |
| outputTokens          |   2 |       0 |     350.5 |     350.5 |      359 |      359 |
| totalTokens           |   2 |       0 |     20566 |     20566 |    20705 |    20705 |
| cachedInputTokens     |   2 |       0 |         0 |         0 |        0 |        0 |
| modelCalls            |   2 |       0 |        24 |        24 |       24 |       24 |
| toolCalls             |   2 |       0 |        27 |        27 |       27 |       27 |
| invalidToolArguments  |   2 |       0 |         0 |         0 |        0 |        0 |
| unknownToolCalls      |   2 |       0 |         0 |         0 |        0 |        0 |
| gameRuleRejections    |   2 |       0 |         1 |         1 |        1 |        1 |
| repeatedToolCalls     |   2 |       0 |        17 |        17 |       17 |       17 |
| repeatedObservations  |   2 |       0 |      11.5 |      11.5 |       13 |       13 |
| longestInvalidStreak  |   2 |       0 |         1 |         1 |        1 |        1 |
| revisits              |   2 |       0 |       0.5 |       0.5 |        1 |        1 |
| movementCycles        |   2 |       0 |       0.5 |       0.5 |        1 |        1 |
| promptGrowthBytes     |   2 |       0 |    2743.5 |    2743.5 |     2758 |     2758 |
| inputTokenGrowth      |   2 |       0 |     877.5 |     877.5 |      879 |      879 |
| inputOutputTokenRatio |   2 |       0 |   57.7203 |   57.7203 |  59.5409 |  59.5409 |
| durationMs            |   2 |       0 |   17660.6 |   17660.6 |  18142.2 |  18142.2 |
| modelLatencyMs        |  48 |       0 |   735.106 |   681.885 |  1071.98 |  1140.67 |
| toolLatencyMs         |  54 |       0 | 0.0763796 | 0.0740415 | 0.128083 | 0.130459 |

Missing recorded cost: 2. Reported totals by source and currency: none.

#### Successful trials

| Measurement           |   n | Missing | Mean | Median | P90 | P95 |
| --------------------- | --: | ------: | ---: | -----: | --: | --: |
| baselinePromptBytes   |   0 |       0 |    — |      — |   — |   — |
| sentPromptBytes       |   0 |       0 |    — |      — |   — |   — |
| inputTokens           |   0 |       0 |    — |      — |   — |   — |
| outputTokens          |   0 |       0 |    — |      — |   — |   — |
| totalTokens           |   0 |       0 |    — |      — |   — |   — |
| cachedInputTokens     |   0 |       0 |    — |      — |   — |   — |
| modelCalls            |   0 |       0 |    — |      — |   — |   — |
| toolCalls             |   0 |       0 |    — |      — |   — |   — |
| invalidToolArguments  |   0 |       0 |    — |      — |   — |   — |
| unknownToolCalls      |   0 |       0 |    — |      — |   — |   — |
| gameRuleRejections    |   0 |       0 |    — |      — |   — |   — |
| repeatedToolCalls     |   0 |       0 |    — |      — |   — |   — |
| repeatedObservations  |   0 |       0 |    — |      — |   — |   — |
| longestInvalidStreak  |   0 |       0 |    — |      — |   — |   — |
| revisits              |   0 |       0 |    — |      — |   — |   — |
| movementCycles        |   0 |       0 |    — |      — |   — |   — |
| promptGrowthBytes     |   0 |       0 |    — |      — |   — |   — |
| inputTokenGrowth      |   0 |       0 |    — |      — |   — |   — |
| inputOutputTokenRatio |   0 |       0 |    — |      — |   — |   — |
| durationMs            |   0 |       0 |    — |      — |   — |   — |
| modelLatencyMs        |   0 |       0 |    — |      — |   — |   — |
| toolLatencyMs         |   0 |       0 |    — |      — |   — |   — |

Missing recorded cost: 0. Reported totals by source and currency: none.

Representative locally recorded traces:

- model_turn_limit: trace `b3bfaefcc4504debad8eb485343756de`, conversation `818e44fe-2768-4227-8862-cc0b699b6977`.

## Matched comparisons

### openai/gpt-4.1-mini / optimized vs openai/gpt-4.1-mini / baseline

Matched: 2/2. Missing control trials: 0. Missing treatment trials: 0. Escapes gained: 0. Escapes lost: 0.

Escape rate change: 0 percentage points (—% relative).

#### All matched (n=2)

| Measurement          | Paired n | Missing | Control mean | Treatment mean |  Difference | Relative % |
| -------------------- | -------: | ------: | -----------: | -------------: | ----------: | ---------: |
| inputTokens          |        2 |       0 |        29804 |        20215.5 |     -9588.5 |   -32.1719 |
| outputTokens         |        2 |       0 |        248.5 |          350.5 |         102 |    41.0463 |
| totalTokens          |        2 |       0 |      30052.5 |          20566 |     -9486.5 |   -31.5664 |
| modelCalls           |        2 |       0 |           18 |             24 |           6 |    33.3333 |
| toolCalls            |        2 |       0 |           19 |             27 |           8 |    42.1053 |
| invalidToolArguments |        2 |       0 |            0 |              0 |           0 |          — |
| gameRuleRejections   |        2 |       0 |          0.5 |              1 |         0.5 |        100 |
| meanSentPromptBytes  |        2 |       0 |      4801.08 |        2198.98 |     -2602.1 |   -54.1983 |
| promptGrowthBytes    |        2 |       0 |         7881 |         2743.5 |     -5137.5 |   -65.1884 |
| inputTokenGrowth     |        2 |       0 |         2483 |          877.5 |     -1605.5 |   -64.6597 |
| movementCycles       |        2 |       0 |            1 |            0.5 |        -0.5 |        -50 |
| durationMs           |        2 |       0 |      14046.5 |        17660.6 |     3614.09 |    25.7295 |
| modelLatencyMs       |        2 |       0 |      779.652 |        735.106 |    -44.5462 |    -5.7136 |
| toolLatencyMs        |        2 |       0 |    0.0779004 |      0.0763796 | -0.00152087 |   -1.95233 |

Pairs without comparable provider cost: 2.

#### Both successful (n=0)

| Measurement          | Paired n | Missing | Control mean | Treatment mean | Difference | Relative % |
| -------------------- | -------: | ------: | -----------: | -------------: | ---------: | ---------: |
| inputTokens          |        0 |       0 |            — |              — |          — |          — |
| outputTokens         |        0 |       0 |            — |              — |          — |          — |
| totalTokens          |        0 |       0 |            — |              — |          — |          — |
| modelCalls           |        0 |       0 |            — |              — |          — |          — |
| toolCalls            |        0 |       0 |            — |              — |          — |          — |
| invalidToolArguments |        0 |       0 |            — |              — |          — |          — |
| gameRuleRejections   |        0 |       0 |            — |              — |          — |          — |
| meanSentPromptBytes  |        0 |       0 |            — |              — |          — |          — |
| promptGrowthBytes    |        0 |       0 |            — |              — |          — |          — |
| inputTokenGrowth     |        0 |       0 |            — |              — |          — |          — |
| movementCycles       |        0 |       0 |            — |              — |          — |          — |
| durationMs           |        0 |       0 |            — |              — |          — |          — |
| modelLatencyMs       |        0 |       0 |            — |              — |          — |          — |
| toolLatencyMs        |        0 |       0 |            — |              — |          — |          — |

Pairs without comparable provider cost: 0.

## Limitations

- Success rate uses all recorded trials, including provider errors. Unrecorded trials are shown separately.
- Samples from repeated trials on one layout are correlated. Small samples and incomplete schedules limit comparisons.
- Latency and token counts use recorded measurements. Model latency includes interrupted calls. Tool latency excludes skipped calls.
- Provider accounting and tokenizers differ. Missing values are excluded from distributions and counted separately.
- Repeated actions and revisits are descriptive and can be part of a successful route.
- Trace IDs indicate locally recorded sampled spans. Remote ingestion may differ.
- Matched deltas use only pairs with measurements on both sides. In successful-only deltas both agents must have escaped.
- Smaller token counts alone do not establish an improvement when escape rates decline. Comparisons are descriptive.
