"""Service for handling tool-related operations."""

import io
import json
import logging
import uuid
from datetime import datetime
from urllib.parse import unquote, urlparse

import httpx

from langchain_mcp_adapters.client import MultiServerMCPClient

from fastapi import HTTPException, status

from app.core.config import settings
from app.utils.minio_client import MinioClient, build_object_path
from app.utils.keycloak import exchange_token_for_access
from app.helpers.conversation_helpers import (
    get_conversation_history,
    log_conversation_message,
)


logger = logging.getLogger(__name__)


def _generate_summary_idempotency_key() -> str:
    """Generate key in format rfp-cumulative-summary-011-20260336."""
    suffix_3 = str(uuid.uuid4().int % 1000).zfill(3)
    suffix_8 = datetime.utcnow().strftime("%Y%m%d")
    return f"rfp-cumulative-summary-{suffix_3}-{suffix_8}"

def _get_minio_client() -> MinioClient:
    """Create a MinIO client from application settings."""
    return MinioClient(
        endpoint=settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )

class ToolsService:
    """Service for handling tool-related operations."""

    def __init__(self):
        self.minio_client = _get_minio_client()

    async def invoke_tool(
        self,
        tool_name: str,
        project_id: str | None,
        chat_id: str,
        tenant_id: str,
        user_id: str,
        access_token: str | None,
    ) -> dict:
        """Dispatch to the appropriate tool handler based on tool_name."""
        if tool_name == "generate-ppt":
            return await self.generate_ppt(
                project_id, chat_id, tenant_id, user_id, access_token, skills="pptx"
            )
        if tool_name == "generate-docx":
            return await self.generate_ppt(
                project_id, chat_id, tenant_id, user_id, access_token, skills="docx"
            )
        raise ValueError(f"Unsupported tool: {tool_name}")

    async def _build_tools_auth_headers(self, access_token: str | None) -> dict[str, str]:
        """Build authorization headers using token exchange for tools audience."""
        if not access_token or not access_token.strip():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authorization token is required for tools invocation",
            )

        target_audience = (settings.tools_audience or "").strip()
        if not target_audience:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="TOOLS_AUDIENCE is not configured",
            )

        exchanged_token = await exchange_token_for_access(
            access_token=access_token,
            audience=target_audience,
        )
        if not exchanged_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Failed to exchange token for tools audience",
            )

        return {"authorization": f"Bearer {exchanged_token}"}

    async def generate_ppt(
        self,
        project_id: str | None,
        chat_id: str,
        tenant_id: str,
        user_id: str,
        access_token: str | None,
        skills: str | None,
    ) -> dict:
        """Generate a PowerPoint presentation from a conversation.

        `project_id` is optional; conversation history is retrieved using
        `tenant_id`.
        """

        try:
            # Fetch full conversation history from the database
            history = get_conversation_history(chat_id, tenant_id)

            # Build chat history (role + content pairs for the MCP tool)
            chat_history = [
                {"role": msg["role"], "content": msg["content"]}
                for msg in history
            ]

            # Extract document_path and minio_bucket_name for messages that have an associated document
            document_refs = [
                {
                    "bucket": msg.get("minio_bucket_name") or settings.minio_bucket_name,
                    "path": msg["document_path"],
                }
                for msg in history
                if msg.get("document_path")
            ]

            # Generate presigned URLs so the tools service can fetch the documents.
            # If a document path already appears to be a full URL (http/https),
            # keep it as-is instead of attempting to presign against MinIO.
            document_urls: list[str] = []
            for ref in document_refs:
                bucket = ref.get("bucket")
                path = ref.get("path")

                # If the stored path is already a full URL, pass it through.
                if isinstance(path, str) and (path.startswith("http://") or path.startswith("https://")):
                    document_urls.append(path)
                    continue

                # Otherwise attempt to generate a presigned URL; on failure
                # fall back to a best-effort URL (endpoint/bucket/path) or the
                # raw path so the tools invocation can still proceed.
                try:
                    url = self.minio_client.generate_presigned_url(
                        bucket_name=bucket,
                        object_name=path,
                    )
                    document_urls.append(url)
                except Exception as e:
                    logger.warning(
                        "Failed to presign object %s/%s: %s -- falling back to raw path",
                        bucket,
                        path,
                        e,
                    )
                    # Construct a best-effort HTTP URL using the MinIO endpoint
                    # when bucket and path are present, otherwise append the
                    # original path value (may be None).
                    if bucket and path:
                        endpoint_url = getattr(self.minio_client, "endpoint_url", None)
                        if endpoint_url:
                            document_urls.append(f"{endpoint_url}/{bucket}/{path.lstrip('/')}")
                            continue
                    # Fallback: append raw path (may be None)
                    if path:
                        document_urls.append(path)
            if not chat_history:
                raise ValueError("No chat history found for the given chat ID")
            
            tools_response = await self.invoke_tools_mcp(chat_history, document_urls, access_token, skills)
            trace_id = tools_response.get("_trace_id") if isinstance(tools_response, dict) else None
            run_id = tools_response.get("_run_id") if isinstance(tools_response, dict) else None
            
            # Extract PPT URL from tool response
            ppt_url = None
            resolved_bucket = None
            resolved_key = None
            if isinstance(tools_response, dict):
                artifact_refs = tools_response.get("artifact_refs", [])
                if artifact_refs and len(artifact_refs) > 0:
                    ppt_url = artifact_refs[0]
                resolved_bucket = tools_response.get("bucket")
                resolved_key = tools_response.get("key")

            # Fallback: derive bucket/key from URL if tool did not return explicit values
            if (not resolved_bucket or not resolved_key) and ppt_url:
                parsed = urlparse(ppt_url)
                path_parts = [p for p in parsed.path.split("/") if p]
                if path_parts:
                    resolved_bucket = resolved_bucket or path_parts[0]
                    if len(path_parts) > 1:
                        resolved_key = resolved_key or unquote("/".join(path_parts[1:]))

            canvas_bucket = resolved_bucket
            canvas_key = resolved_key
            if ppt_url and resolved_key:
                try:
                    async with httpx.AsyncClient(timeout=300) as http_client:
                        dl_response = await http_client.get(ppt_url)
                        dl_response.raise_for_status()
                        file_bytes = dl_response.content

                    filename = resolved_key.rsplit("/", 1)[-1]
                    canvas_key = build_object_path(tenant_id, project_id, chat_id, filename)
                    canvas_bucket = settings.minio_bucket_name

                    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
                    content_type_map = {
                        "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                        "pdf": "application/pdf",
                    }
                    content_type = content_type_map.get(ext, "application/octet-stream")

                    self.minio_client.upload_stream(
                        bucket_name=canvas_bucket,
                        object_name=canvas_key,
                        data=file_bytes,
                        content_type=content_type,
                    )
                    logger.info(
                        "PPT file mirrored to Canvas MinIO: bucket=%s key=%s",
                        canvas_bucket,
                        canvas_key,
                    )
                except Exception as mirror_err:
                    logger.warning(
                        "Failed to mirror PPT to Canvas MinIO (%s); falling back to tools bucket/key",
                        mirror_err,
                    )
                    canvas_bucket = resolved_bucket
                    canvas_key = resolved_key

            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id if project_id else None,
                tenant_id=tenant_id,
                user_id=user_id,
                message="Generated PPT presentation",
                raw_message=json.dumps(tools_response, default=str),
                role="System",
                message_type="document",
                source="tools",
                minio_bucket_name=canvas_bucket,
                document_path=canvas_key,
            )

            if ppt_url:
                return {
                    "presigned_url": ppt_url,
                    "message": "PPT generation successful",
                    "tools_response": tools_response,
                    "trace_id": trace_id,
                    "run_id": run_id,
                }
            return {
                "message": "PPT generation initiated, but no URL returned from tools service",
                "tools_response": tools_response,
                "trace_id": trace_id,
                "run_id": run_id,
            }

        except HTTPException:
            raise
        except ValueError as e:
            logger.warning(f"Validation failed: {e}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e),
            ) from e
        except Exception as e:
            logger.error(f"Error generating PPT: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to generate PPT",
            ) from e


    async def invoke_tools_mcp(
        self,
        chat_history: list[dict],
        document_urls: list[str],
        access_token: str | None,
        skills: str | None,
    ) -> dict:
        """Invoke the MCP tool with chat history and document URLs."""
        auth_headers = await self._build_tools_auth_headers(access_token)
        mcp_client = MultiServerMCPClient({
            "reinvention-ai-tools": {
                "transport": "streamable_http",
                "url": settings.tools_service_url,
                "headers": auth_headers,
                "timeout": 900,
                "sse_read_timeout": 900,
            }
        })
        try:
            tools = await mcp_client.get_tools(server_name="reinvention-ai-tools")

            # Verifying the target tool exists in the MCP server's tool registry
            target_tool = next(
                (t for t in tools if t.name == settings.tools_name), None
            )
            if target_tool is None:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=f"Tool '{settings.tools_name}' not found in MCP server",
                )

            # Generate trace/idempotency keys as required in the MCP execution context
            trace_id = f"trace-canvas-ppt-{uuid.uuid4()}"
            run_id = str(uuid.uuid4())
            idempotency_key = f"canvas-ppt-{uuid.uuid4()}"

            # Build ExecutionContext
            execution_context = {
                "ctx":{
                    "tenant_id": settings.tools_tenant_id or "acme",
                    "region": settings.tools_region,
                    "classification_context": settings.tools_classification_context,
                    "idempotency_key": idempotency_key,
                    "trace_id": trace_id,
                    "run_id": run_id,
                    "auth_claims": {},
                    "params":{
                        "tenant_id": settings.tools_tenant_id,
                        "file_name": "",
                        "max_tokens": int(settings.tool_max_tokens),
                        "skills": skills,
                        "document_urls": document_urls,
                        "chat_history": chat_history,
                        "agent_outputs": []
                    }
                }
            }
            logger.info(f"Invoking MCP tool with execution context: {execution_context}")
            result = await target_tool.ainvoke(execution_context)

            # Parse result – MCP tools may return a JSON string or dict
            if isinstance(result, str):
                try:
                    parsed = json.loads(result)
                    if isinstance(parsed, dict):
                        parsed.setdefault("_trace_id", trace_id)
                        parsed.setdefault("_run_id", run_id)
                        return parsed
                    return {"raw_response": result, "_trace_id": trace_id, "_run_id": run_id}
                except json.JSONDecodeError:
                    return {"raw_response": result, "_trace_id": trace_id, "_run_id": run_id}
            if isinstance(result, dict):
                result.setdefault("_trace_id", trace_id)
                result.setdefault("_run_id", run_id)
                return result
            return {"raw_response": str(result), "_trace_id": trace_id, "_run_id": run_id}

        except HTTPException:
            raise
        except Exception as e:
            sub_exceptions = getattr(e, "exceptions", None)
            if sub_exceptions:
                for sub in sub_exceptions:
                    logger.error("MCP tool sub-exception: %s: %s", type(sub).__name__, sub)
            else:
                logger.error("Error invoking MCP tool: %s: %s", type(e).__name__, e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to invoke PPT generation tool",
            ) from e

    async def invoke_cumulative_summary_mcp(
        self,
        tool_input: dict,
        access_token: str | None,
    ) -> dict:
        """Invoke tools.rfp.generateCumulativeSummary using a prebuilt payload."""
        tools_url = settings.tools_service_url.rstrip("/")
        auth_headers = await self._build_tools_auth_headers(access_token)
        mcp_client = MultiServerMCPClient({
            "reinvention-ai-tools": {
                "transport": "streamable_http",
                "url": tools_url,
                "headers": auth_headers,
            }
        })
        cumulative_summary_tool_name = "tools.rfp.generateCumulativeSummary"

        try:
            execution_context = {
                "ctx": {
                    "tenant_id": tool_input.get("tenant_id") or settings.tools_tenant_id or "emtanant1",
                    "region": tool_input.get("region"),
                    "classification_context": tool_input.get("classification_context"),
                    "idempotency_key": tool_input.get("idempotency_key"),
                    "trace_id": tool_input.get("trace_id"),
                    "hub_run_id": tool_input.get("hub_run_id"),
                    # "auth_claims": {},
                    "params": tool_input.get("params", {}),
                }
            }

            log_execution_context = {
                "ctx": {
                    **execution_context["ctx"],
                    "params": {
                        **execution_context["ctx"].get("params", {}),
                    },
                }
            }
            log_execution_context["ctx"]["params"].pop("chat_history", None)

            logger.info(
                "Cumulative summary MCP request payload:\n%s",
                json.dumps(
                    {
                        "tool": cumulative_summary_tool_name,
                        "mcp_url": tools_url,
                        "trace_id": execution_context["ctx"]["trace_id"],
                        "idempotency_key": execution_context["ctx"]["idempotency_key"],
                        "execution_context": log_execution_context,
                    },
                    default=str,
                    indent=2,
                    sort_keys=True,
                ),
            )

            tools = await mcp_client.get_tools(server_name="reinvention-ai-tools")

            # Verifying the target tool exists in the MCP server's tool registry
            target_tool = next(
                (t for t in tools if t.name == cumulative_summary_tool_name), None
            )
            if target_tool is None:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=f"Tool '{cumulative_summary_tool_name}' not found in MCP server",
                )

            result = await target_tool.ainvoke(execution_context)

            # Parse result - MCP tools may return a JSON string or dict
            if isinstance(result, str):
                try:
                    return json.loads(result)
                except json.JSONDecodeError:
                    return {"raw_response": result}
            return result if isinstance(result, dict) else {"raw_response": str(result)}

        except HTTPException:
            raise
        except Exception as e:
            logger.error("Cumulative summary MCP tool failed: %s", e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            ) from e

    async def generate_cumulative_summary(
        self,
        summary_context: dict,
        access_token: str | None,
    ) -> dict:
        """Generate cumulative summary output for prepared summary context."""
        tool_input = self.build_cumulative_summary_tool_input(summary_context)

        chat_history = tool_input.get("params", {}).get("chat_history", [])
        if not chat_history:
            raise ValueError("No chat history found for summary generation")

        return await self.invoke_cumulative_summary_mcp(tool_input, access_token)

    def build_cumulative_summary_tool_input(
        self,
        summary_context: dict,
    ) -> dict:
        """Build input payload for tools.rfp.generateCumulativeSummary."""
        history = summary_context.get("history", [])
        filtered_history = summary_context.get("filtered_history", history)
        chat_history = summary_context.get("chat_history", [])

        document_refs = [
            {
                "bucket": msg.get("minio_bucket_name") or settings.minio_bucket_name,
                "path": msg["document_path"],
            }
            for msg in filtered_history
            if msg.get("type") == "document" and msg.get("document_path")
        ]
        document_urls = [
            self.minio_client.generate_presigned_url(
                bucket_name=ref["bucket"],
                object_name=ref["path"],
            )
            for ref in document_refs
        ]

        last_summary = summary_context.get("last_summary") or "Conversation started. No prior cumulative summary is available yet."

        payload = {
            "tenant_id": "acme",
            "region": settings.tools_region,
            "classification_context": "CONFIDENTIAL",
            "idempotency_key":  _generate_summary_idempotency_key(),
            "trace_id": None,
            "hub_run_id": None,
            "params": {
                "last_summary": last_summary, 
                "chat_history": chat_history,
                "document_urls": document_urls,
            },
        }

        return payload
