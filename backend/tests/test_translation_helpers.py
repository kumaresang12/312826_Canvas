"""Tests for execution-payload description translation helpers.

Sample payload mirrors a real IH EXECUTION_PAYLOAD embedded in chat content:
``<!-- EXECUTION_PAYLOAD ```json ... ``` -->``

Change ``TARGET_LANGUAGE`` below to exercise a different locale
(``ja``, ``de``, ``fr``, ``es``, ``en``, …). English / empty → no LLM call
(English fallback).
"""

from __future__ import annotations

import json
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.helpers.translation_helpers import (
    _parse_translation_response,
    apply_description_translations,
    collect_description_fields,
    is_english_language,
    resolve_language,
    translate_execution_payload_descriptions,
)

# ---------------------------------------------------------------------------
# Change this single value to test another language.
# Examples: "zh", "zh-CN", "ja", "de", "fr", "es", "en"
# ---------------------------------------------------------------------------
TARGET_LANGUAGE = "zh"

# Real IH EXECUTION_PAYLOAD shape (from logger / chat stream content).
SAMPLE_PAYLOAD: dict[str, Any] = {
    "strategy": "single-shot-llm-matching",
    "model": "bedrock-claude-sonnet-4-5",
    "matches": [
        {
            "phase": "Phase 1: Discovery & Assessment",
            "phase_description": (
                "Establish the current application estate baseline and identify "
                "modernization scope, risks, dependencies, and constraints."
            ),
            "sub_phase": "Portfolio Baseline",
            "sub_phase_description": (
                "Assess applications, integrations, data flows, infrastructure "
                "dependencies, and operational complexity across the legacy estate."
            ),
            "stepNumber": "Step: 1",
            "step_name": "Legacy Portfolio Assessment",
            "step_description": (
                "Assess the 20-plus legacy application portfolio, dependencies, "
                "data flows, and operational risks. Produce a prioritized "
                "modernization inventory for cloud migration planning."
            ),
            "skills": [
                "strategic-analysis",
                "market-intelligence",
                "requirements-analysis",
                "value-assessment",
                "stakeholder-management",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "analyst-003"},
            "primaryScore": 0.89,
            "secondaryAgents": [
                {"agentId": "architect-002", "score": 0.85},
                {"agentId": "master-005", "score": 0.62},
                {"agentId": "engineer-006", "score": 0.48},
            ],
        },
        {
            "phase": "Phase 1: Discovery & Assessment",
            "phase_description": (
                "Establish the current application estate baseline and identify "
                "modernization scope, risks, dependencies, and constraints."
            ),
            "sub_phase": "Disposition Analysis",
            "sub_phase_description": (
                "Evaluate each application against modernization patterns, "
                "business criticality, technical complexity, and migration readiness."
            ),
            "stepNumber": "Step: 2",
            "step_name": "Application Disposition Analysis",
            "step_description": (
                "Classify each application using rehost, replatform, refactor, "
                "retire, replace, or retain patterns. Deliver a disposition matrix "
                "with sequencing rationale and business impact."
            ),
            "skills": [
                "strategic-analysis",
                "market-intelligence",
                "requirements-analysis",
                "value-assessment",
                "stakeholder-management",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "analyst-003"},
            "primaryScore": 0.91,
            "secondaryAgents": [
                {"agentId": "architect-002", "score": 0.87},
                {"agentId": "master-005", "score": 0.65},
                {"agentId": "designer-008", "score": 0.42},
            ],
        },
        {
            "phase": "Phase 2: Strategy & Design",
            "phase_description": (
                "Define the target cloud strategy, operating model, migration "
                "patterns, and architectural guardrails."
            ),
            "sub_phase": "Cloud Architecture Blueprint",
            "sub_phase_description": (
                "Design cloud foundations, integration patterns, security "
                "controls, data services, and platform standards."
            ),
            "stepNumber": "Step: 3",
            "step_name": "Cloud Target Architecture",
            "step_description": (
                "Design the target cloud architecture, landing zones, integration "
                "patterns, and security controls. Produce architecture blueprints "
                "aligned to scalability, compliance, and Samsung operating standards."
            ),
            "skills": [
                "system-design",
                "api-design",
                "cloud-architecture",
                "enterprise-integration",
                "technology-strategy",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "architect-002"},
            "primaryScore": 0.95,
            "secondaryAgents": [
                {"agentId": "analyst-003", "score": 0.68},
                {"agentId": "engineer-004", "score": 0.61},
                {"agentId": "master-005", "score": 0.52},
            ],
        },
        {
            "phase": "Phase 2: Strategy & Design",
            "phase_description": (
                "Define the target cloud strategy, operating model, migration "
                "patterns, and architectural guardrails."
            ),
            "sub_phase": "Wave Planning",
            "sub_phase_description": (
                "Create migration waves, sequencing logic, release governance, "
                "rollback planning, and stakeholder checkpoints."
            ),
            "stepNumber": "Step: 4",
            "step_name": "Migration Roadmap Planning",
            "step_description": (
                "Build a wave-based migration roadmap covering dependencies, "
                "environments, release windows, and rollback plans. Deliver a "
                "phased execution plan for predictable cloud migration."
            ),
            "skills": [
                "delivery-planning",
                "story-epic-management",
                "team-enablement",
                "continuous-improvement",
                "agile-transformation",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "master-005"},
            "primaryScore": 0.92,
            "secondaryAgents": [
                {"agentId": "analyst-003", "score": 0.81},
                {"agentId": "architect-002", "score": 0.73},
                {"agentId": "engineer-006", "score": 0.55},
            ],
        },
        {
            "phase": "Phase 3: Implementation & Build",
            "phase_description": (
                "Execute the modernization and migration work through a controlled, "
                "automated, and repeatable delivery model."
            ),
            "sub_phase": "Modernization Execution",
            "sub_phase_description": (
                "Implement cloud foundations, modernize application components, "
                "migrate workloads, and configure deployment automation."
            ),
            "stepNumber": "Step: 5",
            "step_name": "Modernization Build Migration",
            "step_description": (
                "Modernize application components and migrate workloads using "
                "approved cloud patterns and automation pipelines. Deliver migrated "
                "application waves ready for validation and controlled release."
            ),
            "skills": [
                "code-implementation",
                "advanced-debugging",
                "refactoring-optimization",
                "design-patterns",
                "code-review-leadership",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "engineer-004"},
            "primaryScore": 0.93,
            "secondaryAgents": [
                {"agentId": "architect-002", "score": 0.84},
                {"agentId": "master-005", "score": 0.58},
                {"agentId": "analyst-003", "score": 0.51},
            ],
        },
        {
            "phase": "Phase 4: Testing & Validation",
            "phase_description": (
                "Validate migrated applications against functional, performance, "
                "security, integration, and operational acceptance criteria."
            ),
            "sub_phase": "Migration Quality Assurance",
            "sub_phase_description": (
                "Execute regression, integration, performance, security, and "
                "operational readiness testing across migrated application waves."
            ),
            "stepNumber": "Step: 6",
            "step_name": "Cloud Validation Testing",
            "step_description": (
                "Validate migrated applications against functional, performance, "
                "security, and integration acceptance criteria. Produce test "
                "evidence, defect reports, and release readiness recommendations."
            ),
            "skills": [
                "test-strategy-planning",
                "advanced-test-design",
                "quality-assurance",
                "defect-management",
                "automation-strategy",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "engineer-006"},
            "primaryScore": 0.96,
            "secondaryAgents": [
                {"agentId": "engineer-004", "score": 0.67},
                {"agentId": "architect-002", "score": 0.59},
                {"agentId": "master-005", "score": 0.54},
            ],
        },
        {
            "phase": "Phase 5: Delivery & Review",
            "phase_description": (
                "Complete production transition, stabilize migrated applications, "
                "transfer knowledge, and optimize cloud operations."
            ),
            "sub_phase": "Go-Live Stabilization",
            "sub_phase_description": (
                "Manage production cutover, hypercare, monitoring, operational "
                "handover, and post-migration optimization activities."
            ),
            "stepNumber": "Step: 7",
            "step_name": "Cutover Optimization Review",
            "step_description": (
                "Execute production cutover, monitor stability, and complete "
                "operational handover for migrated applications. Deliver a "
                "post-migration optimization report with cost, performance, and "
                "resilience recommendations."
            ),
            "skills": [
                "strategic-analysis",
                "market-intelligence",
                "requirements-analysis",
                "value-assessment",
                "stakeholder-management",
            ],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "analyst-003"},
            "primaryScore": 0.88,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.85},
                {"agentId": "architect-002", "score": 0.76},
                {"agentId": "engineer-006", "score": 0.63},
            ],
        },
    ],
}

