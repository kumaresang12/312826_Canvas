#!/usr/bin/env bash
# =============================================================================
# Phase 4 — Rolling update
#
# Triggers a rolling update while SSE connections are active.
# The old pod's connections should be gracefully terminated and new pod
# picks up. This verifies terminationGracePeriodSeconds behaviour.
#
# Usage: bash scenarios/04_rolling_update.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"

echo "=== Phase 4: Rolling Update ==="

# Ensure 2 replicas
echo "[..] Scaling to 2 replicas ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=2
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s

# Start simulation in background
echo "[..] Starting simulation harness (background) ..."
python "$SIM" chat \
  --token "$TOKEN" \
  --connections 2 \
  --messages 10 \
  --message-delay 5 \
  --output "$SCRIPT_DIR/../../reports/04_rolling_update.json" \
  -v &
SIM_PID=$!

# Let connections establish + a few messages
sleep 15

# Trigger a rolling update by changing an env var annotation
echo "[!!] Triggering rolling update ..."
kubectl patch deployment canvas-backend -n canvas \
  -p "{\"spec\":{\"template\":{\"metadata\":{\"annotations\":{\"sim-restart\":\"$(date +%s)\"}}}}}"

echo "[..] Waiting for rollout to complete ..."
kubectl rollout status deployment/canvas-backend -n canvas --timeout=180s

# Wait for harness to finish
wait $SIM_PID || true

echo "[..] Scaling back to 1 replica ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=1
echo "=== Phase 4 complete ==="
