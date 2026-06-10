# Running the Bruno Collection

This guide explains how to start OPA locally and execute the full Bruno test
collection against it.

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Docker Desktop | any recent | Must be running |
| Node.js | ≥ 18 | Required for Bruno CLI |
| Bruno CLI | ≥ 3.x | `npm install -g @usebruno/cli` |

---

## 1. Start OPA

All commands below are run from the **`opa/`** directory of this repository.

```bash
cd opa
```

### Stop any existing instance first

Always do this before starting a fresh session so that updated policy files
and data are picked up cleanly.

```bash
docker stop opa-authz && docker rm opa-authz
```

> The command will print an error if no container exists — that is harmless.

### Start OPA

```bash
docker run -d \
  --name opa-authz \
  -p 8181:8181 \
  -p 8282:8282 \
  -v $PWD:/policies \
  -v $PWD/opa-config.yaml:/config/opa-config.yaml \
  openpolicyagent/opa:latest run \
    --server \
    --addr 0.0.0.0:8181 \
    --config-file /config/opa-config.yaml \
    /policies/policies \
    /policies

```

> **Windows (PowerShell)** — replace `$PWD` with the absolute path or use:
> ```powershell
> docker run -d `
>   --name opa-authz `
>   -p 8181:8181 -p 8282:8282 `
>   -v ${PWD}:/policies `
>   -v ${PWD}/opa-config.yaml:/config/opa-config.yaml `
>   openpolicyagent/opa:latest run `
>     --server --addr 0.0.0.0:8181 `
>     --config-file /config/opa-config.yaml `
>     /policies/policies /policies
> ```

### Verify OPA is healthy

```bash
curl -s http://localhost:8181/health | jq .
# Expected: {"status":"ok"}
```

Or check the diagnostics port:

```
http://localhost:8282/metrics
```

---

## 2. Volume layout

The `docker run` command mounts `$PWD` (the `opa/` directory) to `/policies`
inside the container.  OPA is told to load two paths:

| Container path | Source | Contains |
|----------------|--------|---------|
| `/policies/policies` | `opa/policies/` | All `.rego` policy files |
| `/policies` | `opa/` | All `.json` data files under `data/` |

OPA recursively discovers every `.rego` and `.json` file under those paths on
startup.  A restart is required whenever any policy or data file changes.

---

## 3. Where to find decision logs

Decision logs are printed to the Docker container log (configured in
`opa-config.yaml` as `console: true`):

```bash
docker logs opa-authz -f
```

Each log entry is a JSON object. Key fields:

| Field | Description |
|-------|-------------|
| `decision_id` | Unique ID for the evaluation |
| `input` | The exact input document sent to OPA |
| `result` | The `decision` object returned |
| `timestamp` | RFC 3339 evaluation time |

---

## 4. Run the Bruno collection

The collection lives at:

```
bruno_collection/SecurityAndGovernanceControlPlanePolicy/
```

### Install Bruno CLI (once)

```bash
npm install -g @usebruno/cli
```

### Run all tests

```bash
cd bruno_collection/SecurityAndGovernanceControlPlanePolicy
npx bru run --env Local
```

Or using `npx` without a global install:

```bash
npx -y @usebruno/cli run --env Local
```

### Run a single folder

```bash
npx bru run 12-Connector-Access --env Local
npx bru run 14-Waiver-Override   --env Local
```

### Expected summary

```
╔═══════════════╦════════════════╗
║ Metric        ║   Result       ║
╠═══════════════╬════════════════╣
║ Status        ║   ✔ PASS       ║
╠═══════════════╬════════════════╣
║ Requests      ║ 77 (77 Passed) ║
╚═══════════════╩════════════════╝
```

---

## 5. Test folder reference

| Folder | TCs | What is covered |
|--------|-----|----------------|
| `01-TenantValidation` | TC-001 – TC-003 | Valid & invalid tenant IDs |
| `02-Product-Validation` | TC-004 – TC-006 | Product derivation, disabled product |
| `03-JWT-Validation` | TC-007 – TC-013 | JWT presence, `azp`/`aud` validation, backend client rules |
| `04-RBAC` | TC-014 – TC-018 | Role presence, denied roles, missing roles |
| `05-GraphQL` | TC-019 – TC-022 | GraphQL query/mutation access, missing JWT |
| `06-Data-Residency` | TC-023 – TC-026 | Cross-region allow/deny, classification levels |
| `07-API-Endpoints` | TC-027 – TC-030 | Wildcard & exact path matching, wrong HTTP method |
| `08-Edge-Cases` | TC-031 – TC-033 | Multiple roles, same-region, no classification |
| `09-OAuth-OBO-Flow` | TC-034 – TC-037 | On-behalf-of flows, cross-product denial, audience derivation |
| `10-Agent-Access` | TC-038 – TC-053 | User→agent, agent→agent, tool/connector scope, disabled agent |
| `12-Connector-Access` | TC-054 – TC-064 | Gates, region/classification/role/action denials, waiver |
| `13-Tool-Access` | TC-065 – TC-075 | Gates, region/classification/role/action denials |
| `14-Waiver-Override` | TC-076 – TC-081 | Connector & tool waiver overrides, gate cannot be waived |
| `20-Canvas-Project-RBAC` | TC-229 – TC-245 | Project-scope owner / editor / member matrix, AC1–AC10 |

---

## 6. Environment configuration

The collection uses the **Local** environment defined in:

```
bruno_collection/SecurityAndGovernanceControlPlanePolicy/environments/Local.bru
```

Key variables:

| Variable | Default | Purpose |
|----------|---------|---------|
| `baseUrl` | `http://localhost:8181` | OPA server address |

To test against a different OPA instance add a new environment file and pass
`--env <name>` to the Bruno CLI.

---

## 7. Typical reset-and-run workflow

```bash
# 1. Navigate to the opa/ directory
cd path/to/repo/opa

# 2. Tear down + restart OPA to reload updated policies and data
docker stop opa-authz && docker rm opa-authz
docker run -d \
  --name opa-authz \
  -p 8181:8181 -p 8282:8282 \
  -v $PWD:/policies \
  -v $PWD/opa-config.yaml:/config/opa-config.yaml \
  openpolicyagent/opa:latest run \
    --server --addr 0.0.0.0:8181 \
    --config-file /config/opa-config.yaml \
    /policies/policies /policies

# 3. Wait a moment for OPA to finish loading
sleep 2

# 4. Run the full Bruno collection
cd ../bruno_collection/SecurityAndGovernanceControlPlanePolicy
npx bru run --env Local
```
