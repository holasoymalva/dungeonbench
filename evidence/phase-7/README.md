# DungeonBench challenge evidence package

## Status

| Item                                 | Status                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Experiment design                    | Fixed cases, budgets, matched variants, versions and reproducible replay.                                         |
| Dry runs                             | Six manifests validated. The planned workloads are in the [challenge evidence](../../docs/challenge-evidence.md). |
| Actual measured results              | Pending. No provider credentials or artifacts were present.                                                       |
| Representative run IDs               | Pending provider smoke and pilot.                                                                                 |
| Trace and conversation IDs           | Pending provider runs and remote Sentry verification.                                                             |
| Optimization findings                | Pending measured baseline. No harness optimization is claimed.                                                    |
| Public deployment and DEV submission | Pending owner approval.                                                                                           |

Use the [benchmark methodology](../../docs/benchmark-methodology.md) for the denominator, missing data, layout repetition and pairing rules.

## Reproduce locally

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dungeonbench benchmark --config experiments/smoke.json --dry-run
pnpm dungeonbench benchmark --config experiments/pilot.json --dry-run
pnpm dungeonbench benchmark --config experiments/optimization-pilot.json --dry-run
pnpm web
```

After the owner approves paid smoke execution and provides configuration privately:

```sh
SENTRY_TRACES_SAMPLE_RATE=1.0 SENTRY_ENVIRONMENT=dungeonbench-smoke \
  pnpm dungeonbench benchmark --config experiments/smoke.json
pnpm dungeonbench report --experiment runs/experiments/smoke
pnpm dungeonbench export --experiment runs/experiments/smoke --out runs/public-smoke.json
```

Open the trial file under `runs/experiments/smoke/trials/` in Replay Chamber. For the pilot and matched experiment, obtain approval and substitute the appropriate manifest and experiment directory. Store raw output privately and add only reviewed aggregate evidence to this package.

## Screenshot checklist

- [x] [Replay Chamber](../../docs/images/replay-chamber.png) and [mobile](../../docs/images/replay-mobile.png) with a clearly labeled scripted replay.
- [x] [Battle Arena](../../docs/images/battle-arena.png) with two scripted routes on the same layout.
- [x] [Leaderboard](../../docs/images/leaderboard.png) showing the provider-results empty state.
- [x] [Observability](../../docs/images/observability.png) showing trace and matched-comparison availability.
- [x] [Methodology](../../docs/images/methodology.png).
- [ ] A real provider outcome and leaderboard backed by the completed pilot.
- [ ] The local waterfall for a real trace, and corresponding Sentry AI Agents and Conversations views with organization details reviewed.
- [ ] A measured baseline-versus-optimized comparison.

## Demo recording storyboard

| Time    | Shot                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 0–10 s  | Show DungeonBench branding, the Cinder Keep and **Every decision costs tokens.**                                               |
| 10–25 s | Step back to the rejected door action, toggle agent vision, and resume the scripted replay.                                    |
| 25–40 s | Compare the scripted routes in Battle Arena, highlighting the shared action clock and final outcomes.                          |
| 40–60 s | Once evidence exists, open the real provider run and show its model and tool spans, measured tokens and matching Sentry trace. |
| 60–75 s | Once measured, show the pilot and matched results with sample sizes, measurements and caveats.                                 |

Known limits include scripted public samples, optional provider cost reporting, versioned replay compatibility and action-only synchronization for older recordings. Repeated layouts and small cohorts constrain any performance conclusions.
