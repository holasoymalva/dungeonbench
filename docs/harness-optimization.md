# Harness optimization

The experiment asks whether a lower-priced model with a better harness can beat a higher-priced model using the baseline. This phase adds the controls and reporting to test that question.

## Evidence status

The Phase 5 audit found no real provider run artifacts in the repository and no configured access to a Sentry project. There are no real run IDs, trace IDs, measurements, or findings to cite. Dry runs and mock calls establish workflow behavior only.

When real runs are available, use the following records to decide where an intervention is justified. Keep the denominator and representative run and trace IDs for each finding.

| Candidate problem         | Evidence to review                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| Context growth            | Per-turn serialized prompt bytes, measured provider input tokens, and model latency on the same turns |
| Repeated invalid actions  | Longest invalid streak, invalid tool arguments, and game-rule rejections with their tool order        |
| Redundant observations    | Repeated observations with the action sequence and any intervening progress                           |
| Movement cycles           | Movement events, revisits, and whether the agent gained information or reached a new region           |
| Tool execution failures   | Invalid inputs, expected game rejections, and infrastructure errors as separate categories            |
| Budget failures           | Terminal reason, remaining actions, model turns, and measured token usage when available              |
| Model latency bottlenecks | Per-turn model spans compared with tool and total run duration                                        |

Structured memory, loop feedback, and guardrail changes are deferred until this evidence exists. Existing history, diagnostics, tool schemas, and action costs stay in place. The framework records no memory update timings or loop-warning events because it performs neither operation.

## Strategy controls

| Strategy or flag              | Behavior                                                                                                                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseline-v1`                 | Default. Uses the original system prompt, ordered observation history, six tools, SDK settings, and provider adapter. Rejects enabled experiment flags.                                 |
| `optimized-v1`                | Experimental entry point. Both flags default to off. With both off, it sends the baseline prompt.                                                                                       |
| `showRemainingModelTurns`     | Adds the number of model requests that can still start after the current request.                                                                                                       |
| `showRemainingMeasuredTokens` | Adds remaining measured tokens calculated from completed requests before the current request. Unavailable usage is `null`. The existing harness stops when total usage becomes unknown. |

The latest observation already exposes the remaining action budget for every strategy. The two opt-in cues add resource data only. They do not select or replace an action, reorder tool messages, alter a limit, or reveal the seed, map, undiscovered traps, or solver. The prompt still contains the complete ordered observation history and the SDK still receives the same system message and tools. A budget cue may add input bytes and may help or hurt the model. Provider totals arrive after each call, so a budget cue is neither a hard request cap nor a monetary cap.

Every new run stores its strategy, flags, and harness version. Each model turn records the baseline-form and sent prompt sizes for that turn, plus actual provider input tokens when reported. Sentry uses the same agent, model, and tool span hierarchy and adds strategy, variant, enabled flags, and prompt sizes as attributes. It does not create tool spans for bookkeeping.

## Matched design

A matched group uses the same fixture, seed, repetition, engine version, budgets, timeout, and provider setup. For a within-model comparison the model ID is identical on both sides. Cross-model comparisons deliberately change the model ID and keep the case controls fixed. The scheduler rotates variant order across matched cases to reduce ordering bias. The comparison manifest pins OpenAI GPT-5.4 mini and GPT-5.4 as lower- and higher-list-price models. Published prices establish the choice of reference, not any run's actual cost. [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [GPT-5.4](https://developers.openai.com/api/docs/models/gpt-5.4).

| Manifest                       | Planned trials | Planned model-call ceiling |
| ------------------------------ | -------------: | -------------------------: |
| `optimization-pilot.json`      |              2 |                         24 |
| `optimization-comparison.json` |             32 |                        768 |
| `ablation.json`                |              8 |                        128 |

## Reproduce

```sh
pnpm build
pnpm dungeonbench benchmark --config experiments/optimization-pilot.json --dry-run
pnpm dungeonbench benchmark --config experiments/optimization-comparison.json --dry-run
pnpm dungeonbench benchmark --config experiments/ablation.json --dry-run
```

After reviewing the plan and configuring model and Sentry access, run the pilot without `--dry-run`. The larger runs require a separate decision.

```sh
pnpm dungeonbench benchmark --config experiments/optimization-pilot.json
pnpm dungeonbench report --experiment runs/experiments/optimization-pilot
```

For a standalone trial, add `--strategy optimized-v1` and either or both of `--show-remaining-model-turns` and `--show-remaining-measured-tokens` to the normal `run` command.

Reports group by model and variant, preserve missing trials and measurements, and show absolute and relative changes where both sides are measured. Success-rate differences are expressed as percentage points in Markdown. For efficiency, the all-matched cohort includes every recorded pair. The successful cohort includes only pairs where both agents escaped. Paired latency uses each trial's mean so longer trials do not receive more weight. Costs are compared only when both records supply the same source and currency. Missing prices and zero baselines do not produce a relative change.

Report fewer tokens together with escape gains and losses. This is a small, descriptive design with repeated layouts. It does not establish statistical significance or a claim that one model outperforms another. Live provider results, evidence-led strategy selection, and remote Sentry verification remain pending.
