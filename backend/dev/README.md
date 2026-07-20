# Simple local AgentCore server (no Docker)

Lightweight FastAPI process that exposes Canvas agent APIs for testing
`bedrock_agentcore` without Postgres, Keycloak, or Docker Compose.

## Start

```powershell
cd C:\Projects\Reinv.AI\canvas\312826_Canvas\backend

# Put your AWS keys in .env first:
#   AWS_ACCESS_KEY_ID=...
#   AWS_SECRET_ACCESS_KEY=...
#   AGENTCORE_EXECUTION_ROLE_ARN=arn:aws:iam::787673060237:role/bedrockagentcoreruntime

.\dev\start-simple.ps1
```

## Test

1. Open http://localhost:8000/dev/agent-build-tester.html
2. Bearer token: `dev-token`
3. Apply AgentCore preset → **Build agent** → wait for `PREPARED` → **Execute**

## APIs

| Method | Path |
|--------|------|
| POST | `/v1/agents/build` |
| GET | `/v1/agents/{id}` |
| POST | `/v1/agents/{id}/execute` |
| POST | `/v1/agents/{id}/chat` |
| POST | `/v1/agents/{id}/rebuild` |
