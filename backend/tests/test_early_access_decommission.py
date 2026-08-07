import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.router import api_router


class EarlyAccessDecommissionTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(api_router)
        self.client = TestClient(app)

    def test_early_access_endpoints_return_404(self):
        response = self.client.get("/v1/early-access/request")
        self.assertEqual(response.status_code, 404)

        response = self.client.post(
            "/v1/early-access/request",
            json={
                "email": "jane.doe@company.com",
                "business_and_regions": "Products, North America",
                "markets_and_industry_details": "Retail and consumer goods",
                "location": "Chicago",
            },
        )
        self.assertEqual(response.status_code, 404)

        response = self.client.get("/v1/early-access/requests")
        self.assertEqual(response.status_code, 404)

    def test_early_access_endpoints_absent_from_openapi(self):
        response = self.client.get("/openapi.json")
        self.assertEqual(response.status_code, 200)

        paths = response.json().get("paths", {})
        self.assertNotIn("/v1/early-access/request", paths)
        self.assertNotIn("/v1/early-access/requests", paths)


if __name__ == "__main__":
    unittest.main()
