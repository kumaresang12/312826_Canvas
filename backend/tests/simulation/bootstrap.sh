#!/usr/bin/env bash
# =============================================================================
# Phase 0 — Bootstrap minikube for SSE load simulation
#
# Prerequisites:
#   - minikube installed
#   - docker installed (used as minikube driver)
#   - docker-compose Postgres + MinIO running on host
#   - kubectl installed
#
# Usage:  bash backend/tests/simulation/bootstrap.sh
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
K8S_LOCAL="$REPO_ROOT/backend/k8s/local"

echo "=============================================="
echo " SSE Load Simulation — Phase 0 Bootstrap"
echo "=============================================="

# -------------------------------------------------------
# 1. Start minikube (if not running)
# -------------------------------------------------------
if minikube status --format='{{.Host}}' 2>/dev/null | grep -q Running; then
  echo "[OK] minikube already running"
else
  echo "[..] Starting minikube (cpus=4, mem=8192) ..."
  minikube start --cpus=4 --memory=8192 --driver=docker
fi

# -------------------------------------------------------
# 2. Enable required addons
# -------------------------------------------------------
echo "[..] Enabling addons: ingress, metrics-server ..."
minikube addons enable ingress 2>/dev/null || true
minikube addons enable metrics-server 2>/dev/null || true

# -------------------------------------------------------
# 3. Build backend image into minikube's Docker daemon
# -------------------------------------------------------
echo "[..] Pointing Docker CLI to minikube daemon ..."
eval $(minikube docker-env)

echo "[..] Building backend image (reinvention-ai/canvas-backend:local) ..."
docker build -t reinvention-ai/canvas-backend:local "$REPO_ROOT/backend"

# -------------------------------------------------------
# 4. Verify docker-compose infra is reachable
# -------------------------------------------------------
HOST_IP=$(minikube ssh -- 'ip route show default' 2>/dev/null | awk '{print $3}')
echo "[..] Minikube host gateway: $HOST_IP"

echo -n "[..] Checking Postgres on host:5432 ... "
if minikube ssh -- "nc -z $HOST_IP 5432 2>/dev/null"; then
  echo "OK"
else
  echo "FAIL — is docker-compose Postgres running?"
  echo "  Run: cd backend && docker-compose up -d postgres"
  exit 1
fi

echo -n "[..] Checking MinIO on host:9000 ... "
if minikube ssh -- "nc -z $HOST_IP 9000 2>/dev/null"; then
  echo "OK"
else
  echo "WARN — MinIO not reachable (non-fatal for SSE tests)"
fi

# -------------------------------------------------------
# 5. Apply K8s manifests via local kustomization overlay
# -------------------------------------------------------
echo "[..] Applying K8s manifests from $K8S_LOCAL ..."

# Create namespace first (kustomize commonLabels can fail if ns doesn't exist)
kubectl apply -f "$REPO_ROOT/backend/k8s/namespace.yaml" 2>/dev/null || true

kubectl apply -k "$K8S_LOCAL"

# -------------------------------------------------------
# 6. Wait for pod to be ready
# -------------------------------------------------------
echo "[..] Waiting for canvas-backend pod to be Ready ..."
kubectl rollout status deployment/canvas-backend -n canvas --timeout=120s

# -------------------------------------------------------
# 7. Sanity check
# -------------------------------------------------------
echo "[..] Port-forwarding svc/canvas-backend → localhost:8000 (background) ..."
# Kill any existing port-forward
pkill -f "kubectl port-forward.*canvas-backend" 2>/dev/null || true
sleep 1

kubectl port-forward svc/canvas-backend -n canvas 8000:80 &
PF_PID=$!
sleep 3

echo -n "[..] Health check ... "
HEALTH=$(curl -sf http://localhost:8000/health 2>/dev/null || echo '{"status":"fail"}')
echo "$HEALTH"

if echo "$HEALTH" | grep -q '"ok"'; then
  echo ""
  echo "=============================================="
  echo " Phase 0 COMPLETE — backend running on minikube"
  echo "=============================================="
  echo ""
  echo "  Port-forward PID: $PF_PID"
  echo "  Pod:"
  kubectl get pods -n canvas -l app.kubernetes.io/name=canvas-backend -o wide
  echo ""
  echo "  Next: run the simulation harness"
  echo "    python backend/tests/simulation/sse_sim.py --help"
else
  echo ""
  echo "!! Health check failed. Check pod logs:"
  echo "   kubectl logs -n canvas deploy/canvas-backend --tail=50"
  kill $PF_PID 2>/dev/null
  exit 1
fi
