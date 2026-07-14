from app.core.error_codes import (
    build_error_payload,
    resolve_error_code,
)


def test_resolve_error_code_prefers_detail_error_code():
    code = resolve_error_code(
        400,
        {"error_code": "multilingual.language_not_supported"},
    )

    assert code == "MULTILINGUAL_LANGUAGE_NOT_SUPPORTED"


def test_resolve_error_code_falls_back_to_status_mapping():
    code = resolve_error_code(404, "Agent not found")

    assert code == "NOT_FOUND"


def test_build_error_payload_hides_debug_detail_when_debug_disabled():
    payload = build_error_payload(
        status_code=500,
        error="InternalServerError",
        error_code="internal_server_error",
        debug=False,
        debug_detail="db timeout",
    )

    assert payload == {
        "error": "InternalServerError",
        "error_code": "INTERNAL_SERVER_ERROR",
        "status_code": 500,
    }


def test_build_error_payload_includes_debug_detail_when_debug_enabled():
    payload = build_error_payload(
        status_code=400,
        error="ValidationError",
        error_code="validation_error",
        debug=True,
        debug_detail={"field": "language"},
    )

    assert payload == {
        "error": "ValidationError",
        "error_code": "VALIDATION_ERROR",
        "status_code": 400,
        "debug_detail": {"field": "language"},
    }
