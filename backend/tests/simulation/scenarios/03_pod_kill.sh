#!/usr/bin/env bash
# =============================================================================
# Phase 3 — Pod kill / restart
#
# Opens SSE connections + sends messages, then kills a pod mid-stream
# to observe connection loss, reconnect behaviour, and event replay.
#
# Usage: bash scenarios/03_pod_kill.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"

echo "=== Phase 3: Pod Kill ==="

# Ensure 2+ pods so that surviving pod(s) stay
echo "[..] Scaling to 2 replicas ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=2
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s

echo "[OK] Pods:"
kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend -o wide

# Start the harness in background (SSE connect + chat)
echo "[..] Starting simulation harness (background) ..."
python "$SIM" chat \
  --token "$TOKEN" \
  --connections 2 \
  --messages 8 \
  --message-delay 4 \
  --output "$SCRIPT_DIR/../../reports/03_pod_kill.json" \
  -v &
SIM_PID=$!

# Wait for connections + first messages to land
sleep 12

# Kill one pod
VICTIM=$(kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend \
  -o jsonpath='{.items[0].metadata.name}')
echo "[!!] Killing pod: $VICTIM"
kubectl delete pod "$VICTIM" -n canvas --grace-period=0 --force 2>/dev/null || true

echo "[..] Waiting for replacement pod ..."
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s

# Wait for harness to finish
wait $SIM_PID || true

echo "[..] Scaling back to 1 replica ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=1
echo "=== Phase 3 complete ==="
