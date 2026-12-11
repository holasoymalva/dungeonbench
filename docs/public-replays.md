# Public replays and reports

The version 1 export format has either a single replay (`publicVersion: 1`) or an experiment catalog (`kind: dungeonbench-catalog`). Both remain static JSON. The catalog contains verified replay records and, for provider experiments, an allowlisted report derived from the frozen manifest and saved trials. Mock and scripted catalogs carry their provenance and have no leaderboard report.

```sh
pnpm build
pnpm dungeonbench export --scripted apps/web/src/demos/fork-v1.json \
  --out runs/public-cinder-keep.json
pnpm dungeonbench replay runs/public-cinder-keep.json
pnpm dungeonbench export --experiment runs/experiments/smoke \
  --out runs/public-smoke.json
```

Export verifies the original game events and final result, finds a canonical public seed that reproduces the identical initial map (including trap placement), and verifies the exported replay. The initial layout and action history are intentionally reproducible, so publish only fixtures and runs approved for disclosure. Exports are written to new files.

The exporter emits an allowlist of game events, model and harness labels, budgets, measured usage, selected diagnostics, ordered timings and result. It omits prompts, responses, provider errors and raw requests, credentials, environment or project identity, timestamps, original seeds, trial IDs and layout hashes. Public run IDs are opaque. Opt in to publishing trace and conversation IDs with `--include-trace` on an experiment export. Review correlation IDs for disclosure before distributing the file.

**Load replay** opens a single replay or a trusted CLI record. **Load catalog** opens a versioned experiment export. The browser checks schema, experiment counts, sample membership, versions, source and deterministic replay. Provider provenance comes from the operator's verified experiment snapshot. A catalog is a shareable file, without cryptographic provenance or proof of live Sentry delivery. Distribute catalogs through a trusted release channel. The ranking view keeps experiments separate and waits for their frozen cohort to be complete.

The checked-in public catalog is empty. Four verified, sanitized scripted runs are bundled in the source for offline playback. The Arena compares two of them. Browser imports stay in memory and accept catalogs up to 16 MiB and single replay files up to 4 MiB. Version 1 catalogs support up to 256 runs and replays up to 4,096 game events.
