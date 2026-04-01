# tools.rfp.generateCumulativeSummary

**Version:** 1.0.0  
**Purpose:** Generate a cumulative summary by combining the most recent prior summary, a chat history, and optional supporting documents. The output is a plain-text string returned inline — no file artifact is produced.

---

## Input

### Top-level fields

| Field | Type | Required | Description |
|---|---|---|---|
| `tenant_id` | string | Yes | Tenant identifier used as the artifact storage prefix. Default: `"acme"` |
| `region` | string | Yes | Execution region (e.g. `"us-east-1"`) |
| `classification_context` | string | Yes | Data classification label (e.g. `"CONFIDENTIAL"`, `"RESTRICTED"`) |
| `idempotency_key` | string | Yes | Unique key enabling safe retry without duplication |
| `trace_id` | string \| null | No | Optional trace ID for distributed observability |
| `hub_run_id` | string \| null | No | Optional hub run ID |
| `params` | object | Yes | Core execution parameters (see below) |

### `params` fields

| Field | Type | Required | Description |
|---|---|---|---|
| `last_summary` | string | **Yes** | The most recent prior summary to be cumulatively updated. Must be non-empty. |
| `chat_history` | array of `{role, content}` | **Yes** | Ordered chat context to incorporate into the new summary |
| `document_urls` | array of strings | No | Presigned or MinIO bucket/key URLs for supporting documents |
| `formatting_instructions` | string | No | Optional guidance on output format or structure |
| `output_format` | `"txt"` | No | Output file format. Currently only `"txt"` is supported. Default: `"txt"` |
| `filename` | string | No | Desired output filename |
| `summary_model` | string | No | LLM model override for summarisation |
| `fallback_model` | string | No | Fallback LLM model if the primary fails |
| `temperature` | number (0–1) | No | Sampling temperature. Default: `0.2` |
| `max_tokens` | integer (512–128000) | No | Max output tokens. Default: `2500`. Aligns with modern model limits (GPT-4o, Claude 3.5). |

---

## Output

### Top-level fields

| Field | Type | Required | Description |
|---|---|---|---|
| `tool_id` | string | Yes | Always `"tools.rfp.generateCumulativeSummary"` |
| `tool_version` | string | Yes | Tool version string |
| `schema_version` | string | Yes | Schema version string |
| `summarised_text` | string | **Yes** | The LLM-generated cumulative summary text. This is the primary output to use in chat. |
| `artifact_refs` | array of strings | No | Always empty `[]` — the summary is returned inline in `summarised_text`, not as a file artifact |
| `lineage_record_id` | string | Yes | ID for tracing this summary back through the lineage record |
| `metrics` | object | Yes | Processing metadata (see below) |

### `metrics` fields

| Field | Type | Description |
|---|---|---|
| `processing_status` | `"success"` \| `"partial"` \| `"failure"` | Overall outcome of the summarisation run |
| `final_output_type` | `"txt"` | Format of the produced output |
| `source_counts.chat_turns` | integer | Number of chat turns processed |
| `source_counts.documents` | integer | Number of documents processed |
| `source_counts.uploads` | integer | Number of direct uploads processed |
| `model_policy.summary_model` | string | Actual model used for summarisation |
| `model_policy.fallback_model` | string | Fallback model configured |
| `coverage_report.used_sources` | array of strings | Source types that contributed to the summary |
| `coverage_report.missing_sources` | array of strings | Sources that were expected but unavailable |
| `coverage_report.low_confidence_topics` | array of strings | Topics where model confidence was low |
| `output_path` | string | Optional storage path if the output was also persisted |
| `summarised_text` | string | Duplicate of the top-level field; present for convenience within metrics |

---

## Key behavioural notes

- **`summarised_text` is the output to consume** — unlike the PPT tool (`tools.rfp.generateSummary`), this tool does not upload a file. `artifact_refs` will always be an empty array.
- `last_summary` seeds the cumulative update — pass an empty string on the first call if no prior summary exists (note: the schema requires `minLength: 1`, so pass a minimal placeholder like a single space or a blank sentence on first use).
- `temperature: 0.2` (default) produces more deterministic, factual summaries; increase toward `1.0` for more creative prose.

---
---

# tools.rfp.generateSummary

