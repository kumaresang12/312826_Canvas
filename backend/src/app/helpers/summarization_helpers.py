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
    "You are a conversation summarizer for an AI workflow assistant called Canvas. "
    "Produce a concise, factual summary of the conversation exchanges provided below. "
    "Preserve:\n"
    "- The user's goals, decisions, and any workflow or journey intent\n"
    "- Key entities, agent names, phase/step details, and topics discussed\n"
    "- Any important outcomes, conclusions, or pending actions\n\n"
    "If a prior summary is provided, incorporate it naturally with the new exchanges "
    "into a single unified summary. "
    "Return only the summary paragraph(s) — no headings, no bullet points, no commentary."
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
        return existing_summary

    formatted_exchanges = "\n".join(
        f"{msg['role'].capitalize()}: {msg['content']}"
        for msg in exchanges
    )

    if existing_summary:
        user_content = (
            f"Prior summary:\n{existing_summary}\n\n"
            f"New exchanges to incorporate:\n{formatted_exchanges}"
        )
    else:
        user_content = formatted_exchanges

    try:
        client = LLMClient()
        result = await client.complete(
            messages=[
                {"role": "system", "content": SUMMARIZATION_SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ]
        )
        if result:
            logger.debug(
                "summarize_conversation_exchanges: produced summary of %d chars", len(result)
            )
        return result
    except Exception as exc:
        logger.error("summarize_conversation_exchanges failed: %s", exc)
        return None
