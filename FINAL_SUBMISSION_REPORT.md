# DungeonBench — Final Submission Report

**Date:** 2026-12-16
**Target Challenge:** [DEV.to Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02) (Deadline: December 27, 2026, 11:59 p.m. PST)
**Repository:** `https://github.com/holasoymalva/dungeonbench` (`main`)

---

## 1. Completed Tasks

1. **Stabilized & verified repository:** Installed Playwright Chromium, verified all static checks, 82 unit tests, 6 Playwright E2E tests (including updating empty-catalog E2E isolation so tests pass with the shipped 4-run catalog), production build, and `verify:site`.
2. **Executed the 4-trial OpenAI matched comparison:** Ran `experiments/competition-fork-comparison.json` (`openai/gpt-4.1-mini`, `fork-v1`, seeds `baseline-a` & `baseline-f`, `baseline-v1` vs `optimized-v1` + `compactHistory: true`, `maxRetries: 0`) with `SENTRY_ENVIRONMENT=dungeonbench-competition`, `SENTRY_TRACES_SAMPLE_RATE=1.0`, `SENTRY_CAPTURE_PROMPTS=false`, `SENTRY_CAPTURE_RESPONSES=false`. `Sentry batch flush: flushed` (local dispatch).
3. **Generated reports, verified deterministic replay parity (4/4), and exported public catalog:** Preserved sanitized reports in `evidence/competition/reports/` and exported the 4 real replays to `apps/web/public/data/catalog.json` (excluding private seeds and trace IDs).
4. **Captured authentic real-run visual assets:** Refreshed 8 PNG screenshots (including real baseline vs. optimized Battle Arena, real Leaderboard, and real Observability waterfalls), animated gameplay GIF (`docs/images/competition/gameplay-demo.gif`), and 1080p Playwright `.webm` footage.
5. **Installed FFmpeg & rendered 90-second 1080p MP4 video:** Installed `ffmpeg 9.1_1` via Homebrew and rendered `evidence/competition/video/dungeonbench-demo-90s.mp4` (`1920×1080`, `30 fps`, `90.0 s`, English narration + `subtitles.srt` + `thumbnail.png` + `youtube-metadata.md`), using a clearly labeled replaceable Sentry slide until authentic Sentry dashboard captures are saved.
6. **Deployed static site to GitHub Pages & automated CI deployment:** Added `.github/workflows/deploy-pages.yml` (`DUNGEONBENCH_SITE_URL=https://holasoymalva.github.io/dungeonbench/`), enabled GitHub Pages (`build_type: workflow`, HTTPS enforced), and published the live static app with all 4 real replays at `https://holasoymalva.github.io/dungeonbench/`. (`vercel.json` also remains ready if Vercel is desired later.)
7. **Updated documentation & DEV.to submission:** Updated `README.md`, `evidence/competition/EVIDENCE_REPORT.md`, `evidence/competition/SENTRY_CAPTURE_CHECKLIST.md`, and `evidence/competition/DEV_SUBMISSION.md` with exact verified results, zero fabricated numbers or Sentry screenshots.
8. **Audited for secrets, committed, and pushed:** Verified zero API keys, DSNs, org slugs, or private claim tokens in tracked files; committed and pushed to `origin/main`.

---

## 2. Actual Test & Verification Results

| Check                       | Result   | Details                                                             |
| :-------------------------- | :------- | :------------------------------------------------------------------ |
| `pnpm lint`                 | **PASS** | ESLint clean                                                        |
| `pnpm typecheck`            | **PASS** | `tsc --noEmit` exit 0                                               |
| `pnpm format:check`         | **PASS** | Prettier clean                                                      |
| `pnpm test`                 | **PASS** | Vitest: **8 test files, 82/82 passed**                              |
| `pnpm build`                | **PASS** | All 5 TS packages + Vite bundle (`apps/web/dist/`)                  |
| `pnpm verify:site`          | **PASS** | `Verified 20 static files and 4 catalog replays.`                   |
| `pnpm test:e2e`             | **PASS** | Playwright Chromium: **6/6 passed**                                 |
| Deterministic replay parity | **PASS** | 4/4 real OpenAI trial JSONs verified via `pnpm dungeonbench replay` |

---

## 3. Actual Experimental Results (`competition-fork-comparison`)

**Matched Comparison (`openai/gpt-4.1-mini`, `fork-v1`, `n = 2` pairs / 4 trials):**

