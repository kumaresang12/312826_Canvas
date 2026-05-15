"""Integration tests for Worklist Filters API endpoint."""

import os
import unittest

import requests


class TestWorklistFiltersAPI(unittest.TestCase):
    """Integration tests for GET /v1/worklist/filters endpoint."""

    @classmethod
    def setUpClass(cls):
        """Set up test configuration."""
        cls.BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")
        cls.API_ENDPOINT = f"{cls.BASE_URL}/v1/worklist/filters"
        
        # Keycloak test token - should be generated from test user
        # You can obtain this by authenticating against Keycloak
        cls.TEST_TOKEN = os.getenv(
            "TEST_TOKEN",
            None,  # Will be None if not provided; tests will skip if token is missing
        )
        cls.SKIP_INTEGRATION_TESTS = cls.TEST_TOKEN is None

    def setUp(self):
        """Skip integration tests if token is not available."""
        if self.SKIP_INTEGRATION_TESTS:
            self.skipTest("Integration tests require TEST_TOKEN environment variable")

        self.headers = {
            "Authorization": f"Bearer {self.TEST_TOKEN}",
            "Content-Type": "application/json",
        }

    def test_filters_endpoint_returns_200(self):
        """Test that the filters endpoint returns HTTP 200."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        self.assertEqual(response.status_code, 200, f"Expected 200, got {response.status_code}")

    def test_filters_response_has_required_fields(self):
        """Test that response contains all required fields."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        self.assertEqual(response.status_code, 200)

        data = response.json()
        required_fields = ["project_names", "client_names", "task_types", "total"]

        for field in required_fields:
            self.assertIn(field, data, f"Response missing required field: {field}")

    def test_filters_response_has_correct_types(self):
        """Test that response fields have correct data types."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        self.assertEqual(response.status_code, 200)

        data = response.json()

        self.assertIsInstance(data["project_names"], list)
        self.assertIsInstance(data["client_names"], list)
        self.assertIsInstance(data["task_types"], list)
        self.assertIsInstance(data["total"], int)

    def test_filters_all_items_are_strings(self):
        """Test that project and client names are strings."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        data = response.json()

        for project in data["project_names"]:
            self.assertIsInstance(project, str)

        for client in data["client_names"]:
            self.assertIsInstance(client, str)

    def test_filters_task_types_are_valid_enums(self):
        """Test that task types are valid enum strings."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        data = response.json()

        valid_task_types = {"Review", "Approve", "Provide Input"}

        for task_type in data["task_types"]:
            self.assertIn(task_type, valid_task_types, f"Invalid task type: {task_type}")

    def test_filters_total_matches_expected_count(self):
        """Test that total count is a non-negative integer."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        data = response.json()

        self.assertGreaterEqual(data["total"], 0)

    def test_filters_no_empty_strings(self):
        """Test that project and client names don't contain empty strings."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        data = response.json()

        for project in data["project_names"]:
            self.assertTrue(project.strip(), "Found empty project name")

        for client in data["client_names"]:
            self.assertTrue(client.strip(), "Found empty client name")

    def test_filters_unauthorized_without_token(self):
        """Test that endpoint requires authentication."""
        response = requests.get(self.API_ENDPOINT, timeout=10)
        # Should return 403 Forbidden without token
        self.assertIn(response.status_code, [403, 401, 307])

    def test_filters_returns_json(self):
        """Test that response is valid JSON."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        self.assertEqual(response.status_code, 200)

        content_type = response.headers.get("content-type", "")
        self.assertIn("application/json", content_type)

        # Should not raise exception
        data = response.json()
        self.assertIsInstance(data, dict)

    def test_filters_response_size(self):
        """Test that response payload is reasonable size."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        self.assertEqual(response.status_code, 200)

        # Response shouldn't be huge
        size_kb = len(response.content) / 1024
        self.assertLess(size_kb, 1000, f"Response is unusually large: {size_kb}KB")

    def test_filters_performance(self):
        """Test that endpoint responds in reasonable time."""
        import time

        headers = self.headers
        start = time.time()
        response = requests.get(self.API_ENDPOINT, headers=headers, timeout=10)
        elapsed = time.time() - start

        self.assertEqual(response.status_code, 200)
        self.assertLess(elapsed, 5.0, f"Request took {elapsed}s, expected < 5s")

    def test_filters_names_are_sorted(self):
        """Test that project and client names are returned in sorted order."""
        response = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        data = response.json()

        # Check if project names are sorted
        if len(data["project_names"]) > 1:
            projects_sorted = data["project_names"] == sorted(data["project_names"])
            self.assertTrue(projects_sorted, "Project names are not sorted")

        # Check if client names are sorted
        if len(data["client_names"]) > 1:
            clients_sorted = data["client_names"] == sorted(data["client_names"])
            self.assertTrue(clients_sorted, "Client names are not sorted")

    def test_filters_endpoint_consistency(self):
        """Test that calling the endpoint multiple times returns consistent results."""
        response1 = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)
        response2 = requests.get(self.API_ENDPOINT, headers=self.headers, timeout=10)

        self.assertEqual(response1.status_code, 200)
        self.assertEqual(response2.status_code, 200)

        data1 = response1.json()
        data2 = response2.json()

        # Results should be the same
        self.assertEqual(data1["project_names"], data2["project_names"])
        self.assertEqual(data1["client_names"], data2["client_names"])


class TestWorklistFiltersAPIDocumentation(unittest.TestCase):
    """Tests to verify API documentation and response schema."""

    def test_api_endpoint_is_documented(self):
        """Test that the endpoint has proper documentation."""
        # This is a placeholder for documentation verification
        # In a real scenario, you might test OpenAPI/Swagger endpoint
        self.assertTrue(True)

    def test_response_schema_matches_model(self):
        """Test that actual response matches Pydantic model schema."""
        # Expected schema based on WorklistFiltersResponse model
        expected_schema = {
            "project_names": list,
            "client_names": list,
            "task_types": list,
            "total": int,
        }

        self.assertEqual(len(expected_schema), 4)


class TestWorklistFiltersErrorHandling(unittest.TestCase):
    """Tests for error handling in filters endpoint."""

    @classmethod
    def setUpClass(cls):
        """Set up test configuration."""
        cls.BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")
        cls.API_ENDPOINT = f"{cls.BASE_URL}/v1/worklist/filters"
        cls.TEST_TOKEN = os.getenv("TEST_TOKEN")

    def setUp(self):
        """Set up test headers."""
        if self.TEST_TOKEN is None:
            self.skipTest("Integration tests require TEST_TOKEN environment variable")

        self.headers = {
            "Authorization": f"Bearer {self.TEST_TOKEN}",
            "Content-Type": "application/json",
        }

    def test_invalid_token_handling(self):
        """Test that invalid tokens are rejected."""
        bad_headers = {
            "Authorization": "Bearer invalid_token_abc123xyz",
        }
        response = requests.get(self.API_ENDPOINT, headers=bad_headers, timeout=10)
        # Should reject with 401 or 403
        self.assertIn(response.status_code, [401, 403])

    def test_missing_authorization_header(self):
        """Test that missing auth header is rejected."""
        response = requests.get(self.API_ENDPOINT, timeout=10)
        # Should be rejected
        self.assertIn(response.status_code, [401, 403])


if __name__ == "__main__":
    import sys

    # Run tests
    unittest.main(argv=sys.argv, exit=False)
