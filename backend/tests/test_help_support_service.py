"""Unit tests for HelpSupportS3Service."""

import unittest
from datetime import UTC, datetime
from unittest.mock import patch

from app.core.config import settings
from app.services.help_support_service import HelpSupportS3Service


class _FakePaginator:
    def paginate(self, **kwargs):
        assert kwargs["Bucket"] == "canvas-help"
        return [
            {
                "Contents": [
                    {
                        "Key": "videos/tutorial.mp4",
                        "Size": 5 * 1024 * 1024,
                        "LastModified": datetime(2026, 4, 24, 10, 0, tzinfo=UTC),
                    },
                    {
                        "Key": "docs/guide.pdf",
                        "Size": 1024,
                        "LastModified": datetime(2026, 4, 24, 11, 0, tzinfo=UTC),
                    },
                ]
            }
        ]


class _FakeS3Client:
    def get_paginator(self, name):
        if name != "list_objects_v2":
            raise AssertionError("unexpected paginator")
        return _FakePaginator()

    def generate_presigned_url(self, ClientMethod, Params, ExpiresIn):
        return f"https://example.local/{Params['Bucket']}/{Params['Key']}?expires={ExpiresIn}"


class HelpSupportS3ServiceTest(unittest.TestCase):
    def setUp(self):
        self._snapshot = {
            "help_bucket_name": settings.help_bucket_name,
            "help_presigned_default_hours": settings.help_presigned_default_hours,
            "help_presigned_max_hours": settings.help_presigned_max_hours,
            "help_s3_endpoint_url": settings.help_s3_endpoint_url,
            "help_s3_region": settings.help_s3_region,
            "help_s3_access_key": settings.help_s3_access_key,
            "help_s3_secret_key": settings.help_s3_secret_key,
            "minio_access_key": settings.minio_access_key,
            "minio_secret_key": settings.minio_secret_key,
            "minio_endpoint": settings.minio_endpoint,
            "minio_secure": settings.minio_secure,
        }

    def tearDown(self):
        for key, value in self._snapshot.items():
            setattr(settings, key, value)

    @patch("app.services.help_support_service.boto3.client", return_value=_FakeS3Client())
    def test_list_help_assets_groups_by_folder(self, _mock_client):
        settings.help_bucket_name = "canvas-help"
        service = HelpSupportS3Service()

        assets = service.list_help_assets()

        self.assertIn("user-guide", assets)
        self.assertIn("product-walkthrough", assets)
        self.assertIn("training", assets)
        self.assertEqual(len(assets["user-guide"]), 2)
        self.assertEqual(assets["user-guide"][0]["name"], "guide.pdf")
        self.assertEqual(assets["user-guide"][1]["name"], "tutorial.mp4")

    @patch("app.services.help_support_service.boto3.client", return_value=_FakeS3Client())
    def test_get_presigned_url_validates_max_hours(self, _mock_client):
        settings.help_presigned_default_hours = 24
        settings.help_presigned_max_hours = 48
        settings.help_bucket_name = "canvas-help"
        service = HelpSupportS3Service()

        result = service.get_presigned_url(
            object_key="videos/tutorial.mp4",
            expiration_hours=24,
        )

        self.assertEqual(result["expires_in_hours"], 24)
        self.assertIn("expires=86400", result["url"])

        with self.assertRaises(ValueError):
            service.get_presigned_url(
                object_key="videos/tutorial.mp4",
                expiration_hours=72,
            )

    @patch("app.services.help_support_service.boto3.client", return_value=_FakeS3Client())
    def test_resolve_endpoint_adds_scheme_for_bare_host(self, mock_client):
        settings.help_s3_endpoint_url = "dev01-minio.riai-le.accenture.com"
        settings.minio_secure = True

        HelpSupportS3Service()

        self.assertTrue(mock_client.called)
        kwargs = mock_client.call_args.kwargs
        self.assertEqual(
            kwargs.get("endpoint_url"),
            "https://dev01-minio.riai-le.accenture.com",
        )

    def test_list_help_assets_prefers_ppt_over_matching_pdf(self):
        class _TrainingPaginator:
            def paginate(self, **kwargs):
                assert kwargs["Bucket"] == "canvas-help"
                assert kwargs["Prefix"] == "training/"
                return [
                    {
                        "Contents": [
                            {
                                "Key": "training/ReinventionAI - Training Material.pdf",
                                "Size": 1024,
                                "LastModified": datetime(2026, 4, 24, 10, 0, tzinfo=UTC),
                            },
                            {
                                "Key": "training/ReinventionAI - Training Material.pptx",
                                "Size": 2048,
                                "LastModified": datetime(2026, 4, 24, 11, 0, tzinfo=UTC),
                            },
                        ]
                    }
                ]

        class _TrainingS3Client:
            def get_paginator(self, name):
                if name != "list_objects_v2":
                    raise AssertionError("unexpected paginator")
                return _TrainingPaginator()

        settings.help_bucket_name = "canvas-help"
        with patch("app.services.help_support_service.boto3.client", return_value=_TrainingS3Client()):
            service = HelpSupportS3Service()
            assets = service.list_help_assets("training")

        self.assertIn("training", assets)
        self.assertEqual(len(assets["training"]), 1)
        self.assertEqual(
            assets["training"][0]["key"],
            "training/ReinventionAI - Training Material.pptx",
        )

if __name__ == "__main__":
    unittest.main()