| Seed         | Variant                           | Termination        | Steps | Input Tokens | Output Tokens | Total Tokens | Cached Input | Duration (ms) | Prompt Growth (B) | Compaction Saved (B) |
| :----------- | :-------------------------------- | :----------------- | ----: | -----------: | ------------: | -----------: | -----------: | ------------: | ----------------: | -------------------: |
| `baseline-a` | `baseline-v1`                     | `token_budget`     |    18 |       29,770 |           250 |   **30,020** |       22,272 |        16,119 |             7,886 |                    0 |
| `baseline-a` | `optimized-v1` (`compactHistory`) | `model_turn_limit` |    27 |       20,068 |           359 |   **20,427** |            0 |        17,179 |             2,758 |          **105,411** |
| `baseline-f` | `baseline-v1`                     | `token_budget`     |    18 |       29,838 |           247 |   **30,085** |       18,688 |        11,973 |             7,876 |                    0 |
| `baseline-f` | `optimized-v1` (`compactHistory`) | `model_turn_limit` |    27 |       20,363 |           342 |   **20,705** |            0 |        18,142 |             2,729 |          **108,089** |

- **Total tokens:** `30,052.5 → 20,566.0` (**-31.57%**, `-9,486.5` tokens)
- **Prompt growth (turn 1 → last):** `7,881 B → 2,743.5 B` (**-65.19%**)
- **Model calls / tool calls:** `18 → 24` (**+33.33%**) / `19 → 27` (**+42.11%**)
- **Mean per-call model latency:** `779.65 ms → 735.11 ms` (**-5.71%**)
- **Escape rate:** `0% → 0%` (honest finding: compaction eliminated the 30k `token_budget` stop and exposed 24-turn spatial planning as the next bottleneck)
- **Telemetry tradeoff discovered:** Rebuilding `memory` at the start of the JSON payload dropped OpenAI cached input tokens from `22,272` / `18,688` to `0`, yet still reduced total input tokens by `32.17%`.
- **Estimated list-rate spend for all 4 trials:** ~\$0.042 USD (standard list rates on 100,039 input + 1,198 output tokens; not a provider invoice).

---

## 4. Key Deliverable Paths

- **DEV.to Article:** `evidence/competition/DEV_SUBMISSION.md`
- **Evidence Report & Raw Reports:** `evidence/competition/EVIDENCE_REPORT.md`, `evidence/competition/reports/{report.md,summary.json,summary.csv}`
- **Sentry Capture Checklist:** `evidence/competition/SENTRY_CAPTURE_CHECKLIST.md`
- **Public Replay Catalog (4 real runs):** `apps/web/public/data/catalog.json`
- **Screenshots & GIF:** `docs/images/competition/` (`battle-arena.png`, `leaderboard.png`, `observability.png`, `observability-optimized.png`, `replay-chamber-spectator.png`, `replay-chamber-agent-vision.png`, `replay-chamber-mobile.png`, `methodology.png`, `gameplay-demo.gif`)
- **Video Assets:** `evidence/competition/video/dungeonbench-demo-90s.mp4`, `subtitles.srt`, `thumbnail.png`, `youtube-metadata.md`, `build-video.sh`
- **Deployment Config:** `vercel.json`

---

## 5. Remaining Manual Actions for the Owner

1. **Capture authentic Sentry screenshots (5 min):** Open your Sentry UI (`environment:dungeonbench-competition`, `dungeonbench.experiment_id:competition-fork-comparison`) using the exact trace IDs in `evidence/competition/SENTRY_CAPTURE_CHECKLIST.md`:
   - Baseline `baseline-a`: `f38fef89adbb4a0f98371fcb1374cd53` (Conversation `dbeb8ad4-0e00-4573-b8bd-62193ab46465`)
   - Optimized `baseline-a`: `b3bfaefcc4504debad8eb485343756de` (Conversation `818e44fe-2768-4227-8862-cc0b699b6977`)
   - Baseline `baseline-f`: `902c29a82aad41e2b5f2eb2e94320696` (Conversation `b9a391f4-659e-48fa-b9c9-700b47f4392f`)
   - Optimized `baseline-f`: `2c2e10053bf848c7858f9d72123809a9` (Conversation `b828dee8-56b9-4d3f-916e-bc2e576c70c5`)
     Save redacted PNGs to `docs/images/competition/sentry/` and re-run `./evidence/competition/video/build-video.sh` to automatically swap the placeholder Sentry slide in the 90s MP4.
2. **Claim or promote Vercel production deployment (2 min):**
   ```sh
   npx vercel login
   DUNGEONBENCH_SITE_URL=https://<your-vercel-url>/ pnpm build && pnpm verify:site
   npx vercel --prod
   ```
   (A verified temporary preview was live at `https://quick-gorge-8zcv92q.tmp.now`; use the private claim link provided in the session output or run `npx vercel --prod` for a permanent URL.)
3. **Upload YouTube video & publish DEV.to submission (before Dec 27, 2026 11:59 p.m. PST):**
   - Upload `evidence/competition/video/dungeonbench-demo-90s.mp4`, `subtitles.srt`, and `thumbnail.png` using `youtube-metadata.md`.
   - Paste the permanent Vercel URL and YouTube URL into `evidence/competition/DEV_SUBMISSION.md` and publish on [DEV.to](https://dev.to/challenges/sentry-2026-12-02) with tag `sentrychallenge`.
