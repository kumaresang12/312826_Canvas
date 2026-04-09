#!/usr/bin/env bash
# =============================================================================
# Phase 7 — Sticky sessions fix validation
#
# Enables nginx ingress session affinity so SSE and POST always hit
# the same pod, then re-runs the split-brain test to confirm 202 rate
# improves to 100%.
#
# Usage: bash scenarios/07_sticky_sessions.sh <TOKEN>
# =============================================================================
set -euo pipefail

TOKEN="${1:?Usage: $0 <ACCESS_TOKEN>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM="$SCRIPT_DIR/../sse_sim.py"
REPORT_DIR="$SCRIPT_DIR/../../reports"
mkdir -p "$REPORT_DIR"

echo "=== Phase 7: Sticky Sessions Fix ==="

# Apply session affinity annotation to ingress
echo "[..] Patching ingress with session affinity ..."
kubectl annotate ingress canvas-backend -n canvas \
  nginx.ingress.kubernetes.io/affinity=cookie \
  nginx.ingress.kubernetes.io/session-cookie-name=CANVAS_STICKY \
  nginx.ingress.kubernetes.io/session-cookie-expires=3600 \
  nginx.ingress.kubernetes.io/session-cookie-max-age=3600 \
  --overwrite

echo "[..] Scaling to 3 replicas ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=3
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s

echo "[..] Running split-brain test (with sticky sessions) ..."
python "$SIM" split-brain \
  --token "$TOKEN" \
  --connections 3 \
  --messages 10 \
  --message-delay 2 \
  --output "$REPORT_DIR/07_sticky_sessions.json" \
  -v

echo ""
echo "[..] Comparing with Phase 2 (no sticky sessions):"
if [ -f "$REPORT_DIR/02_split_brain.json" ]; then
  P2_202=$(python -c "import json; d=json.load(open('$REPORT_DIR/02_split_brain.json')); print(d['summary']['chat_202_count'])" 2>/dev/null || echo "?")
  P7_202=$(python -c "import json; d=json.load(open('$REPORT_DIR/07_sticky_sessions.json')); print(d['summary']['chat_202_count'])" 2>/dev/null || echo "?")
  echo "  Phase 2 (no affinity) → 202 count: $P2_202"
  echo "  Phase 7 (sticky)      → 202 count: $P7_202"
else
  echo "  (Phase 2 report not found — run 02_split_brain.sh first)"
fi

echo "[..] Removing session affinity annotation ..."
kubectl annotate ingress canvas-backend -n canvas \
  nginx.ingress.kubernetes.io/affinity- \
  nginx.ingress.kubernetes.io/session-cookie-name- \
  nginx.ingress.kubernetes.io/session-cookie-expires- \
  nginx.ingress.kubernetes.io/session-cookie-max-age- \
  2>/dev/null || true

echo "[..] Scaling back to 1 replica ..."
kubectl scale deployment/canvas-backend -n canvas --replicas=1
echo "=== Phase 7 complete ==="
