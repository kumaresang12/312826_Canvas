"""Service-level tests for favorites_service."""

import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.services.favorites_service import list_favorites


class TestListFavorites(unittest.TestCase):
    """Verify favorites list behavior for edge cases."""

    @patch("app.services.favorites_service.Session")
    def test_deleted_chat_session_favorite_is_excluded(self, mock_session_factory):
        tenant_id = "tenant-1"
        user_id = "user-1"
        chat_id = uuid4()

        favorite_row = SimpleNamespace(
            id=uuid4(),
            entity_type="chat_session",
            project_id=None,
            chat_session_id=chat_id,
            agent_id=None,
            tool_id=None,
            user_id=user_id,
            favorite_created_at=datetime.now(timezone.utc),
            entity_created_at=None,
            entity_updated_at=None,
        )

        first_exec = MagicMock()
        first_exec.all.return_value = [favorite_row]

        # Simulate no active chat rows found (deleted/missing chat).
        second_exec = MagicMock()
        second_exec.all.return_value = []

        mock_session = MagicMock()
        mock_session.exec.side_effect = [first_exec, second_exec]

        mock_cm = MagicMock()
        mock_cm.__enter__.return_value = mock_session
        mock_cm.__exit__.return_value = False
        mock_session_factory.return_value = mock_cm

        result = list_favorites(tenant_id=tenant_id, user_id=user_id, entity_type="chat_session")

        self.assertEqual(result, [])


if __name__ == "__main__":
    unittest.main()
