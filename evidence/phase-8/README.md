# Phase 8 evidence packet

**Validation date:** 2026-12-10 (Mexico City). The starting commit was `301d61f8fe3afe177f6e037aea90bb4b4c7f205f`. The [GitHub Actions run](https://github.com/holasoymalva/dungeonbench/actions/runs/48682987192) passed for that commit. The Phase 8 working tree was validated locally.

## Verified locally

- Frozen lockfile install, lint, typecheck, format, production compilation, 75 Vitest tests and 6 Playwright tests passed.
- Chromium served the production build under `/dungeonbench/`. Navigation, Arena, the catalog, Open Graph metadata with a test HTTPS origin, license delivery and replay import worked. Page requests stayed on the local origin.
- The exported scripted Cinder Keep run escaped in 24 actions with 2 health in both CLI and browser. This result is a replay parity check.
- The static verifier accepted the 20-file build, including the MIT license, both font notices and the bundle dependency inventory. Test credential values passed to the build were absent from the output. The verifier rejected a stray run JSON and a catalog with an unapproved raw provider field.
- The browser tests cover offline replay import, deterministic result rejection, Arena synchronization, local timing visualization, catalog validation and leaderboard sorting with test data, plus navigation at 390 px.
- The build still warns about the split Phaser chunk, approximately 318 kB compressed.

## Evidence register

| Required evidence                                                 | Status                                                                                                                                                      |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Experiment configuration                                          | [Smoke](../../experiments/smoke.json), [pilot](../../experiments/pilot.json), and [matched pilot](../../experiments/optimization-pilot.json) are versioned. |
| Actual run IDs and replay parity                                  | Pending the approved smoke.                                                                                                                                 |
| Sentry trace and conversation IDs                                 | Pending a real run and remote verification.                                                                                                                 |
| Run latency, model latency, input/output tokens and reported cost | Pending provider measurements. Unknown values stay unknown.                                                                                                 |
| Debugging example                                                 | Pending an observed provider run. The bundled wall collision and door error are scripted demonstrations.                                                    |
| Before/after                                                      | Pending an attributable baseline finding and a matched experiment.                                                                                          |

Record each verified provider run with the code revision, manifest and case ID, provider and exact model, fixture and seed, harness version and strategy, and budgets. Preserve the private artifact and record the run ID, trace ID, conversation ID, outcome, duration, model calls and usage. Record model and tool durations alongside any traced failure. For a debugging claim, save the observed symptom, corresponding spans and action indices, the change motivated by those spans, and the matched outcomes. Mark missing fields and distinguish provider-reported charges from Sentry's cost estimates.

## Operator checklist

1. Configure the provider keys and `SENTRY_DSN` privately. Review the [workload and spend estimate](../../docs/challenge-evidence.md#workload-and-spend-estimate) before authorizing the smoke. Keep the original manifest and exact model.
2. Run and replay the single smoke trial using the [Sentry runbook](../../docs/observability.md#smoke-test-with-a-real-model-and-sentry-project). Open the same file in the browser. Record whether the artifact, CLI, and viewer agree on outcome, action count, health, and failure detail.
3. Verify the remote AI Agents overview, Models, Tools, AI Spans and Conversations. Keep a private evidence copy. Review screenshots and trace links for organization data before sharing.
4. Authorize the pilot separately. Generate the reports and a sanitized public catalog. Keep its results distinct from the smoke and from any test or scripted replay.
5. Scope a harness change only after observing a measurable issue. Retain the original baseline, approve the matched batch separately and record both escape outcomes and measured deltas.

## Screenshots

- [x] [Replay Chamber](../../docs/images/replay-chamber.png), [mobile](../../docs/images/replay-mobile.png) and [Arena](../../docs/images/battle-arena.png) with scripted runs identified.
- [x] [Leaderboard](../../docs/images/leaderboard.png) and [Observability](../../docs/images/observability.png) with the truthful empty states.
- [x] [Methodology](../../docs/images/methodology.png) with the experimental controls.
- [ ] Real smoke result and matching CLI/browser replay.
- [ ] Sentry AI Agents overview, model usage and tool spans for the same trace.
- [ ] Sentry AI Spans and Conversation timeline corroborating the same artifact.
- [ ] Pilot report and matched deltas if an evidence-backed intervention is evaluated.

## Demo video storyboard

| Time    | Shot                                                                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0–10 s  | Show The Cinder Keep and introduce the shared action and token budgets.                                                                                |
| 10–25 s | Step through the scripted door rejection and switch to Agent vision. Label it as a demo.                                                               |
| 25–45 s | Pending smoke. Run the real agent, show the artifact outcome, then replay it and seek to a specific action.                                            |
| 45–65 s | Pending remote verification. Open the matching Sentry trace and conversation, highlight one model call and the related tools, and show measured usage. |
| 65–85 s | Pending pilot and measured comparisons. Explain the finding and show the evidence behind the fix or the unresolved question.                           |

The [DEV article outline](dev-article-outline.md) is ready for the verified observations and approved demo.
