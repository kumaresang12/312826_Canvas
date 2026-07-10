"""
Conversation summarization helpers.

Uses LLMClient to produce a rolling summary of user↔assistant exchanges.
Called every 5 completed exchanges so that the IH payload stays compact
without losing conversational context.
"""

import logging

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)

SUMMARIZATION_SYSTEM_PROMPT = (
    "You are a conversation analyzer for an enterprise automation "
    "platform. You are given the full conversation between a user and "
    "the assistant. Your job is to produce (1) a brief, faithful "
    "summary of what the user wants and the key context provided, and "
    "(2) a structured extraction of every CRITICAL value mentioned "
    "anywhere in the conversation, because these values are later used "
    "to build tool/agent payloads.\n\n"
    "CRITICAL RULES:\n"
    "- NEVER invent, guess, or hallucinate values. Only extract what is "
    "literally present in the conversation.\n"
    "- Preserve exact values verbatim (URLs, IDs, tokens, paths, branch "
    "names, region names, etc.) — do NOT paraphrase or reformat them.\n"
    "- Capture details the user provided as context even if they seem "
    "minor (e.g. specific stack, cloud provider, repository, branch, "
    "credentials, file names, environment).\n"
    "- Output ONLY a single raw JSON object — no markdown fences, no "
    "commentary."
)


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

    if existing_summary:
        transcript = (
            f"Prior summary:\n{existing_summary}\n\n"
            f"---\n\nNew conversation exchanges:\n\n{formatted_exchanges}"
        )
    else:
        transcript = formatted_exchanges

    user_content = (
        "Conversation transcript:\n"
        "===================================================\n"
        f"{transcript}\n"
        "===================================================\n\n"
        "Respond with a JSON object EXACTLY in this shape:\n"
        "{\n"
        '  "summary": "<concise 3-8 sentence summary of the conversation '
        'and what the user is trying to achieve>",\n'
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
