# Bedrock AgentCore Runtime — Simple Guide

This guide explains, in plain language, how Canvas builds and deploys agents to **Amazon Bedrock AgentCore Runtime**.

Think of AgentCore as a managed place on AWS that runs your agent like a small always-ready service. Canvas prepares the agent code, packs it into a container image, registers that image with AgentCore, and later calls it when a user chats.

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

| Protocol | Meaning |
| --- | --- |
| `http` | Standard Canvas HTTP-style agent hosted on AgentCore. |
| `a2a` | Same LangGraph core, with A2A-oriented extras in the package. |

Both use `runtime = bedrock_agentcore`.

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

- Images are **ARM64** (`linux/arm64`). CodeBuild must use an ARM image and privileged mode for Docker.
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

| Resource | Example / notes | Purpose |
| --- | --- | --- |
| **IAM user** (local) or **pod role** (K8s) | e.g. `AgentBuilderBedrockAgentCore` | Identity Canvas uses to call AWS APIs. |
| **IAM permissions on caller** | S3 put, CodeBuild start, ECR, AgentCore create/invoke, `iam:PassRole`, preferably `BedrockAgentCoreFullAccess` (or equivalent) for service-linked role creation | Lets Canvas build and deploy end-to-end. |
| **Execution role** | `AGENTCORE_EXECUTION_ROLE_ARN` | Role AgentCore assumes at runtime; trust `bedrock-agentcore.amazonaws.com` (and often `codebuild.amazonaws.com` if shared). |
| **Execution role permissions** | ECR pull/push (if CodeBuild uses it), CloudWatch Logs, S3 get on build bucket, optional Bedrock | Actual work permissions inside AWS. |
| **S3 bucket** | `S3_BUILD_BUCKET` | Stores zipped agent source for CodeBuild. |
| **Bucket policy** | Allow caller to **PutObject**; allow execution/CodeBuild role to **GetObject** | CodeBuild must be able to download the zip. |
| **CodeBuild project** | `CODEBUILD_PROJECT_NAME` | Builds the Docker image. Needs **privileged** mode + **ARM/aarch64** image. |
| **ECR repository** | e.g. `reinvention-ai/agent-source-code` | Stores the built agent images. |
| **Org SCP / network** | Must allow ECR + AgentCore in the account | Org denylists will fail image push or runtime create. |
| **LiteLLM proxy** | Reachable from AgentCore network mode (`PUBLIC` by default) | Agent container calls models through this proxy. |
| **Model IDs** | Must exist on your LiteLLM `/v1/models` | e.g. `gpt-4o-mini` — wrong names fail at invoke time. |

### Suggested IAM split (mental model)

| Actor | Job |
| --- | --- |
| **Caller (access keys / pod role)** | “Builder & invoker” — upload, build, create runtime, invoke. |
| **Execution role** | “Worker” — run the container with least privilege. |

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

## 7. Local quick start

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

## 8. Common failures (plain English)

| Symptom | Likely cause |
| --- | --- |
| S3 / CodeBuild DOWNLOAD_SOURCE fails | Bucket policy or CodeBuild role cannot read the zip. |
| Docker / platform errors | CodeBuild not ARM/privileged. |
| `Failed creating service linked role` | Caller missing AgentCore full / SLR create permissions. |
| Runtime create AccessDenied on PassRole | Caller cannot pass the **execution** role ARN. |
| Invoke 500: missing credentials / invalid model | LiteLLM URL/key missing in runtime env, or model id not on proxy. |
| Invoke rejected as invalid token (local) | Full app validates JWT; simple server skips forwarding `dev-token`. |
| Name always looked like `canvas_http_*` | Older builds; new builds use `{your_name_slug}_{protocol}_{id}`. |

---

## 9. Key code / files (for developers)

| Path | Role |
| --- | --- |
| `src/app/services/agentcore_agent_service.py` | Templates, deploy, invoke. |
| `src/app/services/lambda_agent_service.py` | Shared S3 / CodeBuild / ECR helpers. |
| `src/app/services/agent_build_service.py` | Chooses AgentCore vs Lambda/ECS from `runtime`. |
| `src/app/models/agent.py` | `AgentBuildRequest` fields. |
| `src/app/core/config.py` | Env settings listed above. |
| `dev/simple_server.py` | Local API without Docker/Postgres/Keycloak. |
| `dev/agent-build-tester.html` | Local build/execute UI. |

---

## 10. One-sentence summary

**Canvas fills agent templates → CodeBuild builds an ARM64 image into ECR → AgentCore runs that image under an IAM execution role → Canvas invokes it with IAM/SigV4 → the container calls LiteLLM for the model.**
