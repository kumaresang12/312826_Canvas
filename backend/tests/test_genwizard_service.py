import json

from app.services.genwizard_service import _normalize_payload


def test_normalize_manager_envelope_extracts_presigned_url_and_conv_id() -> None:
    payload = {
        "data": {
            "id": "run-123",
            "output": json.dumps(
                {
                    "status": "succeeded",
                    "presigned_url": "https://example.com/out.md",
                    "metadata": {
                        "conversation_id": "conv-1",
                        "step_id": "step-1",
                    },
                }
            ),
        }
    }

    normalized = _normalize_payload(payload)

    assert normalized.source == "manager-envelope"
    assert normalized.run_id == "run-123"
    assert normalized.status == "completed"
    assert normalized.conv_id == "conv-1"
    assert normalized.step_id == "step-1"
    assert normalized.presigned_url == "https://example.com/out.md"


def test_normalize_run_completed_shape_prefers_result_ref() -> None:
    payload = {
        "version": "v1",
        "run_id": "run-456",
        "status": "completed",
        "result_ref": "https://example.com/result.md",
    }

    normalized = _normalize_payload(payload)

    assert normalized.source == "run-completed"
    assert normalized.run_id == "run-456"
    assert normalized.status == "completed"
    assert normalized.presigned_url == "https://example.com/result.md"


def test_normalize_conv_step_output_reads_nested_output_json() -> None:
    payload = {
        "conv_id": "conv-xyz",
        "step_id": "step-xyz",
        "output": json.dumps(
            {
                "status": "failed",
                "error_reason": "download failed",
                "result": {
                    "presigned_url": "https://example.com/nested.md",
                },
            }
        ),
    }

    normalized = _normalize_payload(payload)

    assert normalized.source == "conv-step-output"
    assert normalized.run_id == "conv-xyz"
    assert normalized.status == "failed"
    assert normalized.presigned_url == "https://example.com/nested.md"
    assert normalized.error_reason == "download failed"
