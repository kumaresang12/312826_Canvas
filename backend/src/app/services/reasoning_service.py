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
        "Please provide a concise (2-3 words) human-friendly title summarizing the following reasoning"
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
            # fallback: extract first meaningful phrase (2-3 words) from the content
            try:
                # remove excess whitespace and simple punctuation for selection
                cleaned = re.sub(r"\s+", " ", re.sub(r"[\n\r]", " ", content)).strip()
                # grab first sentence-like segment
                first_seg = cleaned.split(".")[0]
                words = re.findall(r"\w+", first_seg)
                take = words[:3] if len(words) >= 3 else words
                if not take:
                    # as an absolute fallback, use the first up-to-3 word tokens from the whole content
                    all_words = re.findall(r"\w+", content)
                    take = all_words[:3]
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
            fallback = words[:3]
            return " ".join(fallback).strip().title() if fallback else "Reasoning"
        except Exception:
            return "Reasoning"


def append_chain_of_thought(
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    subject: Optional[str],
    content: str,
    events: Optional[list] = None,
) -> None:
    """Append a reasoning entry to the latest assistant conversation_history row for the chat.

    If no assistant row exists, create a system row to hold the chain_of_thought.
    """
    try:
        entry = {"subject": subject or "", "content": content}
        # Normalize incoming events list
        events = events or []

        with Session(engine) as session:
            # Try to find the latest assistant message for this chat to attach the chain_of_thought
            stmt = select(ConversationHistory).where(
                ConversationHistory.chat_id == chat_id,
                ConversationHistory.tenant_id == tenant_id,
                ConversationHistory.is_deleted == False,  # noqa: E712
            ).order_by(ConversationHistory.created_at.desc())
            result = session.exec(stmt).all()

            target = None
            for r in result:
                if getattr(r, "role", None) == "assistant":
                    target = r
                    break

            # Build list of entries to append, keeping order: original content first, then any events
            to_add = [entry]
            for ev in events:
                try:
                    # If this is a journey_source event, create a normalized entry
                    ev_type = ev.get("type") if isinstance(ev, dict) else None
                    ev_name = ev.get("eventName") if isinstance(ev, dict) else None
                    if ev_type == "event" and ev_name and ev_name.lower() == "journey_source":
                        # prefer explicit eventSource field, fallback to data.eventSource
                        ev_content = ev.get("eventSource") or (ev.get("data") or {}).get("eventSource") or (ev.get("data") or {}).get("source")
                        if not ev_content:
                            # if there's no explicit field, try some sensible defaults
                            ev_content = json.dumps(ev.get("data")) if ev.get("data") else ev.get("eventSource") or ""
                        to_add.append({"subject": "journey source", "content": ev_content})
                    else:
                        # Generic event representation
                        to_add.append({"subject": ev_name or "event", "content": json.dumps(ev) if isinstance(ev, dict) else str(ev)})
                except Exception:
                    logger.exception("Failed to normalize event for chain_of_thought: %s", ev)

            if target:
                # Append to existing chain_of_thought
                cot = target.chain_of_thought or []
                cot.extend(to_add)
                target.chain_of_thought = cot
                # If any journey_source events exist, also set system_event metadata on the message
                for ev in events:
                    if isinstance(ev, dict) and ev.get("type") == "event" and ev.get("eventName") and ev.get("eventName").lower() == "journey_source":
                        target.system_event = ev
                        break
                session.add(target)
                session.commit()
                logger.debug(
                    "Appended chain_of_thought to existing assistant message for chat %s tenant %s user %s: %s",
                    chat_id,
                    tenant_id,
                    user_id,
                    subject,
                )
            else:
                # No assistant message found: create a new system_generated row with the chain entries
                ch = ConversationHistory(
                    chat_id=chat_id,
                    project_id=None,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    role="system",
                    content="",
                    raw_content="",
                    type="system_generated",
                    chain_of_thought=to_add,
                )
                # If a journey_source event was provided, attach it to system_event
                for ev in events:
                    if isinstance(ev, dict) and ev.get("type") == "event" and ev.get("eventName") and ev.get("eventName").lower() == "journey_source":
                        ch.system_event = ev
                        break
                session.add(ch)
                session.commit()
                logger.debug(
                    "Created system_generated chain_of_thought for chat %s tenant %s user %s: %s",
                    chat_id,
                    tenant_id,
                    user_id,
                    subject,
                )
    except Exception:
        logger.exception("Failed to append chain_of_thought for chat %s", chat_id)