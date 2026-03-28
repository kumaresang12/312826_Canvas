"""Service for handling tool-related operations."""

import json
import logging
import uuid
from urllib.parse import unquote, urlparse

from langchain_mcp_adapters.client import MultiServerMCPClient

from fastapi import HTTPException, status

from app.core.config import settings
from app.utils.minio_client import MinioClient
from app.helpers.conversation_helpers import (
    get_conversation_history,
    log_conversation_message,
)


logger = logging.getLogger(__name__)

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

    async def generate_ppt(self, project_id: str | None, chat_id: str, tenant_id: str, user_id: str) -> dict:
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
            
            tools_response = await self.invoke_tools_mcp(chat_history, document_urls)
            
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
                minio_bucket_name=resolved_bucket,
                document_path=resolved_key,
            )

            return {"presigned_url": ppt_url, "message": "PPT generation successful", "tools_response": tools_response} if ppt_url else {"message": "PPT generation initiated, but no URL returned from tools service"}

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


    async def invoke_tools_mcp(self, chat_history: list[dict], document_urls: list[str]) -> dict:
        """Invoke the MCP tool with chat history and document URLs."""
        mcp_client = MultiServerMCPClient({
            "reinvention-ai-tools": {
                "transport": "streamable_http",
                "url": settings.tools_service_url,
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
            idempotency_key = f"canvas-ppt-{uuid.uuid4()}"
            
            # Build ExecutionContext
            execution_context = {
                "ctx":{
                    "tenant_id": settings.tools_tenant_id or "emtanant1",
                    "region": settings.tools_region,
                    "classification_context": settings.tools_classification_context,
                    "idempotency_key": idempotency_key,
                    "trace_id": trace_id,
                    "auth_claims": {},
                    "params":{
                        "tenant_id": settings.tools_tenant_id,
                        "file_name": "",
                        "temperature": float(settings.tool_temperature),
                        "max_tokens": int(settings.tool_max_tokens),
                        "synthesis_model": settings.tool_synthesis_model,
                        "extract_model": settings.tool_extract_model,
                        "fallback_model": settings.tool_fallback_model,  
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
                    return json.loads(result)
                except json.JSONDecodeError:
                    return {"raw_response": result}
            return result if isinstance(result, dict) else {"raw_response": str(result)}

        except HTTPException:
            raise
        except Exception as e:
            logger.error("Error invoking MCP tool: %s", e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to invoke PPT generation tool",
            ) from e
