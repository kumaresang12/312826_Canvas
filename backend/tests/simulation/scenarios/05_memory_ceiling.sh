#!/usr/bin/env bash
# =============================================================================
# Phase 5 — Memory ceiling
#
# Opens many SSE connections to a single pod and monitors RSS memory.
# Reports the maximum memory footprint reached.
#
# Usage: bash scenarios/05_memory_ceiling.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"
REPORT_DIR="$SCRIPT_DIR/../../reports"
mkdir -p "$REPORT_DIR"

echo "=== Phase 5: Memory Ceiling ==="

# Single pod for accurate measurement
kubectl scale deployment/canvas-backend -n canvas --replicas=1
kubectl rollout status deployment/canvas-backend -n canvas --timeout=60s

POD=$(kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend \
  -o jsonpath='{.items[0].metadata.name}')
echo "[..] Monitoring pod: $POD"

# Capture baseline memory
MEM_BEFORE=$(kubectl top pod "$POD" -n canvas --no-headers 2>/dev/null | awk '{print $3}' || echo "N/A")
echo "[..] Baseline memory: $MEM_BEFORE"

# Run surge scenario — many connections, many messages
echo "[..] Running surge scenario ..."
python "$SIM" surge \
  --token "$TOKEN" \
  --users 10 \
  --connections-per-user 3 \
  --messages 20 \
  --message-delay 1.5 \
  --duration 90 \
  --output "$REPORT_DIR/05_memory_ceiling.json" \
  -v &
SIM_PID=$!

# Sample memory every 5 seconds during the run
MEMORY_LOG="$REPORT_DIR/05_memory_samples.csv"
echo "timestamp,pod,cpu,memory" > "$MEMORY_LOG"
for i in $(seq 1 20); do
  sleep 5
  SAMPLE=$(kubectl top pod "$POD" -n canvas --no-headers 2>/dev/null || echo "$POD N/A N/A")
  TS=$(date -Iseconds)
  CPU=$(echo "$SAMPLE" | awk '{print $2}')
  MEM=$(echo "$SAMPLE" | awk '{print $3}')
  echo "$TS,$POD,$CPU,$MEM" >> "$MEMORY_LOG"
  echo "  [sample $i] cpu=$CPU mem=$MEM"
done

wait $SIM_PID || true

MEM_AFTER=$(kubectl top pod "$POD" -n canvas --no-headers 2>/dev/null | awk '{print $3}' || echo "N/A")
echo ""
echo "[OK] Memory: before=$MEM_BEFORE after=$MEM_AFTER"
echo "[OK] Full samples → $MEMORY_LOG"
echo "=== Phase 5 complete ==="
