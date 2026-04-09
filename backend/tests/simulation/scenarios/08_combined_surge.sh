#!/usr/bin/env bash
# =============================================================================
# Phase 8 — Combined surge stress test
#
# Multi-pod with HPA enabled, surge traffic, pod kill mid-run,
# and rolling update. Captures end-to-end resilience metrics.
#
# Usage: bash scenarios/08_combined_surge.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"
REPORT_DIR="$SCRIPT_DIR/../../reports"
mkdir -p "$REPORT_DIR"

echo "=== Phase 8: Combined Surge ==="

# Enable HPA
echo "[..] Applying HPA ..."
kubectl apply -f "$SCRIPT_DIR/../../k8s/local/hpa.yaml" 2>/dev/null || \
  echo "  (HPA already applied or not available — continuing)"

echo "[..] Scaling to 2 replicas as baseline ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=2
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s

# Start surge in background
echo "[..] Starting surge harness (background) ..."
python "$SIM" surge \
  --token "$TOKEN" \
  --users 8 \
  --connections-per-user 2 \
  --messages 30 \
  --message-delay 2 \
  --duration 180 \
  --output "$REPORT_DIR/08_combined_surge.json" \
  -v &
SIM_PID=$!

# Phase A: Let connections ramp up (30s)
sleep 30
echo "[..] Pod status after ramp:"
kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend -o wide

# Phase B: Kill a pod (simulate crash)
VICTIM=$(kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend \
  -o jsonpath='{.items[0].metadata.name}')
echo "[!!] Killing pod: $VICTIM"
kubectl delete pod "$VICTIM" -n canvas --grace-period=0 --force 2>/dev/null || true
sleep 15
echo "[..] Pods after kill:"
kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend -o wide

# Phase C: Trigger rolling update
sleep 20
echo "[!!] Triggering rolling update ..."
kubectl patch deployment canvas-backend -n canvas \
  -p "{\"spec\":{\"template\":{\"metadata\":{\"annotations\":{\"sim-combined\":\"$(date +%s)\"}}}}}"
kubectl rollout status deployment/canvas-backend -n canvas --timeout=180s

echo "[..] Pods after rolling update:"
kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend -o wide

# Wait for harness to complete
wait $SIM_PID || true

echo "[..] Scaling back to 1 replica ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=1

echo ""
echo "=== Phase 8 complete ==="
echo "Report: $REPORT_DIR/08_combined_surge.json"
