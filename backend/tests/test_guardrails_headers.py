"""Guardrails HTTP request headers match the service contract."""

from app.services.guardrails import _request_headers


def test_request_headers_include_accept_language_default_en():
    headers = _request_headers(service_token="tok")
    assert headers["Authorization"] == "Bearer tok"
    assert headers["Content-Type"] == "application/json"
    assert headers["Accept-Language"] == "en"


def test_request_headers_use_resolved_accept_language():
    headers = _request_headers(service_token="tok", accept_language="fr-FR")
    assert headers["Accept-Language"] == "fr-FR"


def test_request_headers_blank_language_falls_back_to_en():
    headers = _request_headers(service_token="tok", accept_language="   ")
    assert headers["Accept-Language"] == "en"
