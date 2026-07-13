"""Tests for stream_execute_steps IH payload construction.

Focuses on verifying that project-context presigned URLs are included in the
payload sent to Integration Hub, and that duplicates are removed while
preserving insertion order.
"""

import unittest
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

from app.api.v1 import journey as journey_api
from app.services.artifact_service import ArtifactService


class TestStreamExecuteStepsPayload(unittest.IsolatedAsyncioTestCase):
    """Verifies the IH payload built by stream_execute_steps."""

    async def _collect_events(self, gen):
        events = []
        async for event in gen:
            events.append(event)
        return events

    def _make_mock_httpx_client(self, captured_payload: dict):
        """Return a mock httpx.AsyncClient context manager that records the POST payload."""
        mock_response = MagicMock()
        mock_response.status_code = 200

        async def _empty_aiter_lines():
            # Yield nothing – process_ih_sse_lines is mocked so this is never consumed.
            return
            yield  # pragma: no cover

        mock_response.aiter_lines = MagicMock(return_value=_empty_aiter_lines())

        mock_stream_cm = AsyncMock()
        mock_stream_cm.__aenter__ = AsyncMock(return_value=mock_response)
        mock_stream_cm.__aexit__ = AsyncMock(return_value=False)

        def _fake_stream(method, url, **kwargs):
            captured_payload.update(kwargs.get("json") or {})
            return mock_stream_cm

        mock_http_client = MagicMock()
        mock_http_client.stream = MagicMock(side_effect=_fake_stream)

        mock_async_client_cm = AsyncMock()
        mock_async_client_cm.__aenter__ = AsyncMock(return_value=mock_http_client)
        mock_async_client_cm.__aexit__ = AsyncMock(return_value=False)

        return mock_async_client_cm

    async def test_project_context_urls_included_in_ih_payload(self):
        """URLs returned by get_project_context_presigned_urls_for_chat must appear
        in the presigned_urls field of the IH execute-steps payload."""
        chat_id = uuid4()
        canvas_journey_id = uuid4()

        doc_url = "https://minio.example.com/doc.pdf?sig=doc"
        ctx_url_1 = "https://minio.example.com/ctx1.pdf?sig=ctx1"
        ctx_url_2 = "https://minio.example.com/ctx2.pdf?sig=ctx2"

        documents_return = [{"ingestion_id": "ing-1", "presigned_urls": [doc_url]}]
        project_ctx_return = [ctx_url_1, ctx_url_2]

        captured_payload: dict = {}

        async def _empty_sse(*args, **kwargs):
            return
            yield  # pragma: no cover

        with (
            patch.object(ArtifactService, "get_documents_for_chat", return_value=documents_return),
            patch.object(
                ArtifactService,
                "get_project_context_presigned_urls_for_chat",
                return_value=project_ctx_return,
            ),
            patch.object(journey_api, "get_latest_summary_message", return_value=None),
            patch.object(
                journey_api,
                "exchange_token_for_access",
                new=AsyncMock(return_value="test-ih-token"),
            ),
            patch.object(journey_api, "process_ih_sse_lines", side_effect=_empty_sse),
            patch("httpx.AsyncClient", return_value=self._make_mock_httpx_client(captured_payload)),
        ):
            await self._collect_events(
                journey_api.stream_execute_steps(
                    access_token="raw-token",
                    journey_id="j-workflow-123",
                    steps=["step_1"],
                    chat_id=chat_id,
                    canvas_journey_id=canvas_journey_id,
                    tenant_id="tenant-1",
                    user_id="user-1",
                )
            )

        self.assertIn("presigned_urls", captured_payload)
        self.assertEqual(
            captured_payload["presigned_urls"],
            [doc_url, ctx_url_1, ctx_url_2],
        )

    async def test_duplicate_presigned_urls_are_deduplicated_preserving_order(self):
        """A URL that appears in both chat-ingestion documents and project-context
        rows must appear only once in the IH payload, at its first position."""
        chat_id = uuid4()
        canvas_journey_id = uuid4()

        shared_url = "https://minio.example.com/shared.pdf?sig=shared"
        ctx_only_url = "https://minio.example.com/ctx-only.pdf?sig=ctx"

        documents_return = [{"ingestion_id": "ing-1", "presigned_urls": [shared_url]}]
        # shared_url appears again in project context — should be deduplicated.
        project_ctx_return = [shared_url, ctx_only_url]

        captured_payload: dict = {}

        async def _empty_sse(*args, **kwargs):
            return
            yield  # pragma: no cover

        with (
            patch.object(ArtifactService, "get_documents_for_chat", return_value=documents_return),
            patch.object(
                ArtifactService,
                "get_project_context_presigned_urls_for_chat",
                return_value=project_ctx_return,
            ),
            patch.object(journey_api, "get_latest_summary_message", return_value=None),
            patch.object(
                journey_api,
                "exchange_token_for_access",
                new=AsyncMock(return_value="test-ih-token"),
            ),
            patch.object(journey_api, "process_ih_sse_lines", side_effect=_empty_sse),
            patch("httpx.AsyncClient", return_value=self._make_mock_httpx_client(captured_payload)),
        ):
            await self._collect_events(
                journey_api.stream_execute_steps(
                    access_token="raw-token",
                    journey_id="j-workflow-456",
                    steps=["step_1"],
                    chat_id=chat_id,
                    canvas_journey_id=canvas_journey_id,
                    tenant_id="tenant-1",
                    user_id="user-1",
                )
            )

        self.assertIn("presigned_urls", captured_payload)
        # shared_url must appear only once (from documents, the earlier source)
        # and ctx_only_url must follow it.
        self.assertEqual(
            captured_payload["presigned_urls"],
            [shared_url, ctx_only_url],
        )
        self.assertEqual(
            captured_payload["presigned_urls"].count(shared_url),
            1,
            "Duplicate URL must appear exactly once in the payload",
        )

    async def test_payload_omits_presigned_urls_when_none_available(self):
        """When neither chat ingestions nor project context have presigned URLs,
        the presigned_urls key should be absent from the IH payload."""
        chat_id = uuid4()
        canvas_journey_id = uuid4()

        documents_return: list = []
        project_ctx_return: list = []

        captured_payload: dict = {}

        async def _empty_sse(*args, **kwargs):
            return
            yield  # pragma: no cover

        with (
            patch.object(ArtifactService, "get_documents_for_chat", return_value=documents_return),
            patch.object(
                ArtifactService,
                "get_project_context_presigned_urls_for_chat",
                return_value=project_ctx_return,
            ),
            patch.object(journey_api, "get_latest_summary_message", return_value=None),
            patch.object(
                journey_api,
                "exchange_token_for_access",
                new=AsyncMock(return_value="test-ih-token"),
            ),
            patch.object(journey_api, "process_ih_sse_lines", side_effect=_empty_sse),
            patch("httpx.AsyncClient", return_value=self._make_mock_httpx_client(captured_payload)),
        ):
            await self._collect_events(
                journey_api.stream_execute_steps(
                    access_token="raw-token",
                    journey_id="j-workflow-789",
                    steps=["step_1"],
                    chat_id=chat_id,
                    canvas_journey_id=canvas_journey_id,
                    tenant_id="tenant-1",
                    user_id="user-1",
                )
            )

        self.assertNotIn(
            "presigned_urls",
            captured_payload,
            "presigned_urls key should be absent when no URLs are available",
        )

    async def test_model_included_in_payload_when_provided(self):
        """When a model override is supplied, it must appear in the IH execute-steps payload."""
        chat_id = uuid4()
        canvas_journey_id = uuid4()
        captured_payload: dict = {}

        async def _empty_sse(*args, **kwargs):
            return
            yield  # pragma: no cover

        with (
            patch.object(ArtifactService, "get_documents_for_chat", return_value=[]),
            patch.object(
                ArtifactService,
                "get_project_context_presigned_urls_for_chat",
                return_value=[],
            ),
            patch.object(journey_api, "get_latest_summary_message", return_value=None),
            patch.object(
                journey_api,
                "exchange_token_for_access",
                new=AsyncMock(return_value="test-ih-token"),
            ),
            patch.object(journey_api, "process_ih_sse_lines", side_effect=_empty_sse),
            patch("httpx.AsyncClient", return_value=self._make_mock_httpx_client(captured_payload)),
        ):
            await self._collect_events(
                journey_api.stream_execute_steps(
                    access_token="raw-token",
                    journey_id="j-workflow-model",
                    steps=["step_1"],
                    chat_id=chat_id,
                    canvas_journey_id=canvas_journey_id,
                    tenant_id="tenant-1",
                    user_id="user-1",
                    model="gpt-4o",
                )
            )

        self.assertIn("model", captured_payload)
        self.assertEqual(captured_payload["model"], "gpt-4o")

    async def test_model_omitted_from_payload_when_not_provided(self):
        """When no model override is supplied, the model key must be absent from the payload."""
        chat_id = uuid4()
        canvas_journey_id = uuid4()
        captured_payload: dict = {}

        async def _empty_sse(*args, **kwargs):
            return
            yield  # pragma: no cover

        with (
            patch.object(ArtifactService, "get_documents_for_chat", return_value=[]),
            patch.object(
                ArtifactService,
                "get_project_context_presigned_urls_for_chat",
                return_value=[],
            ),
            patch.object(journey_api, "get_latest_summary_message", return_value=None),
            patch.object(
                journey_api,
                "exchange_token_for_access",
                new=AsyncMock(return_value="test-ih-token"),
            ),
            patch.object(journey_api, "process_ih_sse_lines", side_effect=_empty_sse),
            patch("httpx.AsyncClient", return_value=self._make_mock_httpx_client(captured_payload)),
        ):
            await self._collect_events(
                journey_api.stream_execute_steps(
                    access_token="raw-token",
                    journey_id="j-workflow-no-model",
                    steps=["step_1"],
                    chat_id=chat_id,
                    canvas_journey_id=canvas_journey_id,
                    tenant_id="tenant-1",
                    user_id="user-1",
                    # model not passed — defaults to None
                )
            )

        self.assertNotIn(
            "model",
            captured_payload,
            "model key must be absent from the IH payload when not provided",
        )


if __name__ == "__main__":
    unittest.main()
