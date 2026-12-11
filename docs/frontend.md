# Frontend

DungeonBench uses a static React and Vite application with the original isometric Phaser renderer. The five views share the chamber's dark stone, gold accents, pixel type, and monospace instrumentation. Navigation uses hash links, so static hosts can serve deep links without rewrite rules.

| View           | Purpose                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Replay Chamber | Seek verified game actions, switch between spectator and agent vision, and load a local run JSON.                                                                        |
| Battle Arena   | Compare two or three recordings and play, pause, restart, seek, or change their speed together. Two recordings of The Cinder Keep show the controls without model calls. |
| Leaderboard    | Read sortable statistics for one completed provider experiment. Pending trials and missing measurements are displayed separately.                                        |
| Observability  | Read local model and tool timings, token use, diagnostics, trace correlation IDs, and paired experiment deltas when recorded.                                            |
| Methodology    | Explain controlled cases, the denominator for escape rate, and the limits of the comparisons.                                                                            |

## Replay clocks

In **Recorded action** mode, columns advance by engine action index. A run that ends early holds its final frame. In **Recorded elapsed time** mode, each column advances when its tool call completed relative to its own start. Elapsed mode requires a valid offset and duration for every recorded action and a run duration. Runs without a complete action clock remain comparable by action index. These views present recordings.

Arena checks the engine, reconstructed initial layout and health, action cap, token cap, model-turn cap, timeout, source, and harness version. Model and strategy may differ. The first run defines the required match. Scripted demonstrations can be compared with one another.

## Local trace visualization

The waterfall uses monotonic time offsets recorded by the harness. For older artifacts with durations alone, it lays those durations out consecutively in execution order and labels the omitted gaps. Run-level token totals and context changes describe the whole run. Interrupted model calls remain visible. Open a configured Sentry link by replacing a trace ID in an HTTPS Sentry URL with `{traceId}` and entering it locally in the Observability tab. The configuration is held in browser memory.

## Artwork and licenses

DungeonBench's sprites, fixtures, icon and isometric renderer were authored in this repository. Pixelify Sans and IBM Plex Mono are bundled under their respective SIL Open Font Licenses, included in `apps/web/public/licenses/`. The production dependency license inventory is emitted to `apps/web/dist/licenses/dependencies.md`. DungeonBench is licensed under the [MIT License](../LICENSE).
