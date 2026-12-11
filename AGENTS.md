# DungeonBench engineering conventions

- Follow the current phase and its acceptance criteria. Phase 7 adds comparison, reporting and observability to the static viewer in `apps/web`. Keep game mechanics in the engine and reuse the shared replay verifier. Select game-facing changes only after inspecting real, attributable baseline evidence.
- Use strict TypeScript and ESM. Use `.js` extensions in relative imports that will be emitted by TypeScript.
- Keep the engine independent of I/O, model SDKs, rendering, databases, and telemetry. State transitions must depend only on the input state and action.
- Keep the full state, seed, fixture definitions, event stream, and reference solver on the trusted side. Send the agent only the observation and any explicitly allowlisted action feedback.
- Represent tool input with the `AgentAction` contract and validate runtime input at the engine boundary. Keep state, observations, and events JSON compatible.
- Specify rule changes in the benchmark design and add behavioral tests when they change action costs, observation visibility, failure conditions, or fixture solvability.
- Record actual measurements when model experiments are introduced. Keep private run artifacts outside the web build and use the validated public export pipeline for publication. Identify scripted runs as demonstrations.
- Before handing off a change, run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm format:check`. For viewer changes, also run `pnpm test:e2e`.

For telemetry conventions, see [observability](docs/observability.md). See [architecture](docs/architecture.md) and [benchmark design](docs/benchmark-design.md).