**Used by:** `ToolsService.invoke_tools_mcp()` in [tools_service.py](../tools_service.py)  
**Purpose:** Generate a PowerPoint presentation artifact from a conversation's chat history and supporting documents. The output is a file uploaded to MinIO; a presigned URL is returned via `artifact_refs`.

---

## Input

The entire payload is sent as a single `ctx` object (not at the top level). The backend wraps it as `{ "ctx": { ... } }` when invoking the tool.

### `ctx` (envelope) fields

| Field | Type | Source in backend |
|---|---|---|
| `tenant_id` | string | `settings.tools_tenant_id` (env `TOOLS_TENANT_ID`). Falls back to `"emtanant1"` if empty. |
| `region` | string | `settings.tools_region` (env `TOOLS_REGION`) |
| `classification_context` | string | `settings.tools_classification_context` (env `TOOLS_CLASSIFICATION_CONTEXT`, default `"Internal"`) |
| `idempotency_key` | string | Generated at call time: `f"canvas-ppt-{uuid.uuid4()}"` |
| `trace_id` | string | Generated at call time: `f"trace-canvas-ppt-{uuid.uuid4()}"` |
| `auth_claims` | object | Hardcoded empty `{}` — auth delegation not implemented yet |
| `params` | object | See `params` table below |

### `ctx.params` fields

| Field | Type | Source in backend |
|---|---|---|
| `tenant_id` | string | `settings.tools_tenant_id` (env `TOOLS_TENANT_ID`) |
| `file_name` | string | Hardcoded `""` — filename is assigned by the tool |
| `temperature` | float | `float(settings.tool_temperature)` (env `TOOL_TEMPERATURE`, default `"1"`) |
| `max_tokens` | integer | `int(settings.tool_max_tokens)` (env `TOOL_MAX_TOKENS`, default `"2500"`) |
| `synthesis_model` | string | `settings.tool_synthesis_model` (env `TOOL_SYNTHESIS_MODEL`, default `"gpt-5.2-chat"`) |
| `extract_model` | string | `settings.tool_extract_model` (env `TOOL_EXTRACT_MODEL`, default `"gpt-5.2-chat"`) |
| `fallback_model` | string | `settings.tool_fallback_model` (env `TOOL_FALLBACK_MODEL`, default `"gpt-5.2-chat"`) |
| `document_urls` | array of strings | Presigned MinIO URLs generated for every `ConversationHistory` message that has a `document_path`. Bucket defaults to `settings.minio_bucket_name` if `minio_bucket_name` is not set on the message. |
| `chat_history` | array of `{role, content}` | All messages from `ConversationHistory` for the chat session, extracted as `[{"role": msg["role"], "content": msg["content"]}]`. Fetched via `get_conversation_history(chat_id, tenant_id)`. |
| `agent_outputs` | array | Hardcoded empty `[]` |

---

## Output

The tool uploads the generated PPT to MinIO and returns a response dict. The backend reads the following fields:

| Field | Type | How it is used |
|---|---|---|
| `artifact_refs` | array of strings | The first element is taken as the PPT presigned URL (`ppt_url = artifact_refs[0]`). Returned to the caller as `presigned_url`. |
| `bucket` | string | MinIO bucket of the uploaded artifact. Used when logging the result to `ConversationHistory`. Falls back to path-parsing of `artifact_refs[0]` if absent. |
| `key` | string | MinIO object key of the uploaded artifact. Used when logging the result to `ConversationHistory`. Falls back to path-parsing of `artifact_refs[0]` if absent. |

### Post-processing

After a successful tool response, the backend logs a `ConversationHistory` message of type `"document"` and role `"System"` with:
- `message`: `"Generated PPT presentation"`
- `raw_message`: full JSON-serialised tool response
- `minio_bucket_name` / `document_path`: resolved `bucket` / `key` from above

The final API response returns `{ presigned_url, message, tools_response }` when a URL is found, or `{ message }` only if no URL was returned.

---

## Key behavioural notes

- **`artifact_refs[0]` is the output to consume** — unlike the cumulative summary tool, this tool produces a file. `summarised_text` is not present in the response.
- The tool name invoked is read from `settings.tools_name` (env `TOOLS_NAME`, default `"tools.rfp.generateSummary"`), making it swappable without code changes.
- If `TOOLS_TENANT_ID` is empty, the hardcoded fallback `"emtanant1"` is used in `ctx.tenant_id` only — `ctx.params.tenant_id` will be an empty string in that case.
