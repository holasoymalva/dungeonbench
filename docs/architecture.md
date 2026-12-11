# Architecture

The dungeon engine is a pure TypeScript package. The CLI depends on the engine and supplies a fixed script. The agent harness wraps the same engine for model runs. The CLI chooses a provider, configures optional tracing, flushes the SDK, and writes the JSON artifact.

## Engine API

- `createGame(fixture, seed)` builds the initial state from a fixed layout and seeded trap placement.
- `observe(state)` projects the initial agent view. After a tool call, use the observation returned by `step` for the action-specific view.
- `step(state, input)` validates the input and returns the next state, observation, and structured events. Engine outputs are immutable and JSON compatible. Transitions share frozen parts of previous states.
- `@dungeonbench/dungeon-engine/solver` exposes the trusted reference search. Import it from tests and fixture validation only.

Coordinates start at zero in the upper left. East increases `x` and south increases `y`. The engine stores tiles in row-major order. Keys, traps, and door changes are represented by cell indices. The engine tracks position, health, inventory, action count, and terminal status.

The event stream records a normalized action followed by its effects and any terminal event. A malformed input is represented by a null action and a stable error. A call after a terminal state emits an error but records no action. Offline replay reconstructs state from the engine version, fixture, seed, and action records, then verifies the events and final result.

## Integration boundaries

| Component        | Boundary                                                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent harness    | Accept model tool calls and return observations with explicit local feedback when needed. Keep the seed, fixture ID, full state, and solver on the trusted side. |
| Benchmark runner | Select comparable cases, apply limits, and record outcomes and measured token usage.                                                                             |
| Telemetry        | Subscribe to run and engine events and correlate them with model and tool calls.                                                                                 |
| API and web      | Stream and render run data for viewers. The engine remains the source of game rules.                                                                             |

The harness prepares a fresh model request from the initial observation and a history of approved tool feedback with subsequent observations. It validates the six tool schemas before calling the engine and handles tool calls in response order. Raw model text and malformed inputs are excluded from the next request. Full state and game events stay on the trusted side.

The run record separates engine events from execution events for model requests, reported usage, tool calls, and termination. Phase 3 uses a typed observer to start and close Sentry spans around the model and tool operations. The telemetry package has no engine dependency. Provider errors are recorded by category. In-progress runs are held in memory, and the CLI writes the record after the harness returns.

The benchmark package expands versioned manifests into matched trials and layout hashes before execution. The CLI supplies provider clients and optional telemetry; the scheduler owns concurrency, resume, and atomic trial publication. Reporting reads those artifacts and does not call a model. See [experiments](experiments.md).

## Static replay viewer

`apps/web` builds a static React application with Vite. Both the CLI and the viewer use `replayRun`. Its browser-safe package entry point accepts an optional frame callback for the initial state and each transition. Both callers verify the regenerated event stream and terminal result using the same engine compatibility rules. The viewer publishes its frames only after verification succeeds. Model adapters, the solver and Sentry stay outside the web bundle.

React owns playback position, speed, the file picker and the accessible action log. Phaser draws the selected engine frame with original isometric stone tiles and pixel sprites. Movement is interpolated visually between recorded positions. Spectators can see the recorded layout. Agent vision uses the observations accumulated through the selected action, including inspected trap information. This switch is a viewer aid. The model boundary remains in the harness.

The bundled artifacts are four hand-scripted game demonstrations. Local CLI and benchmark artifacts can supply recorded model identity, duration, tokens, costs and trace IDs. The viewer makes no requests to a provider or telemetry service and does not persist imported files.

The versioned public export pipeline reads and verifies private experiments through the benchmark package, replaces seeds with equivalent public seeds, and emits allowlisted replays and report statistics. The browser imports only the public contracts and shared replay verifier. Arena syncs reconstructed action frames. Observability reads the local event durations and optional relative offsets. The leaderboard operates on individual verified experiment catalogs.
