"""Localized prompt library endpoints."""

import logging

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError, NotFoundError
from app.core.security import extract_tenant_user_and_info
from app.models.prompt import SUPPORTED_LOCALES, PromptListResponse, PromptSeedResponse
from app.services.audit_service import emit_audit_event
from app.services.prompt_service import get_prompts, seed_prompts_from_json_content

logger = logging.getLogger(__name__)
security = HTTPBearer()

router = APIRouter()


@router.post("/seed", response_model=PromptSeedResponse)
async def api_seed_prompts(
    file: UploadFile = File(...),
    dry_run: bool | None = Form(default=False),
    accept_language: str = Header(default="en", alias="Accept-Language"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Seed prompts from an uploaded JSON file.

    - For locale='en': inserts canonical prompt rows and English translations.
    - For other locales: upserts translation rows matched via prompt_key.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        if accept_language not in SUPPORTED_LOCALES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported locale '{accept_language}'. Supported: {sorted(SUPPORTED_LOCALES)}",
            )

        filename = (file.filename or "").strip()
        if not filename.lower().endswith(".json"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file must be a .json file",
            )

        raw_content = await file.read()
        if not raw_content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty",
            )

        try:
            json_content = raw_content.decode("utf-8")
        except UnicodeDecodeError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded JSON file must be UTF-8 encoded",
            ) from e

        resolved_dry_run = bool(dry_run) if dry_run is not None else False
        result = seed_prompts_from_json_content(
            json_content=json_content,
            locale=accept_language,
            source_name=filename or "uploaded_prompts.json",
            dry_run=resolved_dry_run,
        )

        emit_audit_event(
            event_type="prompts.seeded",
            resource_type="prompts",
            resource_id="prompt-seed",
            tenant_id=tenant_id,
            user_id=str(user_id),
            event_data={
                "fields_audited": {
                    "source_path": result.get("source_path"),
                    "locale": accept_language,
                    "total": result.get("total"),
                    "inserted": result.get("inserted"),
                    "skipped": result.get("skipped"),
                    "dry_run": result.get("dry_run"),
                },
                "message": f"{actor_name} seeded prompts for locale={accept_language}",
            },
        )

        return PromptSeedResponse.model_validate(result)

    except HTTPException:
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except DatabaseError as e:
        logger.error("Database error seeding prompts: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error seeding prompts: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to seed prompts",
        ) from e


@router.get("", response_model=PromptListResponse)
async def api_get_prompts(
    accept_language: str = Header(default="en", alias="Accept-Language"),
    page: int = Query(default=1, ge=1, description="1-based page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Results per page"),
    role: list[str] | None = Query(default=None, description="Filter by role (AND semantics for multiple values)"),
    industry: list[str] | None = Query(
        default=None, description="Filter by industry (AND semantics for multiple values)"
    ),
    tag: list[str] | None = Query(default=None, description="Filter by tag (AND semantics for multiple values)"),
    buyer_persona_group: list[str] | None = Query(
        default=None,
        description="Buyer persona group filter. Repeated params = OR semantics.",
    ),
    cxo_level: list[str] | None = Query(
        default=None,
        description="Buyer persona CxO level filter. Repeated params = OR semantics.",
    ),
    vp_level: list[str] | None = Query(
        default=None,
        description="Buyer persona VP level filter. Repeated params = OR semantics.",
    ),
    search: str | None = Query(
        default=None,
        max_length=500,
        description="Case-insensitive substring search on title and description.",
    ),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve paginated, locale-aware prompts with optional filtering."""
    try:
        extract_tenant_user_and_info(credentials)

        if accept_language not in SUPPORTED_LOCALES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported locale '{accept_language}'. Supported: {sorted(SUPPORTED_LOCALES)}",
            )

        return get_prompts(
            locale=accept_language,
            page=page,
            page_size=page_size,
            role=role,
            industry=industry,
            tag=tag,
            buyer_persona_group=buyer_persona_group,
            cxo_level=cxo_level,
            vp_level=vp_level,
            search=search,
        )

    except HTTPException:
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error fetching prompts: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error fetching prompts: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch prompts",
        ) from e
