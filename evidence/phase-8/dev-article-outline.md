# Every decision costs tokens — tracing a dungeon-playing AI agent

Draft outline for the [DEV Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02). Use the official submission template and the `sentrychallenge` tag upon owner-approved submission.

## What I Built

Describe the deterministic dungeon, six allowed actions, limited local observations and the action/token budgets. Introduce DungeonBench as a reproducible evaluation, with the exact model and harness version used for the published experiment.

## Demo

Insert an approved video or working public link. Open the scripted run first to explain the controls, then show the verified provider run. Include the offline playback instructions so judges can inspect an exported recording without provider keys.

## Code

Link the repository and exact evaluated revision. Link the manifest, approved sanitized catalog, benchmark methodology and commands to reproduce. Credit Phaser, the fonts and the Sentry SDK.

## How I Traced My Agent with Sentry

Show the agent invocation, model turns and tool-call spans, linked by run and conversation IDs. Explain measured token accounting, failed-tool classification and content-capture settings. Link to the applicable run and describe what is visible in AI Agents, AI Spans and Conversations.

## What the Traces Showed

Pending live evidence. Include observed result, input/output tokens, duration and reported cost when available. Explain one concrete failure using its tool span and replay frame. Include any evidence-backed change, the matched results and tradeoffs. If the experiment is inconclusive, state why and give the sample size.

## Traces and Screenshots

Pending remote verification. Include approved screenshots from Sentry showing the same trace in Models, Tools, AI Spans and Conversations, plus the matching frame in DungeonBench. Check the IDs and redact private organization details or content before export.

## Bonus

Include an observed replay/conversation insight, broken tool call, or redundant token use only when it can be traced to an actual run.
