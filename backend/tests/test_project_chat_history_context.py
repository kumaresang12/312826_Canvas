import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from app.api.exceptions import ValidationError
from app.services.project_context_service import (
    _extract_presigned_urls_from_em_documents,
    _is_chat_history_boundary_context,
    _render_chat_history_context_content,
)
from app.services.project_service_new import is_chat_session_in_ask_mode


class ProjectChatHistoryContextServiceTests(unittest.TestCase):
    def test_render_chat_history_context_content_includes_roles_and_artifacts(self):
        messages = [
            SimpleNamespace(
                role="user",
                created_at=datetime(2026, 5, 20, 9, 10, tzinfo=timezone.utc),
                content="First question",
                document_path=None,
            ),
            SimpleNamespace(
                role="assistant",
                created_at=datetime(2026, 5, 20, 9, 11, tzinfo=timezone.utc),
                content="First answer",
                document_path="chat/output-1.md",
            ),
        ]

        rendered = _render_chat_history_context_content(messages)

        self.assertIn("USER", rendered)
        self.assertIn("ASSISTANT", rendered)
        self.assertIn("First question", rendered)
        self.assertIn("First answer", rendered)
        self.assertIn("[artifact] chat/output-1.md", rendered)

    def test_is_chat_history_boundary_context_requires_status_and_chat_id(self):
        chat_id = uuid4()
        context = SimpleNamespace(
            status="chat_history_boundary",
            attachments=[{"chat_id": str(chat_id), "boundary_message_id": str(uuid4())}],
        )

        self.assertTrue(_is_chat_history_boundary_context(context, chat_id))
        self.assertFalse(_is_chat_history_boundary_context(context, uuid4()))

    def test_extract_presigned_urls_from_em_documents_valid_shape(self):
        documents = [
            {"presigned_url_info": {"presigned_url": " https://signed.example/a "}},
            {"presigned_url_info": {"presigned_url": "https://signed.example/b"}},
        ]

        urls = _extract_presigned_urls_from_em_documents(documents)

        self.assertEqual(urls, ["https://signed.example/a", "https://signed.example/b"])

    def test_extract_presigned_urls_from_em_documents_ignores_missing_and_invalid_info(self):
        documents = [
            {"presigned_url_info": {"presigned_url": "https://signed.example/ok"}},
            {"presigned_url_info": "unexpected-string"},
            {"presigned_url_info": 123},
            {},
            {"presigned_url_info": {"presigned_url": "   "}},
            {"presigned_url_info": None},
        ]

        urls = _extract_presigned_urls_from_em_documents(documents)

        self.assertEqual(urls, ["https://signed.example/ok"])

    def test_extract_presigned_urls_from_em_documents_preserves_order_and_validates_document_shape(self):
        documents = [
            {"presigned_url_info": {"presigned_url": "https://signed.example/first"}},
            {"presigned_url_info": {"presigned_url": "https://signed.example/second"}},
            {"presigned_url_info": {"presigned_url": "https://signed.example/third"}},
        ]

        urls = _extract_presigned_urls_from_em_documents(documents)
        self.assertEqual(
            urls,
            [
                "https://signed.example/first",
                "https://signed.example/second",
                "https://signed.example/third",
            ],
        )

        with self.assertRaises(ValidationError):
            _extract_presigned_urls_from_em_documents([
                {"presigned_url_info": {"presigned_url": "https://signed.example/ok"}},
                "not-a-dict",
            ])


class AskModeDetectionTests(unittest.TestCase):
    def test_is_chat_session_in_ask_mode_true_when_message_exists(self):
        chat_id = uuid4()

        class _FakeResult:
            def first(self):
                return object()

        class _FakeSession:
            def __enter__(self):
                return self

            def __exit__(self, exc_type, exc, tb):
                return False

            def exec(self, _statement):
                return _FakeResult()

        with patch("app.services.project_service_new.Session", return_value=_FakeSession()):
            self.assertTrue(is_chat_session_in_ask_mode(chat_id, "tenant-1"))


if __name__ == "__main__":
    unittest.main()
