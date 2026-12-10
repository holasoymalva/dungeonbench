# DungeonBench

**Every decision costs tokens.**

DungeonBench is a reproducible benchmark for autonomous agents navigating a dungeon under a limited budget. Phase 1 ships a deterministic TypeScript environment and a scripted terminal demo. The demo runs locally without API keys or external services.

## Quick start

Use Node.js 22.13 or later and pnpm 11.5.0.

```sh
pnpm install
pnpm demo
```

The demo plays the easy fixture with seed `demo-v1`. It shows a wall collision, a locked door, key collection, and a successful escape in 12 actions.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

Use `pnpm install --frozen-lockfile` to install the versions recorded in the lockfile.

## Workspace

| Location                                                                                | Role                                                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `packages/dungeon-engine`                                                               | Pure game rules, fixed fixtures, observation types, and a reference solver under the `/solver` entry point |
| `apps/cli`                                                                              | Scripted terminal demo                                                                                     |
| `packages/agent-harness`, `packages/benchmark`, `packages/telemetry`, `packages/shared` | Reserved packages for model tools, experiment orchestration, observability, and shared contracts           |
| `apps/api`, `apps/web`                                                                  | Reserved applications for serving runs and presenting them                                                 |

See [architecture](docs/architecture.md), [benchmark design](docs/benchmark-design.md), and [engineering conventions](AGENTS.md).

Phase 1 measures the action budget only. Seeds select trap positions within fixed layouts, and difficulty labels describe layout and rules. Model runs, token accounting, and trace collection are later phases.
