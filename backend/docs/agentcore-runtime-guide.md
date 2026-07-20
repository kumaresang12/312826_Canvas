# Bedrock AgentCore Runtime — Simple Guide

This guide explains, in plain language, how Canvas builds and deploys agents to **Amazon Bedrock AgentCore Runtime**.

Think of AgentCore as a managed place on AWS that runs your agent like a small always-ready service. Canvas prepares the agent code, packs it into a container image, registers that image with AgentCore, and later calls it when a user chats.

For the parallel Azure path, see [`azure-ai-foundry-runtime-guide.md`](./azure-ai-foundry-runtime-guide.md) (does not change this AgentCore flow).

---

## Big picture (one glance)

```mermaid
flowchart LR
  A[UI / Tester<br/>AgentBuildRequest] --> B[Canvas Backend<br/>fills templates]
  B --> C[Zip source<br/>upload to S3]
  C --> D[CodeBuild<br/>builds ARM64 image]
  D --> E[ECR<br/>stores image]
  E --> F[AgentCore Runtime<br/>create / update]
  G[User chat / Execute] --> H[Canvas Backend<br/>SigV4 invoke]
  H --> F
  F --> I[LiteLLM proxy<br/>calls the model]
```

| Stage | What happens in plain English |
| --- | --- |
| 1. Build request | You fill name, model, instructions, protocol (`http` or `a2a`), etc. |
| 2. Template fill | Backend writes agent files from code templates (not hand-written each time). |
| 3. Image build | AWS CodeBuild turns those files into a Docker image (ARM64). |
| 4. Deploy | Backend creates/updates an AgentCore Runtime pointing at that image. |
| 5. Invoke | Backend calls AgentCore with IAM (SigV4). The container talks to LiteLLM for the LLM. |

---

## 1. How we build (template-driven)

We do **not** ask developers to write a full agent project by hand for every agent.

Instead, the backend takes your build form (`AgentBuildRequest`) and **fills templates**:

| Generated file | Purpose |
| --- | --- |
| `instructions.md` | Your agent instructions (system prompt). |
| `agent.py` | LangGraph agent + AgentCore entrypoint (`BedrockAgentCoreApp`). |
| `requirements.txt` | Python packages the container needs. |
| `Dockerfile` | How to build the image (`python:3.12-slim`, run `agent.py`). |
| `.env` / env vars | LiteLLM URL/key and optional tool settings baked for runtime. |
| `agent_executor.py` | Extra A2A helper (when protocol is `a2a`). |
| Optional tools | e.g. web search / enterprise memory helpers when configured. |

### What “template-driven” means

1. You send fields like **name**, **instructions**, **model**, **protocol**.
2. Backend copies a shared LangGraph template and injects those values.
3. It appends a small AgentCore “doorbell” so AWS can call the agent:

```text
User prompt  →  AgentCore entrypoint  →  run_agent()  →  LLM via LiteLLM
```

4. Runtime name in AWS is derived from your display name, for example:

```text
my_summarizer_agent_http_a9016ef6
```

Format: `{slug_from_name}_{protocol}_{first_8_chars_of_agent_id}`  
(AWS limit: letters/numbers/underscores, max 48 characters.)

### Protocols

| Protocol | AgentCore `serverProtocol` | Container | Discovery / invoke |
| --- | --- | --- | --- |
| `http` | HTTP (default) | Port **8080**, `BedrockAgentCoreApp` | `InvokeAgentRuntime` with `{prompt: ...}` |
| `a2a` | **A2A** | Port **9000**, `serve_a2a` + Agent Card | Agent card + JSON-RPC `message/send` (proxied by AgentCore) |

Both use `runtime = bedrock_agentcore`.

#### Real A2A (agent card + endpoint)

When you build with `protocol=a2a`, Canvas:

