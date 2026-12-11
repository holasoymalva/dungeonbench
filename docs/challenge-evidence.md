# Challenge evidence

The workspace audit found no recorded provider trials, configured provider keys or Sentry DSN, or remote Sentry access. Six experiment manifests were validated in dry-run mode. The phase made zero live provider requests and produced no measured escape rates, token findings, cost or latency findings. There are no representative provider run, trace or conversation IDs. Remote Sentry ingestion remains pending.

## Phase 6 audit

The existing replay chamber, isometric pixel art, step controls, fog of war, library, import validation, favicon, focus styles and reduced motion passed their tests. The phase 6 viewer showed a local event stream and a trace ID when present. Arena, leaderboard, separate observability and methodology views, and a public export path were still missing. Phase 7 adds those surfaces. The renderer's artwork and engine rules stay as originally implemented.

## Approved experiment sequence

| Experiment                      | Planned trials | Distinct layouts | Maximum provider requests |
| ------------------------------- | -------------: | ---------------: | ------------------------: |
| Smoke                           |              1 |                1 |                        24 |
| Pilot                           |              6 |                2 |                       144 |
| Baseline                        |             36 |                6 |                       864 |
| Optimization pilot              |              2 |                1 |                        24 |
| Matched optimization comparison |             32 |                4 |                       768 |
| Ablation                        |              8 |                2 |                       128 |

For the smoke, the pinned model is `openai/gpt-4.1-mini-2025-04-14`. The larger pilot adds Anthropic and Google and uses Easy and Fork. The ceilings count model requests, independently of actual costs.

1. Obtain owner approval for the smoke and configure `OPENAI_API_KEY` and `SENTRY_DSN` in the operator environment. Use the commands in the [local evidence package](../evidence/phase-7/README.md).
2. Replay the resulting trial in the CLI and open it in Replay Chamber. Compare the final state and rejected actions across both views.
3. In Sentry, open **Explore → Agents** and filter by the approved project and `dungeonbench.experiment_id=smoke`. Verify the agent, model and tool spans, the trace ID and conversation ID, and compare timings and model token use to the artifact. Follow the [remote verification steps](observability.md#smoke-test-with-a-real-model-and-sentry-project). Record the run ID, trace ID, conversation ID and what the operator saw. A local flush is insufficient to establish remote ingestion.
4. With separate owner approval and configured keys for all providers, run the pilot. Inspect token distributions, failed calls, repeated actions and observations, movement cycles, latency and context growth. Keep the sample sizes and unknown counts alongside findings.
5. Select structured memory or loop awareness only if the baseline evidence supports the change. Preserve `baseline-v1`, engine rules and matched budgets. Obtain approval for the matched comparison and report escape gains and losses with measured deltas. The existing strategy flags remain available for experiments.

The public demo and screenshots show scripted gameplay and honest empty states. Local tests exercise trace handling with mocks. These checks give no evidence about model performance or remote Sentry ingestion.
