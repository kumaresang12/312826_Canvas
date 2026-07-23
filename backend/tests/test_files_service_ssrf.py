"""SSRF protections for presigned file downloads."""

from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest
from requests import Response

from app.services.files_service import FilesService


def _service(endpoint_url: str = "https://storage.example.com") -> FilesService:
	service = object.__new__(FilesService)
	service.minio_client = SimpleNamespace(endpoint_url=endpoint_url)
	return service


def _response(status_code: int, content: bytes = b"", location: str | None = None) -> Response:
	response = Response()
	response.status_code = status_code
	response._content = content
	if location is not None:
		response.headers["Location"] = location
	response.close = Mock()
	return response


def test_download_allows_configured_origin_and_preserves_signature() -> None:
	service = _service()
	response = _response(200, b"file contents")

	with patch(
		"app.services.files_service.requests.get",
		return_value=response,
	) as request_get:
		content = service._download_from_presigned_url(
			"https://storage.example.com:443/bucket/file.zip?X-Amz-Signature=abc#ignored"
		)

	assert content == b"file contents"
	request_get.assert_called_once_with(
		"https://storage.example.com/bucket/file.zip?X-Amz-Signature=abc",
		timeout=60,
		allow_redirects=False,
	)


@pytest.mark.parametrize(
	"url",
	[
		"http://storage.example.com/bucket/file.zip",
		"https://storage.example.com:444/bucket/file.zip",
		"https://storage.example.com:not-a-port/bucket/file.zip",
		"https://user:password@storage.example.com/bucket/file.zip",
		"https://storage.example.com.evil.test/bucket/file.zip",
		"https://127.0.0.1/latest/meta-data/",
		"file:///etc/passwd",
	],
)
def test_download_rejects_unapproved_origins(url: str) -> None:
	service = _service()

	with patch("app.services.files_service.requests.get") as request_get:
		with pytest.raises(ValueError):
			service._download_from_presigned_url(url)

	request_get.assert_not_called()


def test_download_follows_relative_same_origin_redirect() -> None:
	service = _service()
	redirect = _response(302, location="/bucket/final.zip?X-Amz-Signature=def")
	success = _response(200, b"redirected contents")

	with patch(
		"app.services.files_service.requests.get",
		side_effect=[redirect, success],
	) as request_get:
		content = service._download_from_presigned_url(
			"https://storage.example.com/bucket/file.zip?X-Amz-Signature=abc"
		)

	assert content == b"redirected contents"
	assert request_get.call_count == 2
	redirect.close.assert_called_once()
	success.close.assert_called_once()


def test_download_rejects_cross_origin_redirect() -> None:
	service = _service()
	redirect = _response(302, location="http://169.254.169.254/latest/meta-data/")

	with patch(
		"app.services.files_service.requests.get",
		return_value=redirect,
	) as request_get:
		with pytest.raises(ValueError, match="origin is not allowed"):
			service._download_from_presigned_url(
				"https://storage.example.com/bucket/file.zip?X-Amz-Signature=abc"
			)

	request_get.assert_called_once()
	redirect.close.assert_called_once()


def test_download_allows_four_redirects() -> None:
	service = _service()
	redirects = [
		_response(302, location=f"/bucket/redirect-{index}.zip")
		for index in range(4)
	]
	success = _response(200, b"final contents")
	responses = [*redirects, success]

	with patch(
		"app.services.files_service.requests.get",
		side_effect=responses,
	) as request_get:
		content = service._download_from_presigned_url(
			"https://storage.example.com/bucket/file.zip"
		)

	assert content == b"final contents"
	assert request_get.call_count == 5
	for response in responses:
		response.close.assert_called_once()


def test_download_rejects_fifth_redirect_and_closes_responses() -> None:
	service = _service()
	redirects = [
		_response(302, location=f"/bucket/redirect-{index}.zip")
		for index in range(5)
	]

	with patch(
		"app.services.files_service.requests.get",
		side_effect=redirects,
	) as request_get:
		with pytest.raises(ValueError, match="exceeded the redirect limit"):
			service._download_from_presigned_url(
				"https://storage.example.com/bucket/file.zip"
			)

	assert request_get.call_count == 5
	for response in redirects:
		response.close.assert_called_once()