1. Generates `a2a_server.py` on **port 9000** using **a2a-sdk v1** routes (`create_jsonrpc_routes` / `create_agent_card_routes`) plus AgentCore `/ping`. We intentionally do **not** call `bedrock_agentcore.runtime.serve_a2a` — that helper still imports `a2a.server.apps` (a2a-sdk **0.3.x** only) and breaks with v1 (`No module named 'a2a.server.apps'`).
2. Creates the runtime with `protocolConfiguration.serverProtocol = A2A`.
3. Stores URLs on the agent:

| Field | Example shape |
| --- | --- |
| `invocations_url` | `https://bedrock-agentcore.<region>.amazonaws.com/runtimes/<urlencoded-arn>/invocations` |
| `agent_card_url` | `{invocations_url}/.well-known/agent-card.json` |

Fetch the card (SigV4 / IAM session required), e.g. AgentCore `GetAgentCard`, or:

```http
GET {agent_card_url}?qualifier=DEFAULT
X-Amzn-Bedrock-AgentCore-Runtime-Session-Id: <33+ character session id>
```

Canvas execute for A2A sends **JSON-RPC** `message/send` through `InvokeAgentRuntime` (AgentCore proxies it unchanged to the A2A container).

**424 Failed Dependency** on Get Agent Card almost always means the runtime container failed to start — check CloudWatch:
`/aws/bedrock-agentcore/runtimes/<runtime-id>-DEFAULT`.

### Local tester

For local smoke tests (no Postgres/Keycloak):

- UI: `http://localhost:8000/dev/agent-build-tester.html`
- Server: `backend/dev/simple_server.py` (start via `backend/dev/start-simple.ps1`)
- Bearer token for the tester: `dev-token`

---

## 2. How we deploy

Deployment is a 4-step pipeline after templates are written:

| Step | Name (UI-ish) | What Canvas does |
| --- | --- | --- |
| 1/4 | Preparing your agent | Writes build folder; optionally pushes source to GitHub (best-effort). |
| 2/4 | Getting things ready | Ensures an **ECR** repository exists for agent images. |
| 3/4 | Building your agent | Zips source → **S3** → starts **CodeBuild** → builds **linux/arm64** image → pushes to **ECR**. |
| 4/4 | Deploying to AgentCore | Calls AgentCore **Create/Update Agent Runtime** with image URI + execution role + env vars. |

When deploy finishes, Canvas stores something like:

- `agent_runtime_arn` — address of the runtime  
- `agent_runtime_name` — friendly AWS name  
- `qualifier` — usually `DEFAULT`  
- `image_uri` — which container image is running  

Agent status becomes **PREPARED**. Chat/execute then uses that ARN.

### Important deploy details

