# Sentry Dashboard Screenshot & Trace Verification Checklist

> **Important:** Programmatic Sentry API read access (`SENTRY_AUTH_TOKEN` / Sentry MCP) is not configured in this local environment. The CLI reported `Sentry batch flush: flushed` for the 4-trial `competition-fork-comparison` run, which confirms client-side dispatch only — **not** remote dashboard ingestion. Never fabricate Sentry screenshots; capture all images directly from your authenticated Sentry web UI.

## 1. Exact Trace & Conversation IDs to Inspect (`competition-fork-comparison`)

Filter in Sentry by:
`environment:dungeonbench-competition dungeonbench.experiment_id:competition-fork-comparison`

| Seed         | Variant                           | Termination        | Total Tokens | Trace ID                           | Conversation ID                        |
| :----------- | :-------------------------------- | :----------------- | -----------: | :--------------------------------- | :------------------------------------- |
| `baseline-a` | `baseline-v1`                     | `token_budget`     |       30,020 | `f38fef89adbb4a0f98371fcb1374cd53` | `dbeb8ad4-0e00-4573-b8bd-62193ab46465` |
| `baseline-a` | `optimized-v1` (`compactHistory`) | `model_turn_limit` |       20,427 | `b3bfaefcc4504debad8eb485343756de` | `818e44fe-2768-4227-8862-cc0b699b6977` |
| `baseline-f` | `baseline-v1`                     | `token_budget`     |       30,085 | `902c29a82aad41e2b5f2eb2e94320696` | `b9a391f4-659e-48fa-b9c9-700b47f4392f` |
| `baseline-f` | `optimized-v1` (`compactHistory`) | `model_turn_limit` |       20,705 | `2c2e10053bf848c7858f9d72123809a9` | `b828dee8-56b9-4d3f-916e-bc2e576c70c5` |

### Direct Sentry UI URL Templates (replace `<your-org>` with your Sentry org slug)

- **AI Agents Overview:** `https://<your-org>.sentry.io/insights/ai/agents/`
- **Baseline Trace (`baseline-a`):** `https://<your-org>.sentry.io/explore/traces/trace/f38fef89adbb4a0f98371fcb1374cd53/`
- **Optimized Trace (`baseline-a`):** `https://<your-org>.sentry.io/explore/traces/trace/b3bfaefcc4504debad8eb485343756de/`
- **Baseline Trace (`baseline-f`):** `https://<your-org>.sentry.io/explore/traces/trace/902c29a82aad41e2b5f2eb2e94320696/`
- **Optimized Trace (`baseline-f`):** `https://<your-org>.sentry.io/explore/traces/trace/2c2e10053bf848c7858f9d72123809a9/`

## 2. Historical Trace IDs (Optional Recovery Check)

- Historical successful smoke trace: `5fc60f0d40f2478dbcf36dd9a3b37c4c`
- Historical initial failed smoke trace: `93936823c5384368a9ca0db2f5fc58ab`

## 3. Required Screenshots to Capture & Save

Save redacted, high-resolution PNGs under `docs/images/competition/sentry/`:

- [ ] `docs/images/competition/sentry/sentry-ai-agents-overview.png` — AI Agents Overview showing `DungeonBench` runs in `dungeonbench-competition`.
- [ ] `docs/images/competition/sentry/sentry-trace-baseline.png` — Trace `f38fef89adbb4a0f98371fcb1374cd53` showing `gen_ai.invoke_agent`, 18 `gen_ai.chat` spans (input tokens growing 386 → 2,870), sibling `gen_ai.execute_tool` spans, and the final skipped move at `token_budget`.
- [ ] `docs/images/competition/sentry/sentry-trace-optimized.png` — Trace `b3bfaefcc4504debad8eb485343756de` showing `dungeonbench.compaction_applied=true`, `dungeonbench.total_compaction_saved_bytes=105411`, `dungeonbench.compacted_turns=23`, and 24 completed turns.
- [ ] `docs/images/competition/sentry/sentry-conversation-timeline.png` — Conversations view for `818e44fe-2768-4227-8862-cc0b699b6977` (or `dbeb8ad4-0e00-4573-b8bd-62193ab46465`) showing span correlation with prompt/response capture off, plus a failed `gen_ai.execute_tool` span (`invalid_action`).

After saving those PNGs, re-run `./evidence/competition/video/build-video.sh` to automatically swap the placeholder card in `evidence/competition/video/dungeonbench-demo-90s.mp4` with your authentic Sentry trace screenshot!

## 4. Redaction Checklist

- [ ] Blur/crop organization slug, email, or account name in top bar and URL bar.
- [ ] Confirm no `SENTRY_DSN`, `OPENAI_API_KEY`, or internal project IDs appear.
- [ ] Verify token counts in Sentry match `evidence/competition/EVIDENCE_REPORT.md`.
