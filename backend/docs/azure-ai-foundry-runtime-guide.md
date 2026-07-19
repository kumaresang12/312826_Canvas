# Azure AI Foundry Hosted Agents — Simple Guide

This guide explains, in plain language, how Canvas builds and deploys agents to **Azure AI Foundry Hosted Agents**.

It follows the **same pattern** as Amazon Bedrock AgentCore (templates → image → managed runtime → invoke), but uses **Azure** services and stays in a **separate code path**. The working AgentCore implementation is not reused or modified.

See also: [`agentcore-runtime-guide.md`](./agentcore-runtime-guide.md) (AWS).

---

## Big picture (one glance)

```mermaid
flowchart LR
  A[UI / Tester<br/>runtime=azure_ai_foundry] --> B[Canvas Backend<br/>fills templates]
  B --> C[Docker build<br/>linux/amd64]
  C --> D[Azure Container Registry]
  D --> E[Foundry Hosted Agent<br/>create version]
  G[User chat / Execute] --> H[Canvas Backend<br/>Entra Bearer token]
  H --> E
  E --> I[LiteLLM proxy<br/>calls the model]
```

| Stage | What happens in plain English |
| --- | --- |
| 1. Build request | You set `runtime=azure_ai_foundry` plus name, model, instructions, protocol (`http` or `a2a`). |
| 2. Template fill | Backend writes agent files from code templates (same LangGraph idea as AgentCore). |
| 3. Image build | Local/CI **Docker** builds **`linux/amd64`** and pushes to **ACR**. |
| 4. Deploy | Backend creates a Foundry **hosted** agent version pointing at that image. |
| 5. Invoke | Backend calls the Foundry **Invocations** endpoint with an Entra access token. |

---

## 1. How we build (template-driven)

Same idea as AgentCore: fill templates from `AgentBuildRequest`, do not hand-write each agent.

| Generated file | Purpose |
| --- | --- |
| `instructions.md` | Your agent instructions (system prompt). |
| `agent.py` | LangGraph agent + FastAPI `/invocations` + `/readiness` on **port 8088**. |
| `requirements.txt` | Python packages (LangGraph, LiteLLM, FastAPI, Foundry protocol libs). |
| `Dockerfile` | Image recipe; container listens on **8088**. |
| Env vars | LiteLLM URL/key and optional tool settings for the running container. |

### Important difference vs AgentCore

| Topic | Bedrock AgentCore | Azure AI Foundry |
| --- | --- | --- |
| CPU architecture | **ARM64** (`linux/arm64`) | **x86_64** (`linux/amd64`) — required by Foundry |
| Container port | 8080 (AgentCore app) | **8088** |
| Runtime name in cloud | `{slug}_{protocol}_{id}` (underscores) | `{slug}-{protocol}-{id}` (hyphens, max 63) |
| Image registry | AWS ECR (+ CodeBuild) | **Azure Container Registry** (+ local/CI Docker) |
| Cloud entry | `BedrockAgentCoreApp` | Foundry **Invocations** HTTP protocol |

### Protocols (Canvas)

| Protocol | Meaning |
| --- | --- |
| `http` | Standard Canvas HTTP-style agent hosted on Foundry. |
| `a2a` | Same LangGraph core + A2A helper module in the package. |

Both use `runtime = azure_ai_foundry`.

---

## 2. How we deploy

| Step | Name | What Canvas does |
| --- | --- | --- |
| 1/4 | Preparing your agent | Writes build folder from templates. |
| 2/4 | Getting Azure token | Client-credentials token for `https://ai.azure.com/.default`. |
| 3/4 | Building your agent image | `docker build --platform linux/amd64` → `docker push` to ACR (or use prebuilt image). |
| 4/4 | Deploying to Azure AI Foundry | REST: create hosted agent (`kind: hosted`) + poll until `status=active`. |

When deploy finishes, Canvas stores `foundry_config` with:

- `agent_name` — Foundry agent name  
- `agent_version` — version id  
- `invoke_url` — Invocations endpoint  
- `image_uri` — ACR image used  
- `project_endpoint` — Foundry project base URL  

Agent status becomes **PREPARED**.

### Skip Docker (register-only)

If you already have an image in ACR:

```env
AZURE_FOUNDRY_PREBUILT_IMAGE=myregistry.azurecr.io/canvas-foundry-agents:tag
```

Canvas skips build/push and only registers that image with Foundry.

---

## 3. What type of authentication?

| Layer | Auth type | Who authenticates | What it is for |
| --- | --- | --- | --- |
| **A. Deploy + invoke Foundry** | **Microsoft Entra ID** (OAuth2 client credentials → Bearer) | Canvas backend (app registration) | Create agents + call Invocations API |
| **B. ACR push** | Same client id/secret (Docker login) | Canvas / CI | Push agent images |
| **C. Canvas stored `auth: none`** | Internal marker only | N/A | Canvas is not adding a second API-key gate on top of Foundry |
| **D. User JWT (optional)** | Keycloak / bearer | End user (full Canvas app) | May be forwarded as `authorization_token` for tools/EM |
| **E. LLM calls** | LiteLLM API key | Agent container → LiteLLM | Model access |

### Short answer

- **Foundry control + data plane = Entra Bearer token** (not AWS SigV4).  
- Grant the app **Foundry Project Manager** (or equivalent) on the project.  
- Grant the **project managed identity** **AcrPull** on the registry so Foundry can pull your image.

