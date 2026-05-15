"""MinIO client utility for handling interactions with MinIO server."""

import io
import logging
from typing import BinaryIO, cast

import boto3
from botocore.config import Config as BotoConfig
from minio import Minio
from minio.error import S3Error

logger = logging.getLogger(__name__)


def build_object_path(tenant_id: str, project_id: str | None, chat_id: str, filename: str) -> str:
    """Build the canonical MinIO object path for an artifact.

    Returns a path of the form ``<tenant_id>/<project_id>/<chat_id>/<filename>`` when
    `project_id` is provided, otherwise ``<tenant_id>/<chat_id>/<filename>``.
    All call-sites should use this helper so the layout is defined in one place.
    """
    if project_id:
        return f"{tenant_id}/{project_id}/{chat_id}/{filename}"
    return f"{tenant_id}/{chat_id}/{filename}"


class MinioClient:
    """Client for interacting with MinIO object storage."""

    def __init__(
        self, endpoint: str, access_key: str, secret_key: str, secure: bool = False
    ):
        """Initialize the MinIO client."""
        # Strip scheme and trailing slashes — MinIO SDK expects bare host:port
        clean_endpoint = endpoint.strip()
        effective_secure = secure
        bare_host = clean_endpoint
        for prefix in ("https://", "http://"):
            if bare_host.lower().startswith(prefix):
                effective_secure = prefix.lower().startswith("https://")
                bare_host = bare_host[len(prefix) :]
                break
        bare_host = bare_host.rstrip("/")
        scheme = "https" if effective_secure else "http"

        normalized_access_key = access_key.strip()
        normalized_secret_key = secret_key.strip()

        # Store credentials & endpoint for boto3 presigned-URL generation
        self._access_key = normalized_access_key
        self._secret_key = normalized_secret_key
        self.endpoint_url = f"{scheme}://{bare_host}"

        logger.info("Initializing MinIO client with endpoint: %s", self.endpoint_url)
        self.client = Minio(
            bare_host,
            access_key=normalized_access_key,
            secret_key=normalized_secret_key,
            secure=effective_secure,
        )

    def ensure_bucket(self, bucket_name: str) -> None:
        """Create the bucket if it does not already exist."""
        try:
            if not self.client.bucket_exists(bucket_name):
                self.client.make_bucket(bucket_name)
                logger.info("Created bucket '%s'", bucket_name)
        except S3Error as e:
            if getattr(e, "code", None) == "AccessDenied":
                logger.warning(
                    "Access denied while checking bucket '%s'. "
                    "Skipping bucket-existence check and continuing with direct object operations.",
                    bucket_name,
                )
                return
            logger.error("Error ensuring bucket '%s': %s", bucket_name, e)
            raise

    def upload_stream(
        self,
        bucket_name: str,
        object_name: str,
        data: bytes,
        content_type: str = "application/octet-stream",
    ) -> None:
        """Upload in-memory bytes to the specified bucket."""
        stream = io.BytesIO(data)

        def _put() -> None:
            stream.seek(0)
            self.client.put_object(
                bucket_name,
                object_name,
                stream,
                length=len(data),
                content_type=content_type,
            )

        try:
            _put()
            logger.info(
                "Stream uploaded to bucket '%s' as '%s' (%d bytes).",
                bucket_name,
                object_name,
                len(data),
            )
        except S3Error as e:
            if getattr(e, "code", None) in {"NoSuchBucket", "NotFound"}:
                logger.warning(
                    "Bucket '%s' missing during upload; attempting to create and retry.",
                    bucket_name,
                )
                self.ensure_bucket(bucket_name)
                _put()
                logger.info(
                    "Stream uploaded to bucket '%s' as '%s' (%d bytes) after bucket create.",
                    bucket_name,
                    object_name,
                    len(data),
                )
                return
            logger.error(
                "Error uploading stream to '%s/%s': %s", bucket_name, object_name, e
            )
            raise

    def upload_file_object(
        self,
        bucket_name: str,
        object_name: str,
        file_obj: io.IOBase,
        length: int,
        content_type: str = "application/octet-stream",
    ) -> None:
        """Upload a seekable file-like object to the specified bucket."""
        binary_file_obj = cast(BinaryIO, file_obj)

        def _put() -> None:
            binary_file_obj.seek(0)
            self.client.put_object(
                bucket_name,
                object_name,
                binary_file_obj,
                length=length,
                content_type=content_type,
            )

        try:
            _put()
            logger.info(
                "File object uploaded to bucket '%s' as '%s' (%d bytes).",
                bucket_name,
                object_name,
                length,
            )
        except S3Error as e:
            if getattr(e, "code", None) in {"NoSuchBucket", "NotFound"}:
                logger.warning(
                    "Bucket '%s' missing during upload; attempting to create and retry.",
                    bucket_name,
                )
                self.ensure_bucket(bucket_name)
                _put()
                logger.info(
                    "File object uploaded to bucket '%s' as '%s' (%d bytes) after bucket create.",
                    bucket_name,
                    object_name,
                    length,
                )
                return
            logger.error(
                "Error uploading file object to '%s/%s': %s",
                bucket_name,
                object_name,
                e,
            )
            raise

    def download_bytes(self, bucket_name: str, object_name: str) -> bytes:
        """Download an object from MinIO and return its contents as bytes."""
        response = None
        try:
            response = self.client.get_object(bucket_name, object_name)
            data = response.read()
            logger.info(
                "Downloaded '%s/%s' (%d bytes).",
                bucket_name,
                object_name,
                len(data),
            )
            return data
        except S3Error as e:
            logger.error("Error downloading '%s/%s': %s", bucket_name, object_name, e)
            raise
        except Exception as e:
            logger.error(
                "Unexpected error reading '%s/%s': %s", bucket_name, object_name, e
            )
            raise
        finally:
            if response is not None:
                try:
                    response.close()
                finally:
                    response.release_conn()

    def generate_presigned_url(
        self, bucket_name: str, object_name: str, expires_in: int = 3600
    ) -> str:
        """Generate a presigned URL for an existing object using boto3.

        This method validates that both the bucket and object exist before
        generating the URL. It raises ``ValueError`` for invalid inputs and
        propagates ``S3Error`` for MinIO-side lookup failures.
        """
        try:
            if expires_in <= 0 or expires_in > 604800:
                raise ValueError("expires_in must be between 1 and 604800 seconds")

            if not self.client.bucket_exists(bucket_name):
                raise ValueError(f"Bucket '{bucket_name}' does not exist")

            self.client.stat_object(bucket_name, object_name)

            s3 = boto3.client(
                "s3",
                endpoint_url=self.endpoint_url,
                aws_access_key_id=self._access_key,
                aws_secret_access_key=self._secret_key,
                config=BotoConfig(signature_version="s3v4"),
                region_name="us-east-1",
            )

            url = s3.generate_presigned_url(
                ClientMethod="get_object",
                Params={"Bucket": bucket_name, "Key": object_name},
                ExpiresIn=expires_in,
            )

            logger.info(
                "Generated presigned URL for '%s/%s' (expires in %d seconds).",
                bucket_name,
                object_name,
                expires_in,
            )
            return str(url)
        except ValueError:
            raise
        except S3Error as e:
            if getattr(e, "code", "") in {"NoSuchKey", "NoSuchObject", "NoSuchBucket"}:
                logger.error(
                    "Cannot generate presigned URL because '%s/%s' was not found: %s",
                    bucket_name,
                    object_name,
                    e,
                )
                raise ValueError(
                    f"Object '{object_name}' does not exist in bucket '{bucket_name}'"
                ) from e
            logger.error(
                "Error validating object '%s/%s' before presigning: %s",
                bucket_name,
                object_name,
                e,
            )
            raise
        except Exception as e:
            logger.error(
                "Error generating presigned URL for '%s/%s': %s",
                bucket_name,
                object_name,
                e,
            )
            raise

    def delete_object(self, bucket: str, object_path: str) -> None:
        """Delete object from MinIO"""
        try:
            self.client.remove_object(bucket, object_path)
        except Exception as e:
            raise Exception(f"Failed to delete object '{object_path}': {str(e)}")