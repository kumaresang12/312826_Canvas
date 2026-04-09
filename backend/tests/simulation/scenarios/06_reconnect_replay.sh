#!/usr/bin/env bash
# =============================================================================
# Phase 6 — Reconnect + replay correctness
#
# Verifies that after disconnecting and reconnecting with last_event_id,
# the server replays buffered events correctly.
#
# Usage: bash scenarios/06_reconnect_replay.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"
REPORT_DIR="$SCRIPT_DIR/../../reports"
mkdir -p "$REPORT_DIR"

echo "=== Phase 6: Reconnect + Replay ==="

# Single pod — no split-brain interference
kubectl scale deployment/canvas-backend -n canvas --replicas=1
kubectl rollout status deployment/canvas-backend -n canvas --timeout=60s

echo "[..] Running reconnect scenario ..."
python "$SIM" reconnect \
  --token "$TOKEN" \
  --messages 5 \
  --message-delay 3 \
  --output "$REPORT_DIR/06_reconnect_replay.json" \
  -v

echo "=== Phase 6 complete ==="