---

## 4. Where Azure settings are used

Set in `backend/.env` (secrets via K8s Secret in real environments — not ConfigMap for client secret):

| Setting | Used for |
| --- | --- |
| `AZURE_FOUNDRY_PROJECT_ENDPOINT` | Project base URL: `https://{account}.services.ai.azure.com/api/projects/{project}` |
| `AZURE_FOUNDRY_API_VERSION` | API version (default `v1`) |
| `AZURE_TENANT_ID` | Entra tenant for token |
| `AZURE_CLIENT_ID` | App registration (deploy/invoke + ACR login user) |
| `AZURE_CLIENT_SECRET` | App registration secret |
| `AZURE_ACR_LOGIN_SERVER` | e.g. `myregistry.azurecr.io` |
| `AZURE_ACR_REPOSITORY` | e.g. `canvas-foundry-agents` |
| `AZURE_FOUNDRY_CPU` / `AZURE_FOUNDRY_MEMORY` | Hosted agent size (default `1` / `2Gi`) |
| `AZURE_FOUNDRY_PREBUILT_IMAGE` | Optional: skip Docker build |
| `LLM_PROXY_URL` / `LLM_PROXY_API_KEY` | Model access inside the container |

---

## 5. Azure prerequisites (resources and purpose)

| Resource | Example / notes | Purpose |
| --- | --- | --- |
| **Microsoft Foundry project** | Project endpoint URL | Hosts the agent versions and Invocations endpoint |
| **Entra app registration** | Client id + secret | Canvas identity for Foundry REST APIs |
| **RBAC on project** | Foundry Project Manager (or current equivalent name) | Create/update/delete hosted agents |
| **Azure Container Registry** | `AZURE_ACR_LOGIN_SERVER` | Stores **amd64** agent images |
| **AcrPush** for app | On the registry | Canvas can push images |
| **AcrPull** for Foundry project MI | On the registry | Platform can pull the image at provision time |
| **Docker** (local/CI) | Docker Desktop / build agent | Build `--platform linux/amd64` |
| **LiteLLM proxy** | Reachable from Foundry hosting network | Agent calls models |
| **Model IDs** | Must exist on LiteLLM `/v1/models` | e.g. `gpt-4o-mini` |

### Suggested identity split

| Actor | Job |
| --- | --- |
| **App registration (client credentials)** | “Builder & invoker” — push image, create agent, invoke |
| **Foundry project managed identity** | “Puller” — pull image from ACR when provisioning |
| **Agent identity (auto-created by Foundry)** | Per-agent identity for calling Foundry models/tools inside the platform |

---

## 6. Invoke path (after PREPARED)

1. Client calls Canvas: `POST /v1/agents/{id}/execute`.  
2. Canvas loads `foundry_config.invoke_url`.  
3. Canvas obtains Entra token (`https://ai.azure.com/.default`).  
4. Canvas POSTs:

```json
{
  "message": "your user text",
  "session_id": "...",
  "history": []
}
```

5. Foundry routes to your container `/invocations`; response includes `result` / `response`.

---

## 7. Local quick start

1. Configure Azure env vars in `backend/.env` (see section 4).  
2. Ensure Docker can build `linux/amd64` and push to ACR.  
3. Start simple server: `.\dev\start-simple.ps1`  
4. Open tester → set **runtime** = `azure_ai_foundry`  
5. Build → wait for **PREPARED** → Execute  

Default runtime in the tester remains **`bedrock_agentcore`** so existing AWS flows are unchanged.

---

## 8. Common failures (plain English)

| Symptom | Likely cause |
| --- | --- |
| Missing `AZURE_*` settings | Configure project endpoint + Entra client credentials |
| docker build/push fails | Docker not installed, wrong platform, or ACR login denied |
| Foundry create 403 | App lacks Project Manager (or renamed equivalent) |
| Provisioning failed / image pull | Project MI missing AcrPull; or image is ARM64 instead of amd64 |
| Invoke 401 | Token scope wrong — must be `https://ai.azure.com/.default` |
| Invoke 500 / missing LLM creds | LiteLLM URL/key not in runtime env; rebuild after fixing `.env` |

---

## 9. Key code / files (isolated from AgentCore)

| Path | Role |
| --- | --- |
| `src/app/services/azure_ai_foundry_agent_service.py` | Templates, ACR push, Foundry deploy/invoke/delete |
| `src/app/services/agent_build_service.py` | `elif runtime == "azure_ai_foundry"` dispatch (AgentCore branch untouched) |
| `src/app/api/v1/agent.py` | Execute/chat `elif` for Foundry |
| `src/app/models/agent.py` | `AGENT_RUNTIMES` includes `azure_ai_foundry` |
| `src/app/core/config.py` | Azure Foundry settings |
| `tests/test_azure_ai_foundry_runtime.py` | Wiring + codegen tests |
| `dev/simple_server.py` | Local path for Foundry **in addition to** AgentCore |
| `docs/azure-ai-foundry-runtime-guide.md` | This guide |

**Do not edit** `agentcore_agent_service.py` for Foundry work.

---

## 10. One-sentence summary

**Canvas fills LangGraph templates → builds an amd64 image into ACR → registers a Foundry Hosted Agent → invokes it with an Entra Bearer token → the container calls LiteLLM for the model.**
