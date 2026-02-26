import unittest

from pathlib import Path

class SmokeTest(unittest.TestCase):
    def test_import_project(self):
        # Basic sanity: project path exists and pyproject.toml is readable
        root = Path(__file__).resolve().parents[2]
        pyproject = root / "pyproject.toml"
        self.assertTrue(pyproject.exists(), f"Missing {pyproject}")
        content = pyproject.read_text(encoding="utf-8")
        self.assertIn("[tool.poetry]", content.lower() or "", "pyproject seems empty or not a Python project")

if __name__ == "__main__":
    unittest.main()
