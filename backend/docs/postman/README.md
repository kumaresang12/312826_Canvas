# AgentCore Runtime — Postman / Bruno collection

SigV4 HTTPS calls against Amazon Bedrock AgentCore using the runtime **ARN** from an environment variable.

## Files

| File | Purpose |
| --- | --- |
| `AgentCore-Runtime.postman_collection.json` | Requests (A2A + HTTP) |
| `AgentCore-Runtime.postman_environment.json` | Variables (ARN, keys, region, session) |

## Postman setup

1. **Import** both JSON files (Collection + Environment).
2. Select environment **Canvas AgentCore Runtime**.
3. Fill in:
   - `agent_runtime_arn` — full ARN from AWS / Canvas
   - `aws_access_key_id` / `aws_secret_access_key`
   - `aws_session_token` — only if using temporary creds (else leave empty)
   - `aws_region` — e.g. `us-east-1`
   - `user_message` — text to send
   - `runtime_session_id` — ≥ 33 characters (auto-padded if short)
4. Collection auth is **AWS Signature**:
   - Service: `bedrock-agentcore`
   - Region / keys from env vars
5. Run:
   - **A2A → Get Agent Card** (confirms A2A)
   - **A2A → Invoke message/send**
   - **HTTP → Invoke with prompt** (for HTTP runtimes)

A collection pre-request script builds `invocations_url` and `agent_card_url` from the ARN.

## Bruno setup

**Do not** drop the Postman environment JSON into Bruno Import — that causes “unsupported file format”.

Use the native Bruno collection instead:

1. Bruno → **Open Collection**
2. Select folder: `backend/docs/bruno/AgentCore-Runtime`
3. See [`../bruno/README.md`](../bruno/README.md)

## Which request to use

| Runtime type | Request |
| --- | --- |
| Canvas `protocol=a2a` / `serverProtocol=A2A` | **A2A → Get Agent Card**, then **Invoke message/send** |
| Canvas `protocol=http` | **HTTP → Invoke with prompt** |

If Agent Card returns 404 / error, the runtime is likely HTTP-only (or an older non-A2A deploy).

## Security

Do not commit real access keys. Keep secrets only in your local Postman/Bruno environment.
