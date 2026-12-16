# DungeonBench — Sanitized Competition Evidence Package

This directory preserves all public-safe, sanitized evidence for the [DEV.to Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02) outside the gitignored `runs/` directory. Private raw trial artifacts (which contain private seeds and raw execution logs) stay under `runs/` and are never published.

## Contents

| Artifact                      | Path                                                                                     | Status                                                                                                                                                         |
| :---------------------------- | :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frozen competition manifest   | [`manifest-competition-fork-comparison.json`](manifest-competition-fork-comparison.json) | Ready & dry-run verified                                                                                                                                       |
| Structured evidence report    | [`EVIDENCE_REPORT.md`](EVIDENCE_REPORT.md)                                               | Verified pilot metrics included; 4-trial live cells pending approved run                                                                                       |
| Sentry UI capture checklist   | [`SENTRY_CAPTURE_CHECKLIST.md`](SENTRY_CAPTURE_CHECKLIST.md)                             | Ready for owner manual Sentry capture                                                                                                                          |
| DEV.to article submission     | [`DEV_SUBMISSION.md`](DEV_SUBMISSION.md)                                                 | Complete draft with explicit placeholders for pending live numbers, Sentry screenshots & URLs                                                                  |
| Playwright capture script     | [`scripts/capture-assets.mjs`](scripts/capture-assets.mjs)                               | Verified; re-run after catalog export to update all screenshots & clips                                                                                        |
| Public replay catalog         | [`../../apps/web/public/data/catalog.json`](../../apps/web/public/data/catalog.json)     | Currently empty (`runs: []`); populate via `pnpm dungeonbench export` after approved run                                                                       |
| Competition screenshots & GIF | [`../../docs/images/competition/`](../../docs/images/competition/)                       | 7 PNG screenshots + 1 animated gameplay GIF captured via Playwright                                                                                            |
| Video production pipeline     | [`video/`](video/)                                                                       | `subtitles.srt`, `youtube-metadata.md`, `thumbnail.png`, `closing-card.png`, placeholder Sentry cards, `build-video.sh`, and raw 1080p Playwright `.webm` clip |
| Vercel deployment config      | [`../../vercel.json`](../../vercel.json)                                                 | Ready for static deployment of `apps/web/dist/`                                                                                                                |

## Reproduction Commands

```sh
# 1. Verify full local test & build suite (free)
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm verify:site && pnpm format:check && pnpm test:e2e

# 2. Dry-run the 4-trial matched experiment (free)
pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json --dry-run

# 3. Execute live experiment (REQUIRES OWNER APPROVAL — est. $0.0768 USD, cap $0.10)
SENTRY_ENVIRONMENT=dungeonbench-competition \
SENTRY_TRACES_SAMPLE_RATE=1.0 \
SENTRY_CAPTURE_PROMPTS=false \
SENTRY_CAPTURE_RESPONSES=false \
  pnpm dungeonbench benchmark --config experiments/competition-fork-comparison.json

# 4. Generate report, verify replay parity, export public catalog, and refresh screenshots
pnpm dungeonbench report --experiment runs/experiments/competition-fork-comparison
for f in runs/experiments/competition-fork-comparison/trials/*.json; do
  pnpm dungeonbench replay "$f" > /dev/null && echo "OK: $f"
done
pnpm dungeonbench export \
  --experiment runs/experiments/competition-fork-comparison \
  --out apps/web/public/data/catalog.json
pnpm build && pnpm verify:site
node evidence/competition/scripts/capture-assets.mjs
```
