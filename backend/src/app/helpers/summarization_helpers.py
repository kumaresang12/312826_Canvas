"""
Conversation summarization helpers.

Uses LLMClient to produce a rolling summary of user↔assistant exchanges.
Called every 5 completed exchanges so that the IH payload stays compact
without losing conversational context.
"""

import logging

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)

SUMMARIZATION_SYSTEM_PROMPT = """You are a conversation summarizer for an AI workflow assistant called Canvas.

Your task is to produce a detailed, structured summary of the conversation exchanges provided below.

The summary MUST preserve and clearly capture:

1. **User intent and goals** — what the user is trying to accomplish overall and in each specific request
2. **Workflow and journey details** — any journey names, phase names, step numbers, agent names, sub-phases, or workflow identifiers mentioned
3. **Decisions made** — choices the user confirmed, options they selected, or directions they approved
4. **Key entities** — project names, document names, tool names, integration names, or any named resources referenced
5. **Assistant actions and outputs** — what the assistant produced, proposed, or executed in response
6. **Pending or open items** — anything the user asked about that has not yet been resolved
7. **Conversation progression** — the logical flow so that a reader can understand the current state without reading the full history
8. **Technical artifacts and verbatim values** — every URL (Figma, GitHub, or other), repository name, branch name, token or secret, cloud provider, tech stack component, file path, or environment identifier mentioned anywhere in the conversation. These values are later used to build tool/agent payloads and MUST be captured exactly as stated, even if they seem minor.

CRITICAL — value fidelity:
- NEVER invent, guess, or hallucinate values. Only include what is literally present in the conversation.
- Preserve exact values verbatim — do NOT paraphrase, shorten, or reformat URLs, IDs, tokens, paths, branch names, or region names.

CRITICAL — intent state handling:
- If a user expressed an early intent (e.g. "execute", "run", "start", "let's go") but the assistant subsequently redirected to gather context or ask clarifying questions, do NOT carry that original intent forward as still active. Only summarize the CURRENT state of the conversation.
- If the conversation has transitioned into a structured questionnaire or context-gathering phase, describe the current phase clearly (e.g. "The assistant is gathering context via a structured questionnaire — the user is answering questions about X") rather than referencing the original trigger phrase.
- Do not include assistant question-form JSON blocks (e.g. {"question": ..., "options": [...]}) verbatim in the summary — describe what is being asked in plain prose instead.

If a prior summary is provided, merge it seamlessly with the new exchanges — do not repeat information that is already covered unless it is updated or contradicted by the new exchanges.

Output: Respond with a single raw JSON object — no markdown fences, no commentary. Every array may be empty if nothing applies. Do not omit any key.

{
  "summary": "<thorough prose summary covering all points above>",
  "key_facts": ["<important detail>"],
  "extracted": {
    "figma_urls": [],
    "github_urls": [],
    "other_urls": [],
    "cloud_providers": [],
    "tech_stack": [],
    "repositories": [],
    "branches": [],
    "tokens_secrets": [],
    "other_critical_values": []
  }
}"""


async def summarize_conversation_exchanges(
    exchanges: list[dict],
    existing_summary: str | None = None,
) -> str | None:
    """Summarize a batch of conversation exchanges using the LLM.

    Args:
        exchanges: List of ``{"role": ..., "content": ...}`` dicts representing
            the exchanges to summarize.  workflow_id / EXECUTION_PAYLOAD comments
            must already be stripped from the content before calling this function.
        existing_summary: Optional prior summary text to incorporate.

    Returns:
        The summary string, or ``None`` if the LLM call fails (caller should
        degrade gracefully and skip summarization for this turn).
    """
    if not exchanges:
        logger.info(
            "summarize_conversation_exchanges: no exchanges provided, returning existing summary"
        )
        return existing_summary

    exchange_count = len(exchanges)
    user_turns = sum(1 for m in exchanges if (m.get("role") or "").lower() == "user")
    assistant_turns = exchange_count - user_turns

    logger.info(
        "summarize_conversation_exchanges: summarizing %d messages (%d user, %d assistant), "
        "existing_summary=%s",
        exchange_count,
        user_turns,
        assistant_turns,
        "yes" if existing_summary else "no",
    )

    formatted_exchanges = "\n\n".join(
        f"[{msg['role'].upper()}]\n{msg['content']}"
        for msg in exchanges
    )

    json_shape = (
        "Respond with a JSON object EXACTLY in this shape:\n"
        "{\n"
        '  "summary": "<thorough prose summary covering all required points>",\n'
        '  "key_facts": ["<important detail>", "..."],\n'
        '  "extracted": {\n'
        '    "figma_urls": [],\n'
        '    "github_urls": [],\n'
        '    "other_urls": [],\n'
        '    "cloud_providers": [],\n'
        '    "tech_stack": [],\n'
        '    "repositories": [],\n'
        '    "branches": [],\n'
        '    "tokens_secrets": [],\n'
        '    "other_critical_values": []\n'
        "  }\n"
        "}\n\n"
        "Every array may be empty if nothing applies. Do not omit any key."
    )

    if existing_summary:
        user_content = (
            "Prior summary:\n"
            "===================================================\n"
            f"{existing_summary}\n"
            "===================================================\n\n"
            "New conversation exchanges to incorporate:\n"
            "===================================================\n"
            f"{formatted_exchanges}\n"
            "===================================================\n\n"
            + json_shape
        )
    else:
        user_content = (
            "Conversation exchanges to summarize:\n"
            "===================================================\n"
            f"{formatted_exchanges}\n"
            "===================================================\n\n"
            + json_shape
        )

    try:
        client = LLMClient()
        logger.debug(
            "summarize_conversation_exchanges: calling LLM (model=%s, input_chars=%d)",
            client.model,
            len(user_content),
        )
        result = await client.complete(
            messages=[
                {"role": "system", "content": SUMMARIZATION_SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ]
        )
        if result:
            # Strip markdown code fences that some models add despite instructions
            stripped = result.strip()
            if stripped.startswith("```"):
                stripped = stripped.split("\n", 1)[-1]
            if stripped.endswith("```"):
                stripped = stripped.rsplit("\n", 1)[0]
            result = stripped.strip()
        if result:
            logger.info(
                "summarize_conversation_exchanges: success — summary produced (%d chars, "
                "compression ratio=%.1fx)",
                len(result),
                len(formatted_exchanges) / max(len(result), 1),
            )
        else:
            logger.warning(
                "summarize_conversation_exchanges: LLM returned empty response"
            )
        return result
    except Exception as exc:
        logger.error(
            "summarize_conversation_exchanges: LLM call failed — %s",
            exc,
            exc_info=True,
        )
        return None