# 7 matches × (phase title/description + sub-phase title/description
# + step title/description)
EXPECTED_VISIBLE_FIELD_COUNT = 42


def test_resolve_language_falls_back_to_en() -> None:
    assert resolve_language(None) == "en"
    assert resolve_language("") == "en"
    assert resolve_language("  ") == "en"
    assert resolve_language(TARGET_LANGUAGE) == TARGET_LANGUAGE.strip()


def test_collect_description_fields_from_ih_payload() -> None:
    found = collect_description_fields(SAMPLE_PAYLOAD)

    assert len(found) == EXPECTED_VISIBLE_FIELD_COUNT
    assert found["matches[0].phase"] == "Discovery & Assessment"
    assert found["matches[0].sub_phase"] == "Portfolio Baseline"
    assert found["matches[0].step_name"] == "Legacy Portfolio Assessment"
    assert (
        found["matches[0].phase_description"]
        == SAMPLE_PAYLOAD["matches"][0]["phase_description"]
    )
    assert (
        found["matches[0].sub_phase_description"]
        == SAMPLE_PAYLOAD["matches"][0]["sub_phase_description"]
    )
    assert (
        found["matches[0].step_description"]
        == SAMPLE_PAYLOAD["matches"][0]["step_description"]
    )
    assert (
        found["matches[6].step_description"]
        == SAMPLE_PAYLOAD["matches"][6]["step_description"]
    )
    # Technical / structural fields must not be collected.
    assert "strategy" not in found
    assert "model" not in found
    assert "matches[0].justification" not in found
    assert "matches[0].skills" not in found


