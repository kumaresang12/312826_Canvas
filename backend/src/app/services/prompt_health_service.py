"""Prompt health assessment service.

Responsibilities:
  1. apply_tone_style()   — inject tone/style into instructions, overriding any
                            existing tone/style directives already in the text.
  2. assess_prompt_health() — call the LLM to score the (modified) instructions
                              and return a structured PromptHealthResponse.
"""

import json
import logging
import re

from app.api.exceptions import ExternalServiceError, ValidationError
from app.core.llm_client import LLMClient
from app.models.agent import PromptHealthFlags, PromptHealthResponse

logger = logging.getLogger(__name__)

# Lines that start with these prefixes (case-insensitive) are treated as
# existing tone/style directives and stripped before re-injection.
_TONE_STYLE_PREFIXES = re.compile(
    r"^\s*(tone|style|communication style|tone and style)\s*:",
    re.IGNORECASE,
)

_META_PROMPT = """\
You are a prompt quality evaluator for AI agents.
Analyze the system prompt provided and respond with ONLY valid JSON — no explanation, no markdown fences.

Return exactly this structure:
{{
  "score": <integer 1 to 10>,
  "flags": {{
    "clarity":    <true if the agent's purpose is clearly and unambiguously defined>,
    "boundaries": <true if explicit scope or limits on what the agent should/should not do are defined>,
    "escalation": <true if edge cases, fallbacks, or handoff paths are addressed>,
    "tone":       <true if the communication tone is explicitly specified>,
    "audience":   <true if the intended target audience is addressed>
  }}
}}

Rating guidance (for your scoring — do NOT include in output):
  8–10 → Strong  |  5–7 → Moderate  |  1–4 → Weak

System prompt to evaluate:
---
{instructions}
---"""


def apply_tone_style(
    instructions: str,
    tone: str | None,
    style: str | None,
) -> str:
    """Return instructions with tone/style directives injected.

    Any existing lines that look like "Tone: ...", "Style: ...", or
    "Communication style: ..." are stripped first so values are not duplicated.
    If neither tone nor style is provided the original text is returned unchanged.
    """
    if not tone and not style:
        return instructions

    # Strip existing tone/style directive lines.
    cleaned_lines = [
        line for line in instructions.splitlines()
        if not _TONE_STYLE_PREFIXES.match(line)
    ]

    additions: list[str] = []
    if tone:
        additions.append(f"Tone: {tone}")
    if style:
        additions.append(f"Style: {style}")

    block = "\n\n## Communication Guidelines\n" + "\n".join(additions)
    return "\n".join(cleaned_lines).rstrip() + block


def _score_to_rating(score: float) -> str:
    if score >= 8:
        return "Strong"
    if score >= 5:
        return "Moderate"
    return "Weak"


def _parse_llm_json(raw: str) -> dict:
    """Extract and parse JSON from the LLM response.

    Handles responses that are plain JSON or wrapped in markdown code fences.
    Raises ValueError if no valid JSON object is found.
    """
    text = raw.strip()

    # Strip markdown code fences if present (```json ... ``` or ``` ... ```)
    fenced = re.search(r"```(?:json)?\s*([\s\S]+?)\s*```", text)
    if fenced:
        text = fenced.group(1).strip()

    # Find the first {...} block as a fallback for leading/trailing prose.
    brace = re.search(r"\{[\s\S]+\}", text)
    if brace:
        text = brace.group(0)

    return json.loads(text)


async def assess_prompt_health(
    instructions: str,
    tone: str | None = None,
    style: str | None = None,
) -> PromptHealthResponse:
    """Assess the health of a system prompt via the LLM.

    Steps:
      1. Apply tone/style to get effective_instructions.
      2. Send effective_instructions to the LLM with a structured meta-prompt.
      3. Parse the JSON response into a PromptHealthResponse.

    Raises:
      ValidationError   — if the LLM returns a response that cannot be parsed.
      ExternalServiceError — if the LLM is unavailable or returns no content.
    """
    effective_instructions = apply_tone_style(instructions, tone, style)

    prompt = _META_PROMPT.format(instructions=effective_instructions)
    messages = [{"role": "user", "content": prompt}]

    client = LLMClient()
    raw = await client.complete(messages=messages)

    if not raw:
        raise ExternalServiceError(
            service="LLM",
            message="Prompt health assessment failed — LLM returned no response. "
                    "Check LLM_PROXY_URL and LLM_MODEL_NAME configuration.",
        )

    try:
        data = _parse_llm_json(raw)
    except (json.JSONDecodeError, ValueError) as exc:
        logger.error("prompt_health: failed to parse LLM response: %s | raw=%r", exc, raw[:500])
        raise ValidationError(
            message="Prompt health assessment returned an unexpected format. Please retry.",
            details={"raw_preview": raw[:300]},
        ) from exc

    try:
        raw_score = data.get("score")
        score = float(raw_score)
        if not (1.0 <= score <= 10.0):
            raise ValueError(f"score out of range: {score}")

        raw_flags = data.get("flags", {})
        flags = PromptHealthFlags(
            clarity=bool(raw_flags.get("clarity", False)),
            boundaries=bool(raw_flags.get("boundaries", False)),
            escalation=bool(raw_flags.get("escalation", False)),
            tone=bool(raw_flags.get("tone", False)),
            audience=bool(raw_flags.get("audience", False)),
        )
    except (TypeError, ValueError, KeyError) as exc:
        logger.error("prompt_health: invalid structure in LLM response: %s | data=%r", exc, data)
        raise ValidationError(
            message="Prompt health assessment returned an invalid structure. Please retry.",
            details={"parsed": data},
        ) from exc

    return PromptHealthResponse(
        score=score,
        score_label=f"{int(round(score))}/10",
        rating=_score_to_rating(score),
        flags=flags,
        effective_instructions=effective_instructions,
    )