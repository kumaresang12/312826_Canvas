import json
import logging
import re
from typing import Optional
from uuid import UUID

from sqlmodel import Session, select

from app.core.llm_client import LLMClient
from app.db.engine import engine
from app.db.models import ConversationHistory

logger = logging.getLogger(__name__)


async def generate_reasoning_subject(content: str, model: Optional[str] = None) -> Optional[str]:
    """Call LiteLLM via LLMClient to generate a short subject/title for reasoning content.

    Returns a short single-line title (or None on failure).
    """
    if not content:
        return None

    prompt = (
        "Please provide a concise (2-8 words) human-friendly title summarizing the following reasoning"
        " content. Return only the title, no punctuation around it:\n\n" + content
    )

    client = LLMClient(model=model)
    try:
        res = await client.complete(
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a concise, action-oriented title generator for chain-of-thought entries.\n"
                        "Given a block of reasoning or chain-of-thought text, produce a very short (2-3 words only) action-style subject that describes what the agent is doing or thinking (examples: 'Searched for', 'Looking for', 'Edit', 'Compare methods', 'Verified source').\n"
                        "Prefer concise action verbs or verb phrases that accurately describe what the agent is doing or thinking (choose the most appropriate phrasing for the content; do not be limited to the examples).\n"
                        "Return only the title on a single line, in title case, with no extra punctuation or explanation.\n"
                        "Always return a short action-like title; if needed, synthesize a concise verb phrase from the content."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            model=model,
        )
        # Prefer the model output but fall back to a deterministic extraction
        subj = None
        if res:
            subj = str(res).strip().splitlines()[0].strip()

        if not subj:
            # fallback: extract first meaningful phrase (2-6 words) from the content
            try:
                # remove excess whitespace and simple punctuation for selection
                cleaned = re.sub(r"\s+", " ", re.sub(r"[\n\r]", " ", content)).strip()
                # grab first sentence-like segment
                first_seg = cleaned.split(".")[0]
                words = re.findall(r"\w+", first_seg)
                take = words[:6] if len(words) >= 6 else words
                if not take:
                    # as an absolute fallback, use the first up-to-6 word tokens from the whole content
                    all_words = re.findall(r"\w+", content)
                    take = all_words[:6]
                subj = " ".join(take).strip().title()
            except Exception:
                subj = "Reasoning"
        # Truncate to safe length
        if len(subj) > 200:
            subj = subj[:200]
        return subj
    except Exception:
        logger.exception("Failed to generate reasoning subject")
        # On exception, fall back to a short deterministic title
        try:
            words = re.findall(r"\w+", content)
            fallback = words[:6]
            return " ".join(fallback).strip().title() if fallback else "Reasoning"
        except Exception:
            return "Reasoning"


def append_chain_of_thought(
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    subject: Optional[str],
    content: str,
) -> None:
    """Append a reasoning entry to the latest assistant conversation_history row for the chat.

    If no assistant row exists, create a system row to hold the chain_of_thought.
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == chat_id)
                .where(ConversationHistory.tenant_id == tenant_id)
                .order_by(ConversationHistory.created_at.desc())
            )
            rows = session.exec(stmt).all()

            target = None
            for r in rows:
                if (getattr(r, "role", "") or "").lower() == "assistant":
                    target = r
                    break

            entry = {"subject": subject or "", "content": content}

            if target:
                existing = getattr(target, "chain_of_thought", None)
                if not isinstance(existing, list):
                    existing = []
                existing.append(entry)
                target.chain_of_thought = existing
                session.add(target)
                session.commit()
            else:
                # create a lightweight system row to store chain_of_thought
                ch = ConversationHistory(
                    chat_id=chat_id,
                    project_id=None,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    role="system",
                    content="",
                    raw_content="",
                    type="system_generated",
                    chain_of_thought=[entry],
                )
                session.add(ch)
                session.commit()
    except Exception:
        logger.exception("Failed to append chain_of_thought for chat %s", chat_id)