def test_collects_all_visible_flow_text_but_not_order_or_color() -> None:
    flow = {
        "journey_title": "Migration Journey",
        "journey_description": "Modernize the application",
        "phases": [
            {
                "title": "Discovery",
                "description": "Assess the estate",
                "order": 1,
                "color": "#123456",
                "subPhases": [
                    {
                        "title": "Assessment",
                        "description": "Review dependencies",
                        "order": 1,
                        "steps": [
                            {
                                "title": "Review source",
                                "description": "Inspect the repository",
                                "order": 1,
                            }
                        ],
                    }
                ],
            }
        ],
    }

    found = collect_description_fields(flow)

    assert found == {
        "journey_title": "Migration Journey",
        "journey_description": "Modernize the application",
        "phases[0].title": "Discovery",
        "phases[0].description": "Assess the estate",
        "phases[0].subPhases[0].title": "Assessment",
        "phases[0].subPhases[0].description": "Review dependencies",
        "phases[0].subPhases[0].steps[0].title": "Review source",
        "phases[0].subPhases[0].steps[0].description": "Inspect the repository",
    }
    assert all("order" not in path and "color" not in path for path in found)


def test_apply_description_translations_updates_paths() -> None:
    translations = {
        "matches[0].phase": f"[{TARGET_LANGUAGE}] Discovery",
        "matches[0].sub_phase": f"[{TARGET_LANGUAGE}] Baseline",
        "matches[0].step_name": f"[{TARGET_LANGUAGE}] Review",
        "matches[0].step_description": f"[{TARGET_LANGUAGE}] step 1",
        "matches[2].phase_description": f"[{TARGET_LANGUAGE}] phase 2",
    }
    result = apply_description_translations(SAMPLE_PAYLOAD, translations)

    assert result["matches"][0]["phase"] == (
        f"Phase 1: [{TARGET_LANGUAGE}] Discovery"
    )
    assert result["matches"][0]["sub_phase"] == f"[{TARGET_LANGUAGE}] Baseline"
    assert result["matches"][0]["step_name"] == f"[{TARGET_LANGUAGE}] Review"
    assert result["matches"][0]["step_description"] == f"[{TARGET_LANGUAGE}] step 1"
    assert result["matches"][2]["phase_description"] == f"[{TARGET_LANGUAGE}] phase 2"
    # Untouched technical fields / original payload are preserved.
    assert result["strategy"] == "single-shot-llm-matching"
    assert (
        SAMPLE_PAYLOAD["matches"][0]["step_description"]
        == "Assess the 20-plus legacy application portfolio, dependencies, "
        "data flows, and operational risks. Produce a prioritized "
        "modernization inventory for cloud migration planning."
    )


def test_payload_key_order_preserved_after_apply() -> None:
    """Flow JSON depends on EXECUTION_PAYLOAD key order — must not reshuffle."""
    original_top = list(SAMPLE_PAYLOAD.keys())
    original_match0 = list(SAMPLE_PAYLOAD["matches"][0].keys())
    translations = {
        path: f"[{TARGET_LANGUAGE}] {text}"
        for path, text in collect_description_fields(SAMPLE_PAYLOAD).items()
    }
    result = apply_description_translations(SAMPLE_PAYLOAD, translations)

    assert list(result.keys()) == original_top
    assert list(result["matches"][0].keys()) == original_match0
    assert [m["stepNumber"] for m in result["matches"]] == [
        m["stepNumber"] for m in SAMPLE_PAYLOAD["matches"]
    ]


