"""Unit tests for project_service delete behavior."""

import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from app.api.exceptions import NotFoundError
from app.services.project_service import delete_project


class _ExecResult:
    def __init__(self, first_result=None, all_result=None):
        self._first_result = first_result
        self._all_result = all_result if all_result is not None else []

    def first(self):
        return self._first_result

    def all(self):
        return self._all_result


class _FakeSession:
    def __init__(self, exec_results):
        self._exec_results = list(exec_results)
        self.exec_calls = []
        self.deleted = []
        self.added = []
        self.commit_calls = 0

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def exec(self, statement):
        self.exec_calls.append(statement)
        if not self._exec_results:
            raise AssertionError("No mocked exec result left for statement")
        return self._exec_results.pop(0)

    def delete(self, value):
        self.deleted.append(value)

    def add(self, value):
        self.added.append(value)

    def commit(self):
        self.commit_calls += 1


class TestDeleteProjectCleansFavorites(unittest.TestCase):
    @patch("app.services.project_service.Session")
    def test_deletes_project_and_chat_session_favorites(self, mock_session_cls):
        tenant_id = "tenant-1"
        project_id = uuid4()
        chat_id_1 = uuid4()
        chat_id_2 = uuid4()

        project = SimpleNamespace(
            project_id=project_id,
            tenant_id=tenant_id,
            is_deleted=False,
            deleted_at=None,
            updated_at=None,
        )

        project_favorite = SimpleNamespace(id=uuid4())
        chat_favorite_1 = SimpleNamespace(id=uuid4())
        chat_favorite_2 = SimpleNamespace(id=uuid4())

        fake_session = _FakeSession(
            [
                _ExecResult(first_result=project),
                _ExecResult(all_result=[project_favorite]),
                _ExecResult(all_result=[chat_id_1, chat_id_2]),
                _ExecResult(all_result=[chat_favorite_1, chat_favorite_2]),
            ]
        )
        mock_session_cls.return_value = fake_session

        delete_project(project_id=project_id, tenant_id=tenant_id)

        self.assertTrue(project.is_deleted)
        self.assertIsNotNone(project.deleted_at)
        self.assertIsInstance(project.deleted_at, datetime)
        self.assertEqual(project.deleted_at.tzinfo, timezone.utc)
        self.assertEqual(project.updated_at, project.deleted_at)

        self.assertEqual(fake_session.commit_calls, 1)
        self.assertEqual(fake_session.added, [project])
        self.assertEqual(
            fake_session.deleted,
            [project_favorite, chat_favorite_1, chat_favorite_2],
        )

        stmt_sql = [str(stmt) for stmt in fake_session.exec_calls]
        self.assertTrue(any("favorite.project_id" in sql for sql in stmt_sql))
        self.assertTrue(any("favorite.chat_session_id" in sql for sql in stmt_sql))

    @patch("app.services.project_service.Session")
    def test_skips_chat_favorite_cleanup_when_project_has_no_chats(self, mock_session_cls):
        tenant_id = "tenant-2"
        project_id = uuid4()

        project = SimpleNamespace(
            project_id=project_id,
            tenant_id=tenant_id,
            is_deleted=False,
            deleted_at=None,
            updated_at=None,
        )

        fake_session = _FakeSession(
            [
                _ExecResult(first_result=project),
                _ExecResult(all_result=[]),
                _ExecResult(all_result=[]),
            ]
        )
        mock_session_cls.return_value = fake_session

        delete_project(project_id=project_id, tenant_id=tenant_id)

        self.assertTrue(project.is_deleted)
        self.assertEqual(fake_session.commit_calls, 1)
        self.assertEqual(fake_session.deleted, [])
        self.assertEqual(len(fake_session.exec_calls), 3)

    @patch("app.services.project_service.Session")
    def test_raises_not_found_when_project_is_missing(self, mock_session_cls):
        fake_session = _FakeSession([_ExecResult(first_result=None)])
        mock_session_cls.return_value = fake_session

        with self.assertRaises(NotFoundError):
            delete_project(project_id=uuid4(), tenant_id="tenant-3")

        self.assertEqual(fake_session.commit_calls, 0)
        self.assertEqual(fake_session.deleted, [])


if __name__ == "__main__":
    unittest.main()