- Images are **ARM64** (`linux/arm64`). CodeBuild must use an ARM image and privileged mode for Docker (see [CodeBuild project settings](#codebuild-project-settings) below).
- LiteLLM settings (`LLM_PROXY_URL`, `LLM_PROXY_API_KEY`) are passed into the runtime environment so the agent can call models.
- Rebuild is required when you change instructions, model, or env keys — those are packaged at build/deploy time.

---

## 3. What type of authentication?

There are **three different “auth” ideas**. Mixing them up is the usual source of confusion.

| Layer | Auth type | Who authenticates | What it is for |
| --- | --- | --- | --- |
| **A. Calling AgentCore (invoke)** | **AWS IAM + SigV4** | Canvas backend (or your IAM user/role) | Prove you are allowed to run `InvokeAgentRuntime`. |
| **B. AgentCore execution role** | **IAM role ARN** (`roleArn`) | Assumed by AgentCore service | Lets the *running container* pull images, write logs, etc. |
| **C. Canvas stored config `auth: none`** | Internal marker only | N/A | Means “Canvas is not attaching an API-key/OAuth gate on top of AgentCore.” It does **not** mean the AWS API is public. |
| **D. User JWT (optional)** | Keycloak / bearer token | End user (full Canvas app) | May be forwarded into the agent payload as `authorization_token` for tools/EM. Local tester uses `dev-token` and does **not** forward that as a real JWT. |
| **E. LLM calls** | LiteLLM API key | Agent container → LiteLLM | Model access (`LLM_PROXY_API_KEY`). |

### Short answer

- **Inbound invoke to AgentCore = IAM/SigV4** (not “NoAuth” in the AWS sense).  
- **Runtime needs an execution role** even if Canvas config says `auth: none`.  
- **Access keys authenticate the caller (Canvas)**; they do **not** replace the execution role.

---

## 4. Where AWS keys are used

Set in `backend/.env` (or Kubernetes ConfigMap/Secrets in real environments):

| Setting | Used for |
| --- | --- |
| `AWS_ACCESS_KEY_ID` | Identity of the **caller** (local IAM user) that Canvas uses with boto3. |
| `AWS_SECRET_ACCESS_KEY` | Secret for that caller. |
| `AWS_REGION` | Region for S3, CodeBuild, ECR, AgentCore (e.g. `us-east-1`). |
| `AGENTCORE_EXECUTION_ROLE_ARN` | Role AgentCore runs **as** (`roleArn` on create/update). |
| `S3_BUILD_BUCKET` | Bucket for source zips CodeBuild reads. |
| `CODEBUILD_PROJECT_NAME` | Which CodeBuild project builds the image. |
| `LLM_PROXY_URL` / `LLM_PROXY_API_KEY` | Not AWS keys — LiteLLM access for the agent. |

### Who uses the access keys?

The Canvas backend process uses them (via boto3) to:

1. Upload source zip to **S3**
2. Start/monitor **CodeBuild**
3. Create/ensure **ECR** repo and read image results
4. **Create/Update/Get** AgentCore runtimes (control plane)
5. **Invoke** AgentCore runtimes (data plane)

If keys are blank in a cloud deploy, Canvas can use the **instance/pod IAM role** instead.

### Who uses the execution role?

**AgentCore itself** (and often CodeBuild, if the project’s service role points at the same role) uses `AGENTCORE_EXECUTION_ROLE_ARN` to:

- Pull the agent image from ECR  
- Write CloudWatch logs  
- Perform other runtime permissions you attach (e.g. Bedrock invoke, if used directly)

Your access keys must be allowed to **`iam:PassRole`** on that execution role ARN.

---

## 5. AWS prerequisites (resources and purpose)

| Resource | Example / notes | Purpose | Policy JSON reference |
| --- | --- | --- | --- |
| **IAM user** (local) or **pod role** (K8s) | e.g. `AgentBuilderBedrockAgentCore` | Identity Canvas uses to call AWS APIs. | — |
| **IAM permissions on caller** | S3 put, CodeBuild start, ECR, AgentCore create/invoke, `iam:PassRole`; also attach AWS managed **`BedrockAgentCoreFullAccess`** (or equivalent) so AgentCore can create its service-linked role | Lets Canvas build and deploy end-to-end. | [`AgentBuilderBACUserPolicy.json`](./AgentBuilderBACUserPolicy.json) |
| **Execution role** | `AGENTCORE_EXECUTION_ROLE_ARN` (e.g. `AgentBuilderBedrockAgentCoreRuntimeRole`) | Role AgentCore assumes at runtime; also used as CodeBuild service role when shared. | Trust: [`AgentBuilderBACRoleTrustPolicy.json`](./AgentBuilderBACRoleTrustPolicy.json) |
| **Execution role permissions** | ECR pull/push, CloudWatch Logs, S3 get on build zips, optional Bedrock | Actual work permissions inside AWS for build + runtime. | [`AgentBuilderBACRolePolicy.json`](./AgentBuilderBACRolePolicy.json) |
| **S3 bucket** | `S3_BUILD_BUCKET` (e.g. `riai-dev01-builder-agent-artifacts`) | Stores zipped agent source for CodeBuild. | — |
| **Bucket policy** | Allow caller to **PutObject**; allow execution/CodeBuild role to **GetObject** | CodeBuild must be able to download the zip. | [`BuildS3BuketPolicy.json`](./BuildS3BuketPolicy.json) |
| **CodeBuild project** | `CODEBUILD_PROJECT_NAME` (e.g. `dev01-canvas-agent-builder`) | Builds the Docker image. Must be ARM + privileged (see below). | — |
| **ECR repository** | e.g. `reinvention-ai/agent-source-code` | Stores the built agent images. | Covered in user + role policies above |
| **Org SCP / network** | Must allow ECR + AgentCore in the account | Org denylists will fail image push or runtime create. | — |
| **LiteLLM proxy** | Reachable from AgentCore network mode (`PUBLIC` by default) | Agent container calls models through this proxy. | — |
| **Model IDs** | Must exist on your LiteLLM `/v1/models` | e.g. `gpt-4o-mini` — wrong names fail at invoke time. | — |

### Policy JSON files (apply these for prerequisites)

All sample policies live next to this guide in [`backend/docs/`](./).

| File | Attach to | What it covers (plain English) |
| --- | --- | --- |
| [`AgentBuilderBACUserPolicy.json`](./AgentBuilderBACUserPolicy.json) | **IAM user** used by Canvas (`AWS_ACCESS_KEY_ID`) | Put/get build artifacts in S3, start CodeBuild, ECR push/pull, AgentCore control + invoke, PassRole to the execution role. |
| [`AgentBuilderBACRoleTrustPolicy.json`](./AgentBuilderBACRoleTrustPolicy.json) | **Trust policy** on the execution role | Lets `bedrock-agentcore.amazonaws.com` and `codebuild.amazonaws.com` assume the role. |
| [`AgentBuilderBACRolePolicy.json`](./AgentBuilderBACRolePolicy.json) | **Permissions policy** on the execution role | CodeBuild/runtime worker rights: read S3 zips, ECR push/pull, CloudWatch logs, related Bedrock/AgentCore needs. |
| [`BuildS3BuketPolicy.json`](./BuildS3BuketPolicy.json) | **S3 bucket policy** on the build artifacts bucket | Bucket-level allow for the IAM user (and related principals) to list/put/get objects; SSL-only deny. |

Also attach AWS managed **`BedrockAgentCoreFullAccess`** on the IAM user (or equivalent custom policy) if `CreateAgentRuntime` fails with “Failed creating service linked role”.

> **Note:** ARNs inside these JSON files are examples for account `952787156724` / bucket `riai-dev01-builder-agent-artifacts` / project `dev01-canvas-agent-builder`. Update account, bucket, role, and project names for other environments.

### CodeBuild project settings

AgentCore images are **`linux/arm64`**. The CodeBuild project must match that architecture and allow Docker-in-Docker.

| Setting | Was (x86) | Must be (AgentCore) | Why |
| --- | --- | --- | --- |
| **Environment image** | `aws/codebuild/amazonlinux-x86_64-standard:6.0` | `aws/codebuild/amazonlinux-aarch64-standard:3.0` | Builds a real ARM64 image; x86 builders produce the wrong arch and AgentCore/runtime pull fails or misbehaves. |
| **Privileged** | `false` (often) | **`true`** | Required so CodeBuild can run Docker to build and push the agent image. |
| **Service role** | (project-specific) | Same execution role as AgentCore is fine when using the shared role setup | Needs S3 get + ECR push (see role policy JSON). |

Where to change it: AWS Console → **CodeBuild** → project (`CODEBUILD_PROJECT_NAME`) → **Edit** → **Environment**.

### Suggested IAM split (mental model)

| Actor | Job | Policy reference |
| --- | --- | --- |
| **Caller (access keys / pod role)** | “Builder & invoker” — upload, build, create runtime, invoke. | [`AgentBuilderBACUserPolicy.json`](./AgentBuilderBACUserPolicy.json) + `BedrockAgentCoreFullAccess` |
| **Execution role** | “Worker” — CodeBuild build + AgentCore container least privilege. | Trust [`AgentBuilderBACRoleTrustPolicy.json`](./AgentBuilderBACRoleTrustPolicy.json) + permissions [`AgentBuilderBACRolePolicy.json`](./AgentBuilderBACRolePolicy.json) |

---

## 6. Invoke path (after PREPARED)

1. Client calls Canvas: `POST /v1/agents/{id}/execute` with a message.  
2. Canvas loads `agentcore_config.agent_runtime_arn`.  
3. Canvas calls AWS `InvokeAgentRuntime` with SigV4 (IAM).  
4. Payload shape is roughly:

```json
{
  "prompt": "your user text",
  "query": "your user text",
  "session_id": "...",
  "history": []
}
```

5. AgentCore starts/uses the container, runs the entrypoint, returns:

```json
{
  "result": "...",
  "response": "...",
  "tool_calls": []
}
```

**Note:** AgentCore requires `runtimeSessionId` length between **33 and 100** characters. Canvas pads short session IDs automatically.

---

## 7. Postman / Bruno (SigV4 HTTPS)

Importable collections (ARN + AWS keys from environment variables):

- **Bruno (recommended):** open folder [`docs/bruno/AgentCore-Runtime`](./bruno/AgentCore-Runtime) — see [`docs/bruno/README.md`](./bruno/README.md)
- **Postman:** [`docs/postman/`](./postman/) collection + environment JSONs — see [`docs/postman/README.md`](./postman/README.md)

## 8. Local quick start

```powershell
cd backend
.\dev\start-simple.ps1
```

1. Open `http://localhost:8000/dev/agent-build-tester.html`  
2. Auth: `dev-token`  
3. Set **name**, **model** (from LiteLLM list), **instructions**, protocol `http` or `a2a`, runtime `bedrock_agentcore`  
4. Build → wait for **PREPARED**  
5. Execute / or test the same ARN in the AWS AgentCore console  

Models endpoint (live list from LiteLLM): `GET /v1/agents/models`

---

## 9. Common failures (plain English)

| Symptom | Likely cause |
| --- | --- |
| S3 / CodeBuild DOWNLOAD_SOURCE fails | Bucket policy or CodeBuild role cannot read the zip. |
| Docker / platform errors | CodeBuild still on `amazonlinux-x86_64-standard` or **Privileged** is off — switch to `amazonlinux-aarch64-standard:3.0` and Privileged **true**. |
| `Failed creating service linked role` | Caller missing AgentCore full / SLR create permissions. |
| Runtime create AccessDenied on PassRole | Caller cannot pass the **execution** role ARN. |
| Invoke 500: missing credentials / invalid model | LiteLLM URL/key missing in runtime env, or model id not on proxy. |
| Invoke rejected as invalid token (local) | Full app validates JWT; simple server skips forwarding `dev-token`. |
| Name always looked like `canvas_http_*` | Older builds; new builds use `{your_name_slug}_{protocol}_{id}`. |

---

## 10. Key code / files (for developers)

| Path | Role |
| --- | --- |
| `src/app/services/agentcore_agent_service.py` | Templates, deploy, invoke. |
| `src/app/services/lambda_agent_service.py` | Shared S3 / CodeBuild / ECR helpers. |
| `src/app/services/agent_build_service.py` | Chooses AgentCore vs Lambda/ECS from `runtime`. |
| `src/app/models/agent.py` | `AgentBuildRequest` fields. |
| `src/app/core/config.py` | Env settings listed above. |
| `dev/simple_server.py` | Local API without Docker/Postgres/Keycloak. |
| `dev/agent-build-tester.html` | Local build/execute UI. |
| `docs/AgentBuilderBACUserPolicy.json` | Sample IAM user permissions. |
| `docs/AgentBuilderBACRoleTrustPolicy.json` | Sample execution-role trust policy. |
| `docs/AgentBuilderBACRolePolicy.json` | Sample execution-role permissions. |
| `docs/BuildS3BuketPolicy.json` | Sample S3 bucket policy for build artifacts. |

---

## 11. One-sentence summary

**Canvas fills agent templates → CodeBuild builds an ARM64 image into ECR → AgentCore runs that image under an IAM execution role → Canvas invokes it with IAM/SigV4 → the container calls LiteLLM for the model.**
