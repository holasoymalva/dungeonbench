# Benchmark design

A run is defined by the engine version, fixture ID, and seed. Numeric and string seeds with the same string representation are equivalent. The seed controls which candidate cells contain traps. Topology, spawn, and default action budget are fixed by fixture. A benchmark manifest may explicitly set the action budget. The same run definition and action sequence reproduce the same states, observations, and event order.

## Phase 1 fixtures

| Fixture | Action budget | Health | Design                                                                  |
| ------- | ------------: | -----: | ----------------------------------------------------------------------- |
| Easy    |            16 |      3 | Corridor with one key and one locked door                               |
| Medium  |            32 |      1 | Branching paths, one lock, and one optional trap in either of two cells |
| Hard    |            34 |      3 | Two keys and two locks, with two active traps chosen from three cells   |

The deterministic reference solver searches valid moves, door openings, and pickups in breadth-first order. It uses the full state and returns a shortest route in action count within budget or null. The fixture tests exercise all six distinct layouts that seeds can produce across the three fixtures. Solvability under full information does not establish performance under partial observation.

## Rules

| Action            | Effect                                                                         |
| ----------------- | ------------------------------------------------------------------------------ |
| `look_around`     | Returns the current tile and its four orthogonal neighbors within the map.     |
| `move`            | Moves one tile in a cardinal direction. Walls and locked doors block movement. |
| `inspect`         | Reports an active trap on the current tile or a tile one step away.            |
| `pick_up`         | Collects a key from the current tile once.                                     |
| `open_door`       | Opens an adjacent locked door and consumes one interchangeable key.            |
| `check_inventory` | Reports the number of keys carried.                                            |

Every call in a live run consumes an action, including information requests and invalid input. Any successful move onto an active trap deals one damage and spends the trap. Reaching the exit alive wins, including on the last allowed action. Otherwise, zero health or exhaustion of the action budget ends the run in failure. Calls after the run ends preserve the terminal state and action count.

All observations report position, health, remaining actions, status, and visible tiles. Loose keys are visible on those tiles. Inspection reveals trap status only for the chosen local tile, and inventory count is returned only by `check_inventory`. The observation omits map dimensions, seed, fixture ID, and history. An agent can infer geometry from what it has already explored.

## Phase 4 branching layouts

| Fixture      | Default action budget | Health | Design                                                                                |
| ------------ | --------------------: | -----: | ------------------------------------------------------------------------------------- |
| `fork-v1`    |                    40 |      2 | A key detour, a locked crossing, side branches, and two candidate trap locations      |
| `gallery-v1` |                    48 |      2 | Three connected sections, two keys and doors, loops, and two candidate trap locations |

The solver verifies both trap placements for each added layout. The fixture identifiers pin topology and candidate positions. Legacy replays keep their original maps and fixture budgets. See [benchmark methodology](benchmark-methodology.md).

## Evaluation

Compare agents on the same versioned cases with the same tool schema and budgets. Record escape status, terminal cause, tool calls, valid moves, errors, latency, and measured provider usage. Keep token and action counts distinct. Difficulty labels are design categories until they can be calibrated with real runs. The scripted demo and solver are environment checks and do not produce model benchmark results.