def test_parse_translation_response_restores_input_key_order() -> None:
    descriptions = collect_description_fields(SAMPLE_PAYLOAD)
    # Deliberately reverse path order in the model response
    reversed_payload = {
        path: f"[{TARGET_LANGUAGE}] {text}"
        for path, text in reversed(list(descriptions.items()))
    }
    parsed = _parse_translation_response(
        json.dumps(reversed_payload, ensure_ascii=False),
        descriptions,
    )
    assert parsed is not None
    assert list(parsed.keys()) == list(descriptions.keys())


@pytest.mark.asyncio
async def test_translate_for_target_language() -> None:
    """Drive translation with ``TARGET_LANGUAGE`` (change that constant to re-test)."""
    lang = TARGET_LANGUAGE

    if is_english_language(lang):
        with patch("app.helpers.translation_helpers._get_llm_client") as mock_factory:
            result = await translate_execution_payload_descriptions(SAMPLE_PAYLOAD, lang)
            mock_factory.assert_not_called()
        assert result == SAMPLE_PAYLOAD
        assert result is not SAMPLE_PAYLOAD
        return

    collected = collect_description_fields(SAMPLE_PAYLOAD)
    prefix = f"[{resolve_language(lang)}] "
    llm_response = {path: f"{prefix}{text}" for path, text in collected.items()}

    mock_client = MagicMock()
    mock_client.model = "test-model"
    mock_client.complete = AsyncMock(
        return_value=json.dumps(llm_response, ensure_ascii=False)
    )

    with patch(
        "app.helpers.translation_helpers._get_llm_client",
        return_value=mock_client,
    ):
        result = await translate_execution_payload_descriptions(SAMPLE_PAYLOAD, lang)

    mock_client.complete.assert_awaited_once()
    # Titles/names and descriptions are translated.
    assert result["matches"][0]["phase"] == (
        f"Phase 1: {prefix}Discovery & Assessment"
    )
    assert result["matches"][0]["sub_phase"].startswith(prefix)
    assert result["matches"][0]["step_name"].startswith(prefix)
    assert result["matches"][0]["phase_description"].startswith(prefix)
    assert result["matches"][0]["sub_phase_description"].startswith(prefix)
    assert result["matches"][0]["step_description"].startswith(prefix)
    assert result["matches"][6]["step_description"].startswith(prefix)
    # technical / structural fields unchanged (English originals)
    assert result["strategy"] == "single-shot-llm-matching"
    assert result["model"] == "bedrock-claude-sonnet-4-5"
    assert result["matches"][0]["primaryAgent"] == {"agentId": "analyst-003"}
    assert result["matches"][0]["skills"][0] == "strategic-analysis"


@pytest.mark.asyncio
async def test_translates_journey_title_and_description() -> None:
    payload = {
        "journey_title": "Application Modernization",
        "journey_description": "Modernize the legacy application estate.",
    }
    response = {
        "journey_title": "Modernisation des applications",
        "journey_description": "Moderniser le parc d’applications existantes.",
    }
    mock_client = MagicMock()
    mock_client.model = "test-model"
    mock_client.complete = AsyncMock(
        return_value=json.dumps(response, ensure_ascii=False)
    )

    with patch(
        "app.helpers.translation_helpers._get_llm_client",
        return_value=mock_client,
    ):
        result = await translate_execution_payload_descriptions(payload, "fr")

    assert result == response
    mock_client.complete.assert_awaited_once()


@pytest.mark.asyncio
async def test_translate_empty_language_falls_back_to_en() -> None:
    with patch("app.helpers.translation_helpers._get_llm_client") as mock_factory:
        result = await translate_execution_payload_descriptions(SAMPLE_PAYLOAD, None)
        mock_factory.assert_not_called()

    assert result == SAMPLE_PAYLOAD
    assert result is not SAMPLE_PAYLOAD


@pytest.mark.asyncio
async def test_translate_llm_failure_falls_back_to_en() -> None:
    """On LLM failure, keep English originals regardless of TARGET_LANGUAGE."""
    if is_english_language(TARGET_LANGUAGE):
        pytest.skip("TARGET_LANGUAGE is English — LLM path not exercised")

    mock_client = MagicMock()
    mock_client.model = "test-model"
    mock_client.complete = AsyncMock(return_value=None)

    with patch(
        "app.helpers.translation_helpers._get_llm_client",
        return_value=mock_client,
    ):
        result = await translate_execution_payload_descriptions(
            SAMPLE_PAYLOAD, TARGET_LANGUAGE
        )

    assert result == SAMPLE_PAYLOAD
    assert result is not SAMPLE_PAYLOAD
