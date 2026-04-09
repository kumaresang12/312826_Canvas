# SSE Simulation & Comprehensive Test Suite

Automated test harness for validating the canvas-backend SSE (Server-Sent Events)
system — covering connectivity, auth, event delivery, reconnect/replay, stress,
pod resilience, and Integration Hub integration. Produces detailed JSON + HTML reports.

## Prerequisites

- `minikube` running with backend deployed (`kubectl apply -k backend/k8s/local`)
- `aiohttp` installed (`pip install aiohttp`)
- `python-dotenv` installed (`pip install python-dotenv`)
- Valid Keycloak access token + refresh token (see [Token Setup](#token-setup))

## Token Setup

Create `backend/.env.test` (gitignored) with your tokens:

```env
# Access token (JWT) — from the OIDC token response "access_token" field
TOKEN=eyJhbG...

# Refresh token — from the "refresh_token" field (NOT the "id_token"!)
# Enables auto-refresh so long test runs don't fail with 401
KEYCLOAK_REFRESH_TOKEN=eyJhbG...
```

**How to get tokens:** Browser DevTools → Network tab → find the Keycloak
`openid-connect/token` request → copy `access_token` and `refresh_token`
from the response body.

## Quick Start — Comprehensive Test Suite

The primary entry point is `sse_comprehensive_test.py` which runs **49 tests**
across 18 categories with automatic token refresh, port-forward management,
and rich HTML reporting.

```powershell
# Simplest — reads tokens from .env.test, auto-manages port-forward
python tests/simulation/sse_comprehensive_test.py --auto-pf

# Manual port-forward (you manage kubectl port-forward yourself)
python tests/simulation/sse_comprehensive_test.py

# With explicit token (overrides .env.test)
python tests/simulation/sse_comprehensive_test.py --token "$env:TOKEN" --auto-pf

# Filter to specific tests
python tests/simulation/sse_comprehensive_test.py --auto-pf --filter "auth,heartbeat"

# Verbose logging
python tests/simulation/sse_comprehensive_test.py --auto-pf -v
```

### CLI Options

| Flag | Description |
|------|-------------|
| `--token` | Bearer access token (default: `TOKEN` from `.env.test`) |
| `--refresh-token` | Keycloak refresh token for auto-refresh (default: `KEYCLOAK_REFRESH_TOKEN` from `.env.test`) |
| `--base-url` | Backend URL (default: `http://localhost:8000`) |
| `--auto-pf` | Auto-manage `kubectl port-forward` to the Service (recommended) |
| `--minikube` | Auto-detect minikube service URL (NodePort) |
| `--filter` | Comma-separated test name substrings to run |
| `--report-dir` | Directory for reports (default: `reports/`) |
| `--output` | JSON report path (default: `reports/sse_report_<timestamp>.json`) |
| `--html` | HTML report path (default: auto-generated alongside JSON) |
| `--keycloak-client-id` | Client ID for token refresh (auto-detected from token `azp` claim) |
| `--keycloak-client-secret` | Client secret for refresh (optional, from `KEYCLOAK_CLIENT_SECRET` env) |
| `-v` | Verbose debug logging |

### Test Categories & Ordering

Tests run in three tiers — safe tests first, destructive tests last:

| Tier | Categories | Tests |
|------|-----------|-------|
| **Safe** | Connectivity, Auth, Event Delivery, Multi-Connection, Reconnect & Replay, Chat Lifecycle, Chat Stream, Token Management, Edge Cases, Idempotency & Ordering, IH Integration, Scenario: Split Brain, Scenario: Sticky Sessions | 38 |
| **Stress** | Stress, Surge & Scaling, Scenario: Memory Ceiling, Scenario: Combined Surge | 7 |
| **Destructive** | Pod Resilience (pod crash, SSE reconnect after restart, rolling restart) | 3 |

### Token Auto-Refresh

Keycloak tokens expire after ~5 minutes. For long test runs (~14 min),
the `TokenManager` automatically refreshes the token before each test
using the `refresh_token` grant. It:

- Auto-detects the Keycloak token endpoint from the JWT `iss` claim
- Auto-detects `client_id` from the JWT `azp` claim
- Validates the refresh token type (catches accidental use of ID tokens)
- Logs every refresh with the new expiry timestamp
- Records refresh count in the HTML report under "Infrastructure"

### Port-Forward Management

With `--auto-pf`, the `PortForwardManager` forwards to the **Service**
(not a pod), so it survives pod restarts and rolling updates. It auto-
restarts if the connection drops during destructive tests.

## Reports

Reports are saved to `backend/reports/` (configurable via `--report-dir`):

- **JSON** — machine-readable results with all assertions and logs
- **HTML** — rich interactive report with:
  - Executive summary and health verdict (HEALTHY / DEGRADED / UNHEALTHY)
  - Per-test descriptions, root-cause analysis, and fix recommendations
  - Category health cards
  - Search/filter controls
  - Collapsible assertion details and execution logs

## Legacy Harness & Scenario Scripts

The original `sse_sim.py` CLI and shell scenario scripts are still available
for ad-hoc testing:

```bash
# Ad-hoc SSE simulation
python tests/simulation/sse_sim.py --token $TOKEN --base-url http://localhost:8000/riai/canvas-backend chat --messages 3

# Individual K8s scenario scripts
bash tests/simulation/scenarios/02_split_brain.sh $TOKEN
bash tests/simulation/scenarios/03_pod_kill.sh $TOKEN
bash tests/simulation/scenarios/04_rolling_update.sh $TOKEN
bash tests/simulation/scenarios/05_memory_ceiling.sh $TOKEN
bash tests/simulation/scenarios/06_reconnect_replay.sh $TOKEN
bash tests/simulation/scenarios/07_sticky_sessions.sh $TOKEN
bash tests/simulation/scenarios/08_combined_surge.sh $TOKEN
```

| Script | What it tests |
|--------|---------------|
| `02_split_brain.sh` | Scale to 3 pods, detect SSE+POST routing mismatch |
| `03_pod_kill.sh` | Kill pod mid-stream, verify recovery |
| `04_rolling_update.sh` | Rolling update mid-stream |
| `05_memory_ceiling.sh` | 30 connections, sample RSS memory |
| `06_reconnect_replay.sh` | Event replay after reconnect with Last-Event-ID |
| `07_sticky_sessions.sh` | Cookie affinity, re-test split-brain |
| `08_combined_surge.sh` | Pod kill + rolling update + surge combined |

> **Note:** All scenario scripts are also covered by the comprehensive test
> suite (Scenario: Split Brain, Memory Ceiling, Sticky Sessions, Combined Surge
> categories + Pod Resilience tier).

## Useful Commands

```bash
# Port-forward (manual)
kubectl -n canvas port-forward svc/canvas-backend 8000:80

# Tail backend logs
kubectl -n canvas logs -l app.kubernetes.io/name=canvas-backend -c api --follow

# Bootstrap minikube + deploy
bash tests/simulation/bootstrap.sh
```
