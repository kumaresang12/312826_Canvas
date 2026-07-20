"""Business logic for localized Prompt operations."""

import json
import logging
import math
from typing import Any

from sqlalchemy import and_, cast, desc, func, or_, select as sa_select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import aliased
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.engine import engine
from app.db.models import Prompt, PromptTranslation
from app.models.prompt import (
    SUPPORTED_LOCALES,
    VALID_MODES,
    PromptBuyerPersonaItem,
    PromptItem,
    PromptListResponse,
    PromptSeedRecord,
)

logger = logging.getLogger(__name__)


def seed_prompts_from_json_content(
    json_content: str,
    locale: str,
    source_name: str,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Seed prompts from uploaded JSON content.

    For locale='en': inserts canonical prompts rows + en translation rows.
    For other locales: looks up by prompt_key and upserts the translation row.
    """
    if locale not in SUPPORTED_LOCALES:
        raise DatabaseError(
            message=f"Unsupported locale '{locale}'. Supported: {sorted(SUPPORTED_LOCALES)}",
            details=f"source={source_name}",
        )

    try:
        payload = json.loads(json_content)
    except Exception as e:
        raise DatabaseError(
            message="Failed to parse prompt seed file",
            details=str(e),
        ) from e

    if not isinstance(payload, list):
        raise DatabaseError(
            message="Prompt seed data must be a JSON array",
            details=f"source={source_name}",
        )

    inserted = 0
    skipped = 0
    skipped_objects: list[dict[str, Any]] = []
    valid_records: list[tuple[int, dict[str, Any], PromptSeedRecord]] = []

    for index, item in enumerate(payload):
        if not isinstance(item, dict):
            skipped += 1
            skipped_objects.append({"index": index, "object": item, "reason": "Record is not a JSON object"})
            continue

        try:
            validated = PromptSeedRecord.model_validate(item)
        except Exception as e:
            skipped += 1
            skipped_objects.append({"index": index, "object": item, "reason": f"Schema validation failed: {e}"})
            continue

        if locale == "en" and validated.mode not in VALID_MODES:
            skipped += 1
            skipped_objects.append(
                {"index": index, "object": item, "reason": f"mode must be one of {sorted(VALID_MODES)}"}
            )
            continue

        valid_records.append((index, item, validated))

    try:
        with Session(engine) as session:
            if locale == "en":
                inserted, skipped, skipped_objects = _seed_english(
                    session, valid_records, inserted, skipped, skipped_objects
                )
            else:
                inserted, skipped, skipped_objects = _seed_translation(
                    session, valid_records, locale, inserted, skipped, skipped_objects
                )

            if dry_run:
                session.rollback()
            else:
                session.commit()

    except (DatabaseError, NotFoundError):
        raise
    except Exception as e:
        logger.error("Error seeding prompts from %s: %s", source_name, e, exc_info=True)
        raise DatabaseError(message="Failed to seed prompts", details=str(e)) from e

    if dry_run:
        message = "Dry run completed. No records were inserted."
    elif inserted == 0 and skipped == len(payload):
        message = "No valid prompts to insert."
    else:
        message = "Prompts seeded successfully."

    return {
        "source_path": source_name,
        "total": len(payload),
        "inserted": inserted,
        "skipped": skipped,
        "skipped_objects": skipped_objects,
        "dry_run": dry_run,
        "message": message,
    }


def _seed_english(
    session: Session,
    valid_records: list[tuple[int, dict, PromptSeedRecord]],
    inserted: int,
    skipped: int,
    skipped_objects: list[dict],
) -> tuple[int, int, list[dict]]:
    for index, item, validated in valid_records:
        try:
            existing = session.exec(
                select(Prompt).where(Prompt.prompt_key == validated.prompt_key)
            ).first()

            if existing:
                skipped += 1
                skipped_objects.append(
                    {
                        "index": index,
                        "object": item,
                        "reason": f"prompt_key '{validated.prompt_key}' already exists",
                    }
                )
                continue

            persona_dicts = [p.model_dump() for p in validated.buyer_persona]

            prompt = Prompt(
                prompt_key=validated.prompt_key,
                mode=validated.mode,
                role=validated.role,
                buyer_persona=persona_dicts,
                industry=validated.industry,
                tags=validated.tags,
            )
            session.add(prompt)
            session.flush()  # populate prompt.prompt_id

            translation = PromptTranslation(
                prompt_id=prompt.prompt_id,
                locale="en",
                title=validated.title,
                description=validated.description,
                role=validated.role,
                buyer_persona=persona_dicts,
                industry=validated.industry,
                tags=validated.tags,
            )
            session.add(translation)
            inserted += 1

        except Exception as e:
            skipped += 1
            skipped_objects.append({"index": index, "object": item, "reason": f"Insert failed: {e}"})

    return inserted, skipped, skipped_objects


def _seed_translation(
    session: Session,
    valid_records: list[tuple[int, dict, PromptSeedRecord]],
    locale: str,
    inserted: int,
    skipped: int,
    skipped_objects: list[dict],
) -> tuple[int, int, list[dict]]:
    for index, item, validated in valid_records:
        try:
            prompt = session.exec(
                select(Prompt).where(Prompt.prompt_key == validated.prompt_key)
            ).first()

            if not prompt:
                skipped += 1
                skipped_objects.append(
                    {
                        "index": index,
                        "object": item,
                        "reason": f"prompt_key '{validated.prompt_key}' not found — seed English first",
                    }
                )
                continue

            persona_dicts = [p.model_dump() for p in validated.buyer_persona] or None

            existing_translation = session.exec(
                select(PromptTranslation).where(
                    and_(
                        PromptTranslation.prompt_id == prompt.prompt_id,
                        PromptTranslation.locale == locale,
                    )
                )
            ).first()

            if existing_translation:
                existing_translation.title = validated.title
                existing_translation.description = validated.description
                existing_translation.role = validated.role or None
                existing_translation.buyer_persona = persona_dicts
                existing_translation.industry = validated.industry or None
                existing_translation.tags = validated.tags or None
                session.add(existing_translation)
            else:
                translation = PromptTranslation(
                    prompt_id=prompt.prompt_id,
                    locale=locale,
                    title=validated.title,
                    description=validated.description,
                    role=validated.role or None,
                    buyer_persona=persona_dicts,
                    industry=validated.industry or None,
                    tags=validated.tags or None,
                )
                session.add(translation)

            inserted += 1

        except Exception as e:
            skipped += 1
            skipped_objects.append({"index": index, "object": item, "reason": f"Upsert failed: {e}"})

    return inserted, skipped, skipped_objects


def get_prompts(
    locale: str,
    page: int = 1,
    page_size: int = 20,
    role: list[str] | None = None,
    industry: list[str] | None = None,
    tag: list[str] | None = None,
    buyer_persona_group: list[str] | None = None,
    cxo_level: list[str] | None = None,
    vp_level: list[str] | None = None,
    search: str | None = None,
) -> PromptListResponse:
    """Retrieve paginated, locale-aware prompts with COALESCE-based filtering."""
    if locale not in SUPPORTED_LOCALES:
        raise DatabaseError(
            message=f"Unsupported locale '{locale}'. Supported: {sorted(SUPPORTED_LOCALES)}",
            details=f"locale={locale}",
        )

    try:
        with Session(engine) as session:
            PTReq = aliased(PromptTranslation, name="pt")
            PTEn = aliased(PromptTranslation, name="pt_en")

            def _base_joins(stmt):
                return (
                    stmt
                    .join(PTEn, and_(PTEn.prompt_id == Prompt.prompt_id, PTEn.locale == "en"), isouter=True)
                    .join(PTReq, and_(PTReq.prompt_id == Prompt.prompt_id, PTReq.locale == locale), isouter=True)
                    .where(PTEn.prompt_translation_id.is_not(None))
                )

            def _base_count_query():
                return _base_joins(sa_select(func.count(Prompt.prompt_id)))

            def _base_data_query():
                return _base_joins(sa_select(Prompt, PTReq, PTEn))

            def _apply_filters(stmt):
                normalized_groups = _normalize(buyer_persona_group)
                normalized_cxo = _normalize(cxo_level)
                normalized_vp = _normalize(vp_level)

                effective_role = func.coalesce(PTReq.role, Prompt.role)
                effective_industry = func.coalesce(PTReq.industry, Prompt.industry)
                effective_tags = func.coalesce(PTReq.tags, Prompt.tags)
                effective_persona = func.coalesce(PTReq.buyer_persona, Prompt.buyer_persona)

                if role:
                    stmt = stmt.where(
                        effective_role.op("@>")(cast(json.dumps(role), JSONB))
                    )
                if industry:
                    stmt = stmt.where(
                        effective_industry.op("@>")(cast(json.dumps(industry), JSONB))
                    )
                if tag:
                    stmt = stmt.where(
                        effective_tags.op("@>")(cast(json.dumps(tag), JSONB))
                    )

                if normalized_groups or normalized_cxo or normalized_vp:
                    persona_conditions = []

                    if normalized_groups and not normalized_cxo and not normalized_vp:
                        for g in normalized_groups:
                            persona_conditions.append(
                                effective_persona.op("@>")(cast(json.dumps([{"group": g}]), JSONB))
                            )

                    if normalized_groups and normalized_cxo:
                        for g in normalized_groups:
                            for c in normalized_cxo:
                                persona_conditions.append(
                                    effective_persona.op("@>")(
                                        cast(json.dumps([{"group": g, "cxo_level": [c]}]), JSONB)
                                    )
                                )
                    elif normalized_cxo:
                        for c in normalized_cxo:
                            persona_conditions.append(
                                effective_persona.op("@>")(cast(json.dumps([{"cxo_level": [c]}]), JSONB))
                            )

                    if normalized_groups and normalized_vp:
                        for g in normalized_groups:
                            for v in normalized_vp:
                                persona_conditions.append(
                                    effective_persona.op("@>")(
                                        cast(json.dumps([{"group": g, "vp_level": [v]}]), JSONB)
                                    )
                                )
                    elif normalized_vp:
                        for v in normalized_vp:
                            persona_conditions.append(
                                effective_persona.op("@>")(cast(json.dumps([{"vp_level": [v]}]), JSONB))
                            )

                    if persona_conditions:
                        stmt = stmt.where(or_(*persona_conditions))

                if search and search.strip():
                    pattern = f"%{search.strip()}%"
                    requested_title = func.coalesce(PTReq.title, PTEn.title)
                    requested_desc = func.coalesce(PTReq.description, PTEn.description)
                    stmt = stmt.where(
                        or_(
                            requested_title.ilike(pattern),
                            requested_desc.ilike(pattern),
                        )
                    )

                return stmt

            # Count
            count_stmt = _apply_filters(_base_count_query())
            total = session.execute(count_stmt).scalar_one()

            # Fetch paginated data
            offset = (page - 1) * page_size
            data_stmt = (
                _apply_filters(_base_data_query())
                .order_by(desc(Prompt.created_at), desc(Prompt.prompt_id))
                .offset(offset)
                .limit(page_size)
            )
            rows = session.execute(data_stmt).all()

            items = []
            for row in rows:
                prompt, pt_req, pt_en = row.tuple()
                pt_display = pt_req if pt_req else pt_en
                if not pt_display:
                    continue

                effective_role = pt_req.role if (pt_req and pt_req.role is not None) else prompt.role
                effective_bp = pt_req.buyer_persona if (pt_req and pt_req.buyer_persona is not None) else prompt.buyer_persona
                effective_industry = pt_req.industry if (pt_req and pt_req.industry is not None) else prompt.industry
                effective_tags = pt_req.tags if (pt_req and pt_req.tags is not None) else prompt.tags
                effective_locale = pt_req.locale if pt_req else (pt_en.locale if pt_en else locale)

                items.append(
                    PromptItem(
                        prompt_id=prompt.prompt_id,
                        prompt_key=prompt.prompt_key,
                        title=pt_req.title if pt_req else pt_en.title,
                        description=pt_req.description if pt_req else pt_en.description,
                        locale=effective_locale,
                        mode=prompt.mode,
                        role=effective_role or [],
                        buyer_persona=effective_bp or [],
                        industry=effective_industry or [],
                        tags=effective_tags or [],
                    )
                )

            total_pages = math.ceil(total / page_size) if page_size > 0 else 0

            return PromptListResponse(
                items=items,
                page=page,
                page_size=page_size,
                total=total,
                total_pages=total_pages,
            )

    except (DatabaseError, NotFoundError):
        raise
    except Exception as e:
        logger.error("Error fetching prompts: %s", e, exc_info=True)
        raise DatabaseError(message="Failed to fetch prompts", details=str(e)) from e


def _normalize(values: list[str] | None) -> list[str]:
    if not values:
        return []
    seen: list[str] = []
    for v in values:
        trimmed = v.strip()
        if trimmed and trimmed not in seen:
            seen.append(trimmed)
    return seen
