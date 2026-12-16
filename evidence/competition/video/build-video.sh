#!/usr/bin/env bash
set -euo pipefail

# Builds a 1920x1080 90-second MP4 demo video from authentic DungeonBench Playwright
# screenshots and authentic Sentry screenshots (or clearly labeled placeholder
# cards when Sentry screenshots have not yet been captured).

ROOT_DIR="$(cd "$(dirname "$0")/../../.." && pwd)"
VIDEO_DIR="$ROOT_DIR/evidence/competition/video"
IMG_DIR="$ROOT_DIR/docs/images/competition"
SENTRY_DIR="$IMG_DIR/sentry"
OUT_MP4="$VIDEO_DIR/dungeonbench-demo-90s.mp4"
SRT_FILE="$VIDEO_DIR/subtitles.srt"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ERROR: ffmpeg is not installed. Install it with: brew install ffmpeg" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# Generate English narration using macOS `say` if no custom voiceover exists
AUDIO_FILE="$VIDEO_DIR/voiceover.m4a"
if [[ ! -f "$AUDIO_FILE" ]]; then
  if command -v say >/dev/null 2>&1; then
    say -v Samantha -r 160 -o "$TMP_DIR/narration.aiff" \
      "What happens when you trap an AI agent inside a dungeon? This is DungeonBench, where every single decision costs tokens. The rules are deterministic: six tools, limited health, locked doors, hidden traps, and a strict thirty thousand token budget. The agent only sees local tiles, never the full map, never the seed, and never the solver. In Replay Chamber, we inspect real autonomous runs, step through rejected actions, and toggle Agent Vision. In Battle Arena, we compare baseline and optimized GPT-4.1-mini agents side by side on The Cinder Keep. Manual Sentry Agent Tracing instruments every invoke agent root, model chat turn, and sibling tool span. Traces exposed quadratic prompt growth: baseline hit the thirty thousand token wall in eighteen turns, growing seven point eight kilobytes per run. Deterministic history compaction cut total tokens by thirty one point six percent and prompt growth by sixty five point two percent across matched pairs. Optimized runs completed all twenty four turns with forty two percent more actions, shifting the bottleneck from tokens to planning. Every replay verifies deterministically in your browser with zero API keys required. DungeonBench. Every decision costs tokens."
    ffmpeg -y -i "$TMP_DIR/narration.aiff" -af "apad=whole_dur=90" -c:a aac -b:a 192k -t 90 "$TMP_DIR/audio.m4a" >/dev/null 2>&1
    AUDIO_FILE="$TMP_DIR/audio.m4a"
  else
    ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=stereo -t 90 -c:a aac "$TMP_DIR/audio.m4a" >/dev/null 2>&1
    AUDIO_FILE="$TMP_DIR/audio.m4a"
  fi
fi

# Use authentic Sentry screenshots when present; otherwise use clearly labeled placeholder cards
SENTRY_SLIDE_1="$SENTRY_DIR/sentry-trace-baseline.png"
if [[ ! -f "$SENTRY_SLIDE_1" ]]; then
  SENTRY_SLIDE_1="$VIDEO_DIR/placeholder-sentry-trace.png"
fi

# 7 storyboard segments totaling 90 seconds (1920x1080 @ 30fps):
#  0-10s: Hook (thumbnail.png)
# 10-25s: Rules & Agent Vision (replay-chamber-agent-vision.png)
# 25-35s: Replay Chamber (replay-chamber-spectator.png)
# 35-45s: Battle Arena real comparison (battle-arena.png)
# 45-65s: Sentry Agent Tracing (authentic Sentry capture or clearly labeled placeholder)
# 65-80s: Verified Baseline vs Optimized Leaderboard & Metrics (leaderboard.png)
# 80-90s: Closing Card (closing-card.png)

ffmpeg -y \
  -loop 1 -t 10 -i "$VIDEO_DIR/thumbnail.png" \
  -loop 1 -t 15 -i "$IMG_DIR/replay-chamber-agent-vision.png" \
  -loop 1 -t 10 -i "$IMG_DIR/replay-chamber-spectator.png" \
  -loop 1 -t 10 -i "$IMG_DIR/battle-arena.png" \
  -loop 1 -t 20 -i "$SENTRY_SLIDE_1" \
  -loop 1 -t 15 -i "$IMG_DIR/leaderboard.png" \
  -loop 1 -t 10 -i "$VIDEO_DIR/closing-card.png" \
  -i "$AUDIO_FILE" \
  -filter_complex "\
    [0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v0]; \
    [1:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v1]; \
    [2:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v2]; \
    [3:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v3]; \
    [4:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v4]; \
    [5:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v5]; \
    [6:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#111318,setsar=1[v6]; \
    [v0][v1][v2][v3][v4][v5][v6]concat=n=7:v=1:a=0,fps=30,format=yuv420p[vout]" \
  -map "[vout]" -map 7:a \
  -c:v libx264 -preset medium -crf 20 \
  -c:a aac -b:a 192k \
  -t 90 -movflags +faststart \
  "$OUT_MP4"

echo "Built 1920x1080 demo video: $OUT_MP4"
echo "Subtitle track ready for YouTube upload: $SRT_FILE"
