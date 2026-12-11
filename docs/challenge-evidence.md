# Challenge evidence

## Phase 8 status

The 2026-12-10 audit found no saved provider trials or reports, no configured provider keys or Sentry DSN, and no supplied remote Sentry access. The checked-in public catalog contains zero trials. The four demo recordings are scripted. Dry runs made zero provider calls. No measured provider results, optimization gains, remote traces or conversation IDs are available.

| Check                       | Verified result                                                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository                  | Starting revision `301d61f` matches GitHub `main`.                                                                                                                      |
| GitHub Actions              | The workflow passed lint, types, tests, build, formatting and Playwright for `301d61f`. [CI run](https://github.com/holasoymalva/dungeonbench/actions/runs/48682987192) |
| Local production validation | See the [Phase 8 evidence packet](../evidence/phase-8/README.md).                                                                                                       |
| Price and workload          | Dry-run workloads and published rates are documented below.                                                                                                             |
| Live evidence               | The smoke, pilot, optimization comparison, and remote Sentry verification are pending.                                                                                  |

DEV asks for Sentry evidence of model calls, tool calls and token usage, a debugging write-up with Sentry screenshots, and a video or working demo. Its published deadline is December 27, 2026 at 11:59 p.m. PST. The local article outline follows the official template. [Challenge rules and template](https://dev.to/challenges/sentry-2026-12-02)

## Validated workloads

| Manifest                        | Planned trials | Distinct layouts | Maximum provider requests |
| ------------------------------- | -------------: | ---------------: | ------------------------: |
| Smoke                           |              1 |                1 |                        24 |
| Pilot                           |              6 |                2 |                       144 |
| Baseline                        |             36 |                6 |                       864 |
| Optimization pilot              |              2 |                1 |                        24 |
| Matched optimization comparison |             32 |                4 |                       768 |
| Ablation                        |              8 |                2 |                       128 |

The smoke uses Easy, seed `demo-v1`, 16 actions and `openai/gpt-4.1-mini-2025-04-14`. The pilot repeats Easy and Fork once per provider using seed `baseline-a` and a 40-action cap. Both run sequentially with 30,000 measured tokens, up to 24 model turns and a 120-second timeout per trial. The manifests use engine `0.2.0` and harness `0.4.0`. OpenAI plans to retire the pinned GPT-4.1 mini snapshot on January 14, 2027. Confirm account access for the approved smoke. If unavailable, version a new manifest for the replacement. [OpenAI deprecation schedule](https://developers.openai.com/api/docs/deprecations)

## Workload and spend estimate

The smoke estimate is **USD $0.0192**. The three-provider pilot estimate is **USD $0.0792**. This is a planning scenario at 30,000 total tokens per trial, assuming 80% uncached input and 20% output. Prices are standard text rates checked 2026-12-10. Each pilot provider has two trials.

| Provider and model                                                                                  | USD per 1M input | USD per 1M output | Pilot estimate |
| --------------------------------------------------------------------------------------------------- | ---------------: | ----------------: | -------------: |
| [OpenAI GPT-4.1 mini snapshot](https://developers.openai.com/api/docs/models/gpt-4.1-mini)          |            $0.40 |             $1.60 |        $0.0384 |
| [Anthropic Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/pricing)              |            $0.10 |             $0.50 |        $0.0108 |
| [Google Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) |            $0.25 |             $1.50 |        $0.0300 |

Pricing all 30,000 tokens at each model's output rate gives **USD $0.048** for smoke and **USD $0.216** for pilot as an output-price sensitivity case. Actual usage, tier and charges may differ. The manifests return `estimatedUsdForPlan: null` and have no configured dollar cap. The harness checks the token budget after a model response, so a final request can exceed 30,000 tokens. Approve the smoke and pilot separately.

## Next evidence to capture

1. Configure credentials privately and approve the smoke. Follow the [operator runbook](observability.md#smoke-test-with-a-real-model-and-sentry-project) to preserve the artifact and verify CLI, browser and Sentry agreement.
2. After separate approval, execute the pilot. Record usage, latency, failures, repeated observations and movement cycles, including sample sizes and missing counts. Generate reports and an approved sanitized catalog.
3. Change the harness only if measured traces identify a concrete bottleneck. Preserve `baseline-v1` and use matched versions, cases and budgets. Compare escape gains and losses alongside resource usage.
4. Finish the [evidence checklist, storyboard and DEV outline](../evidence/phase-8/README.md). Publication and deployment require owner approval.
