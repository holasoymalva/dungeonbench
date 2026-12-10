# Benchmark methodology

Phase 4 defines an experimental design. The checked-in manifests contain no measured model results.

## Baseline design

| Manifest | Role                                                                    | Trials | Distinct layouts | Configured model-call ceiling |
| -------- | ----------------------------------------------------------------------- | -----: | ---------------: | ----------------------------: |
| Smoke    | Confirm setup on one OpenAI model and Easy                              |      1 |                1 |                            24 |
| Pilot    | Try all three providers on Easy and Fork                                |      6 |                2 |                           144 |
| Baseline | Match three models across three fixtures, two seeds and two repetitions |     36 |                6 |                           864 |

The ceilings count model turns. The harness normally makes one provider request per turn, with its SDK retry setting disabled. Runs can end earlier through victory, game failure, provider failure or a limit. Smoke and pilot are setup checks. Their case mix or action limits differ from the baseline and their results should not be pooled with it.

Each baseline model sees the same versioned fixtures, seeds, repetitions, and budgets. The plan interleaves models within each case and repetition. Its order, fixture IDs, seeds, and budgets are frozen before execution, along with the engine and harness versions in the selected manifest. Save the repository commit and package lockfile alongside any reported experiment. If gameplay, prompt, adapter settings, or provider IDs change, start a new experiment.

The trusted planner hashes the visible and hidden layout representation using SHA-256 over dimensions, tiles, keys, active traps and spawn. It records only the hash with the trial metadata. Seeds that produce the same layout hash are repeats of one layout, and repetitions of a case also share its layout hash. The selected baseline seeds cover both trap placements in each of its three fixtures. The reference solver validates the added branching fixtures without participating in gameplay. Difficulty names describe map design. They do not establish calibrated difficulty for a model.

## Interpreting results

- Report planned, recorded and distinct layout counts together. Escape rate divides successful trials by all recorded trials, including provider failures. Show game failures, provider failures, application exceptions and execution stops separately.
- Report latency and token statistics for all trials and separately for escapes. Distributions include measurement count, missing count, mean, median and nearest-rank P90/P95. Model latency is per requested turn, including interrupted turns. Tool latency is per executed tool attempt, excluding skipped requests.
- Count invalid tool arguments separately from game-rule rejections and unknown tool names. Repeated calls, repeated observations, context growth and movement loops are diagnostics. A repeated move or a revisit can be necessary, so inspect the corresponding run or trace before drawing conclusions.
- Keep provider-reported costs grouped by currency and source. Separate them from planning estimates and Sentry's dashboard estimates. Missing costs and token values are unknown.
- Treat the matched case as the comparison unit when inspecting results. Repetitions on the same layout are correlated. Provider latency, tokenization, cache behavior, model serving changes, and sample sizes limit conclusions. Avoid ranking close results from a small pilot.
- The harness version and manifests freeze the experimental protocol. They do not make live model choices or provider latency deterministic. The deterministic replay checks game transitions from the recorded actions.

Record only real provider data as a baseline. Mock responses and local Sentry transports are workflow checks, not comparative evidence.
