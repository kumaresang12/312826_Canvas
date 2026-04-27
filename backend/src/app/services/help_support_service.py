"""Service for Help & Support asset operations on S3-compatible storage."""

from __future__ import annotations

import logging
import mimetypes
from datetime import datetime
from typing import Any

import boto3
from botocore.client import BaseClient
from botocore.exceptions import ClientError

from app.core.config import settings

logger = logging.getLogger(__name__)


class HelpSupportS3Service:
    """Encapsulates Help & Support asset operations over S3-compatible APIs."""

    # Predefined categories for content organization
    CATEGORIES = {
        "user-guide",
        "product-walkthrough",
        "training",
    }

    # Keep explicit mappings for common office formats because mimetypes may vary by host image.
    CONTENT_TYPE_OVERRIDES = {
        ".ppt": "application/vnd.ms-powerpoint",
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ".doc": "application/msword",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xls": "application/vnd.ms-excel",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".pdf": "application/pdf",
    }

    def __init__(self) -> None:
        resolved_bucket = settings.help_bucket_name.strip() or settings.minio_bucket_name.strip()
        self.bucket_name = resolved_bucket or "canvas-help"

        resolved_thumbnails_bucket = settings.help_thumbnails_bucket_name.strip()
        self.thumbnails_bucket_name = resolved_thumbnails_bucket or f"{self.bucket_name}-thumbnails"
        self.default_expiration_hours = max(1, settings.help_presigned_default_hours)
        self.max_expiration_hours = min(168, max(1, settings.help_presigned_max_hours))
        self.s3_client = self._build_s3_client()

    def _normalize_endpoint_url(self, endpoint: str) -> str:
        """Ensure endpoint includes scheme for boto3 endpoint_url."""
        normalized = endpoint.strip().rstrip("/")
        if normalized.lower().startswith("http://") or normalized.lower().startswith("https://"):
            return normalized

        scheme = "https" if settings.minio_secure else "http"
        return f"{scheme}://{normalized}"

    def _resolve_endpoint_url(self) -> str | None:
        """Resolve endpoint URL for S3-compatible access with MinIO fallback."""
        explicit_endpoint = settings.help_s3_endpoint_url.strip()
        if explicit_endpoint:
            return self._normalize_endpoint_url(explicit_endpoint)

        minio_endpoint = settings.minio_endpoint.strip()
        if not minio_endpoint:
            return None

        return self._normalize_endpoint_url(minio_endpoint)

    def _build_s3_client(self) -> BaseClient:
        """Create boto3 S3 client for AWS S3 or MinIO-compatible endpoint."""
        endpoint_url = self._resolve_endpoint_url()
        kwargs: dict[str, Any] = {
            "service_name": "s3",
            "region_name": settings.help_s3_region,
            "verify": settings.help_s3_verify_ssl,
        }
        if endpoint_url:
            kwargs["endpoint_url"] = endpoint_url

        access_key = settings.help_s3_access_key.strip() or settings.minio_access_key.strip()
        secret_key = settings.help_s3_secret_key.strip() or settings.minio_secret_key.strip()
        if access_key and secret_key:
            kwargs["aws_access_key_id"] = access_key
            kwargs["aws_secret_access_key"] = secret_key

        return boto3.client(**kwargs)

    def _normalize_prefix(self, folder: str | None) -> str:
        if not folder:
            return ""
        normalized = folder.strip().strip("/")
        return f"{normalized}/" if normalized else ""

    def _to_iso(self, value: Any) -> str | None:
        if isinstance(value, datetime):
            return value.isoformat()
        if value is None:
            return None
        return str(value)

    def _guess_content_type(self, object_key: str, fallback: str = "application/octet-stream") -> str:
        _, ext = object_key.rsplit(".", 1) if "." in object_key else ("", "")
        if ext:
            explicit = self.CONTENT_TYPE_OVERRIDES.get(f".{ext.lower()}")
            if explicit:
                return explicit
        guessed, _ = mimetypes.guess_type(object_key)
        return guessed or fallback

    def _validate_expiration_hours(self, expiration_hours: int | None) -> int:
        candidate = expiration_hours or self.default_expiration_hours
        if candidate < 1:
            raise ValueError("expiration_hours must be at least 1")
        if candidate > self.max_expiration_hours:
            raise ValueError(
                f"expiration_hours must be at most {self.max_expiration_hours} hour(s)"
            )
        return candidate

    def _filter_preferred_assets(self, assets: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Keep PPT/PPTX variants and drop matching PDF files with the same base name."""
        ppt_bases: set[tuple[str, str]] = set()
        for asset in assets:
            key = str(asset.get("key") or "")
            if not key or "." not in key:
                continue
            folder, filename = key.rsplit("/", 1) if "/" in key else ("", key)
            stem, ext = filename.rsplit(".", 1)
            if ext.lower() in {"ppt", "pptx"}:
                ppt_bases.add((folder.lower(), stem.lower()))

        filtered_assets: list[dict[str, Any]] = []
        for asset in assets:
            key = str(asset.get("key") or "")
            if not key or "." not in key:
                filtered_assets.append(asset)
                continue

            folder, filename = key.rsplit("/", 1) if "/" in key else ("", key)
            stem, ext = filename.rsplit(".", 1)
            if ext.lower() == "pdf" and (folder.lower(), stem.lower()) in ppt_bases:
                continue
            filtered_assets.append(asset)

        return filtered_assets

    def list_help_assets(self, folder: str | None = None) -> dict[str, list[dict[str, Any]]]:
        """List help assets grouped by predefined categories (user-guide, product-walkthrough, training)."""
        grouped_assets: dict[str, list[dict[str, Any]]] = {}
        
        # If a specific folder is requested, list only that folder
        if folder and folder in self.CATEGORIES:
            prefix = self._normalize_prefix(folder)
            paginator = self.s3_client.get_paginator("list_objects_v2")
            assets = []

            try:
                for page in paginator.paginate(Bucket=self.bucket_name, Prefix=prefix):
                    for obj in page.get("Contents", []):
                        key = str(obj.get("Key") or "")
                        if not key or key.endswith("/"):
                            continue
                        size = int(obj.get("Size") or 0)
                        assets.append(
                            {
                                "key": key,
                                "name": key.rsplit("/", 1)[-1],
                                "size": size,
                                "size_mb": round(size / (1024 * 1024), 2),
                                "modified": self._to_iso(obj.get("LastModified")),
                                "content_type": self._guess_content_type(key),
                            }
                        )
                assets = self._filter_preferred_assets(assets)
                assets.sort(key=lambda asset: asset["name"].lower())
                grouped_assets[folder] = assets
            except ClientError as exc:
                logger.warning(f"Failed to list assets in folder {folder}: {exc}")
            return grouped_assets

        # If no folder specified, list all three categories
        for category in self.CATEGORIES:
            prefix = f"{category}/"
            paginator = self.s3_client.get_paginator("list_objects_v2")
            assets = []

            try:
                for page in paginator.paginate(Bucket=self.bucket_name, Prefix=prefix):
                    for obj in page.get("Contents", []):
                        key = str(obj.get("Key") or "")
                        if not key or key.endswith("/"):
                            continue
                        size = int(obj.get("Size") or 0)
                        assets.append(
                            {
                                "key": key,
                                "name": key.rsplit("/", 1)[-1],
                                "size": size,
                                "size_mb": round(size / (1024 * 1024), 2),
                                "modified": self._to_iso(obj.get("LastModified")),
                                "content_type": self._guess_content_type(key),
                            }
                        )
                assets = self._filter_preferred_assets(assets)
                assets.sort(key=lambda asset: asset["name"].lower())
                if assets:
                    grouped_assets[category] = assets
            except ClientError as exc:
                logger.warning(f"Failed to list assets in category {category}: {exc}")

        return grouped_assets

    def get_presigned_url(
        self,
        object_key: str,
        expiration_hours: int | None = None,
        inline: bool = True,
    ) -> dict[str, Any]:
        """Generate long-lived presigned URL for a help asset."""
        normalized_key = object_key.strip().strip("/")
        if not normalized_key:
            raise ValueError("object_key is required")

        expires_hours = self._validate_expiration_hours(expiration_hours)
        expires_in = expires_hours * 3600

        filename = normalized_key.rsplit("/", 1)[-1]
        disposition = "inline" if inline else "attachment"
        params = {
            "Bucket": self.bucket_name,
            "Key": normalized_key,
            "ResponseContentDisposition": f'{disposition}; filename="{filename}"',
        }

        url = self.s3_client.generate_presigned_url(
            ClientMethod="get_object",
            Params=params,
            ExpiresIn=expires_in,
        )
        return {"url": str(url), "expires_in_hours": expires_hours}

    def get_object_metadata(self, object_key: str) -> dict[str, Any]:
        """Return object metadata including optional thumbnail URL for videos."""
        normalized_key = object_key.strip().strip("/")
        if not normalized_key:
            raise ValueError("object_key is required")

        bucket = self._get_bucket_for_key(normalized_key)
        metadata = self.s3_client.head_object(Bucket=bucket, Key=normalized_key)
        size = int(metadata.get("ContentLength") or 0)
        content_type = str(
            metadata.get("ContentType") or self._guess_content_type(normalized_key)
        )
        thumbnail_url = self.get_asset_thumbnail_url(normalized_key)

        return {
            "key": normalized_key,
            "size": size,
            "size_mb": round(size / (1024 * 1024), 2),
            "content_type": content_type,
            "modified": self._to_iso(metadata.get("LastModified")),
            "thumbnail_url": thumbnail_url,
        }

    def get_video_thumbnail_url(self, video_key: str) -> str | None:
        """Return thumbnail URL for a video if a thumbnail object exists."""
        return self.get_asset_thumbnail_url(video_key)

    def get_asset_thumbnail_url(self, object_key: str) -> str | None:
        """Return thumbnail URL for an asset if a matching .jpg thumbnail exists."""
        normalized_key = object_key.strip().strip("/")
        if not normalized_key:
            raise ValueError("object_key is required")

        thumbnail_key = f"{normalized_key}.jpg"
        try:
            self.s3_client.head_object(
                Bucket=self.thumbnails_bucket_name,
                Key=thumbnail_key,
            )
        except ClientError as exc:
            error_code = str(exc.response.get("Error", {}).get("Code", ""))
            if error_code in {"404", "NoSuchKey", "NotFound"}:
                return None
            raise

        expires_in = min(self.max_expiration_hours, 168) * 3600
        return str(
            self.s3_client.generate_presigned_url(
                ClientMethod="get_object",
                Params={"Bucket": self.thumbnails_bucket_name, "Key": thumbnail_key},
                ExpiresIn=expires_in,
            )
        )

    def stream_object(self, object_key: str, byte_range: str | None = None) -> dict[str, Any]:
        """Return an object stream and related response metadata."""
        normalized_key = object_key.strip().strip("/")
        if not normalized_key:
            raise ValueError("object_key is required")

        kwargs: dict[str, Any] = {
            "Bucket": self.bucket_name,
            "Key": normalized_key,
        }
        if byte_range:
            kwargs["Range"] = byte_range

        response = self.s3_client.get_object(**kwargs)
        body = response["Body"]
        content_type = str(
            response.get("ContentType") or self._guess_content_type(normalized_key)
        )
        headers = {
            "Accept-Ranges": "bytes",
            "Content-Type": content_type,
        }
        if response.get("ContentLength") is not None:
            headers["Content-Length"] = str(response["ContentLength"])
        if response.get("ContentRange"):
            headers["Content-Range"] = str(response["ContentRange"])

        return {
            "body": body,
            "headers": headers,
            "status_code": 206 if byte_range else 200,
        }
