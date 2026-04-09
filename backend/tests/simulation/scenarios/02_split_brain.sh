#!/usr/bin/env bash
# =============================================================================
# Phase 2 — Split-brain test
#
# Scales to 3 pods so SSE and POST /stream may hit different pods.
#
# Usage: bash scenarios/02_split_brain.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"

echo "=== Phase 2: Split-brain ==="

echo "[..] Scaling canvas-backend to 3 replicas ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=3
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s
echo "[OK] 3 pods running:"
kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend -o wide

echo "[..] Running split-brain scenario ..."
python "$SIM" split-brain \
  --token "$TOKEN" \
  --connections 3 \
  --messages 10 \
  --message-delay 2 \
  --output "$SCRIPT_DIR/../../reports/02_split_brain.json" \
  -v

echo "[..] Scaling back to 1 replica ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=1
echo "=== Phase 2 complete ==="
