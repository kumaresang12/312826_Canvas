"""Basic smoke tests to ensure the project is importable and functional."""

import unittest
from datetime import datetime


class SmokeTest(unittest.TestCase):
    """Minimal tests that guarantee basic imports work and coverage > 0."""

    def test_import_app_models(self):
        """Verify core model modules are importable."""
        from app.models.health import HealthResponse

        resp = HealthResponse(status="ok", checked_at=datetime.now())
        self.assertEqual(resp.status, "ok")
        self.assertIsInstance(resp.checked_at, datetime)

    def test_import_utils_ids(self):
        """Verify utility id generation works."""
        from app.utils.ids import generate_id

        uid = generate_id()
        self.assertIsInstance(uid, str)
        self.assertTrue(len(uid) > 0)

    def test_import_utils_time(self):
        """Verify time utility is importable."""
        from app.utils.time import now_utc

        now = now_utc()
        self.assertIsInstance(now, datetime)


if __name__ == "__main__":
    unittest.main()
