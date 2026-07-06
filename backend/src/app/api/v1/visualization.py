"""
Visualization endpoints.
GET /v1/journeys/{journey_id}/visualization/{step_id} -> returns list of visualization outputs (HTML and Markdown)

Authentication: BFF session cookie first, with optional bearer fallback.
"""

import logging
import json
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID, uuid4
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import Session, select, desc
from app.core.security import extract_tenant_and_user_from_cookie_or_bearer
from app.models.visualization import (
    VisualizationResponse,
    VisualizationListResponse,
    VisualizationEditRequest,
    VisualizationEditPermissionResponse,
    CollaboratorInfo,
    CollabInviteRequest,
    CollabInviteResponse,
    CollabInviteResult,
    CollabInviteDecisionRequest,
    CollabInviteDecisionResponse,
)
from app.db.models import Visualization
from app.helpers.authorization_helpers import (
    evaluate_step_edit_permission,
    get_journey_id_linked_to_step,
    get_project_id_linked_to_step,
    resolve_step_context,
    get_step_collaborators,
    get_step_name_from_draft,
    get_uninvited_project_members,
    resolve_visualization_read_access,
)
from app.core.config import settings
from app.helpers.visualization_helpers import (
    build_type_specific_raw_output,
    extract_app_url_visualization,
    extract_source_code_visualization,
    extract_visualization_content,
    normalize_image_url,
)
from app.services.audit_service import emit_audit_event
from app.services.ih_service import get_ih_step_output
from app.services.journey_service import get_workflowid_for_journey
from app.utils.keycloak import exchange_token_for_access
from app.services.visualization_service import VisualizationService
from app.services.ih_service import send_step_output as send_output_to_ih
from app.db.engine import engine

logger = logging.getLogger(__name__)
security = HTTPBearer(auto_error=False)
router = APIRouter()
global_settings = None


def get_db():
    with Session(engine) as session:
        yield session

def get_service(db: Session = Depends(get_db)) -> VisualizationService:
    return VisualizationService(db)


async def _try_ih_visualization_fallback(
    *,
    step_uuid: UUID,
    tenant_id: str,
    user_id: str,
    access_token: str,
    viz_service: VisualizationService,
    journey_id: Optional[UUID] = None,
) -> bool:
    """When a visualization is missing locally, attempt to fetch it from IH and persist.

    Returns True if a visualization was successfully fetched from IH and stored,
    so the caller can re-query the DB and return real data instead of 404.

    Args:
        journey_id: If already known (e.g. taken from the request path), pass it here
            to skip the DB lookup inside this function.
    """
    if journey_id is None:
        with Session(engine) as db_session:
            journey_id = get_journey_id_linked_to_step(
                db_session, step_id=step_uuid, tenant_id=tenant_id
            )

    if journey_id is None:
        logger.debug("IH fallback: no journey found for step_id=%s", step_uuid)
        return False

    try:
        workflow_id, flow_json = get_workflowid_for_journey(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
    except Exception:
        logger.debug(
            "IH fallback: no IH workflow for journey=%s step=%s",
            journey_id, step_uuid, exc_info=True,
        )
        return False

    # Map step UUID → IH step_id (e.g. "step_3") from flow_json
    target_ih_step_id: str | None = None
    steps_in_flow = flow_json.get("steps", []) if isinstance(flow_json, dict) else []
    for step in steps_in_flow:
        if not isinstance(step, dict):
            continue
        if str(step.get("id") or "").strip() == str(step_uuid):
            target_ih_step_id = str(step.get("step_id") or "").strip() or None
            break

    if not target_ih_step_id:
        logger.debug(
            "IH fallback: could not map step UUID=%s to IH step_id in flow_json (journey=%s)",
            step_uuid, journey_id,
        )
        return False

    try:
        ih_access_token = await exchange_token_for_access(
            access_token, audience=settings.ih_audience
        )
    except Exception:
        logger.warning("IH fallback: token exchange failed", exc_info=True)
        return False

    try:
        step_data = await get_ih_step_output(
            workflow_id=workflow_id,
            step_id=target_ih_step_id,
            ih_access_token=ih_access_token,
            tenant_id=settings.ih_tenant_id,
        )
    except HTTPException as exc:
        logger.warning(
            "IH fallback: get_ih_step_output failed for step=%s ih_step=%s (status=%s)",
            step_uuid, target_ih_step_id, exc.status_code,
        )
        return False

    output_text = step_data.get("output") if isinstance(step_data, dict) else None
    if not output_text:
        logger.debug(
            "IH fallback: IH returned no output for step=%s ih_step=%s",
            step_uuid, target_ih_step_id,
        )
        return False

    raw_output = {
        "step_id": target_ih_step_id,
        "status": step_data.get("status"),
        "output": output_text,
        "error": step_data.get("error"),
        "duration_ms": step_data.get("duration_ms"),
        "agent_used": step_data.get("agent_used"),
        "started_at": step_data.get("started_at"),
        "completed_at": step_data.get("completed_at"),
    }

    parsed_output = None
    if isinstance(output_text, str):
        try:
            parsed_output = json.loads(output_text)
        except (json.JSONDecodeError, TypeError):
            parsed_output = None
    elif isinstance(output_text, dict):
        parsed_output = output_text

    source_code_viz = (
        extract_source_code_visualization(parsed_output)
        if isinstance(parsed_output, dict)
        else None
    )
    app_url_viz = (
        extract_app_url_visualization(parsed_output)
        if source_code_viz is None and isinstance(parsed_output, dict)
        else None
    )

    try:
        if source_code_viz is not None:
            viz_service.store_visual_output(
                step_id=step_uuid,
                visualization_output=source_code_viz["data"],
                journey_id=journey_id,
                raw_output=source_code_viz["raw_output"],
                visualization_type="source-code",
            )
        elif app_url_viz is not None:
            viz_service.store_visual_output(
                step_id=step_uuid,
                visualization_output=app_url_viz["data"],
                journey_id=journey_id,
                raw_output=app_url_viz["raw_output"],
                visualization_type="app-url",
            )
        else:
            extracted = extract_visualization_content(output_text)
            html_output = extracted["html_output"]
            md_output = extracted["md_output"]
            image_url = normalize_image_url(extracted.get("image_url"))

            if md_output:
                markdown_raw_output = build_type_specific_raw_output(
                    event_data=raw_output,
                    visualization_type="markdown",
                    html_output=html_output,
                    md_output=md_output,
                    image_url=image_url,
                )
                viz_service.store_visual_output(
                    step_id=step_uuid,
                    visualization_output=md_output,
                    journey_id=journey_id,
                    raw_output=markdown_raw_output,
                    visualization_type="markdown",
                )
            elif html_output:
                viz_service.store_visual_output(
                    step_id=step_uuid,
                    visualization_output=html_output,
                    journey_id=journey_id,
                    raw_output=raw_output,
                    visualization_type="html",
                )
            else:
                viz_service.store_visual_output(
                    step_id=step_uuid,
                    visualization_output=output_text,
                    journey_id=journey_id,
                    raw_output=raw_output,
                    visualization_type="markdown",
                )
    except Exception:
        logger.warning(
            "IH fallback: store_visual_output failed for step=%s", step_uuid, exc_info=True,
        )
        return False

    logger.info(
        "IH fallback: backfilled visualization for step=%s ih_step=%s (journey=%s)",
        step_uuid, target_ih_step_id, journey_id,
    )
    return True


@router.post("/visualization/{step_id}/collab/invite", response_model=CollabInviteResponse)
async def api_invite_collaborators(
    step_id: str,
    payload: CollabInviteRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
    db: Session = Depends(get_db),
):
    """Invite one or more users as collaborators for a step visualization.

    The authenticated user is recorded as invited_by.
    Each invitee is added to journey_collaborator with collab_status='invited'.
    Already-invited users are reported without error.
    """
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
    except Exception as e:
        logger.warning("Token validation failed for collab invite: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    step_context = resolve_step_context(
        db,
        step_id=step_uuid,
        tenant_id=tenant_id,
    )
    journey_id = step_context.journey_id if step_context is not None else None
    project_id = step_context.project_id if step_context is not None else None

    # Only the journey owner or existing collaborators may invite others.
    allowed, deny_reason = evaluate_step_edit_permission(
        step_id=step_uuid,
        user_id=user_id,
        tenant_id=tenant_id,
        db_session=db,
        journey_id=journey_id,
        project_id=project_id,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"message": "You do not have permission to invite collaborators for this step",
                    "reason": deny_reason},
        )

    invite_payload = service.invite_step_collaborators(
        step_id=step_uuid,
        tenant_id=tenant_id,
        invited_by=user_id,
        invitees=[{"user_id": i.user_id, "collab_role": i.collab_role} for i in payload.invitees],
        access_token=(
            credentials.credentials
            if credentials and credentials.credentials
            else getattr(getattr(request.state, "auth_session", None), "access_token", None)
        ),
        journey_id=journey_id,
        project_id=project_id,
    )

    return CollabInviteResponse(
        step_id=step_uuid,
        journey_id=invite_payload.get("journey_id"),
        project_id=invite_payload.get("project_id"),
        invitees=[CollabInviteResult(**r) for r in invite_payload.get("invitees", [])],
    )


@router.post(
    "/visualization/{step_id}/collab/{collab_id}/invite/response",
    response_model=CollabInviteDecisionResponse,
)
async def api_respond_to_collab_invite(
    step_id: str,
    collab_id: str,
    payload: CollabInviteDecisionRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
):
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    try:
        collab_uuid = UUID(collab_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid collab_id format. Must be a valid UUID.")

    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
    except Exception as e:
        logger.warning("Token validation failed for collab invite response: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    try:
        result = service.respond_to_collab_invite(
            step_id=step_uuid,
            collab_id=collab_uuid,
            tenant_id=tenant_id,
            user_id=user_id,
            response=payload.response,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    return CollabInviteDecisionResponse(**result)


@router.get("/visualization/{step_id}/can-edit", response_model=VisualizationEditPermissionResponse)
async def api_can_edit_visualization(
    step_id: str,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
    db: Session = Depends(get_db),
):
    """Check whether the authenticated user can edit visualization content for the step."""
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
    except Exception as e:
        logger.warning("Token validation failed for can-edit: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    step_context = resolve_step_context(
        db,
        step_id=step_uuid,
        tenant_id=tenant_id,
    )
    journey_id = step_context.journey_id if step_context is not None else None
    project_id = step_context.project_id if step_context is not None else None

    can_manage = service.get_can_manage_for_step(
        step_id=step_uuid,
        tenant_id=tenant_id,
        user_id=user_id,
        journey_id=journey_id,
    )
    edit_mode = service.get_edit_mode_for_step(
        step_id=step_uuid,
        tenant_id=tenant_id,
        journey_id=journey_id,
    )

    # --- fetch collaborators for this step -----------------------------------
    raw_collabs = get_step_collaborators(db, step_id=step_uuid)
    collab_user_ids = {c["user_id"] for c in raw_collabs}

    # --- check visualization type first (must be markdown) ---
    viz_statement = (
        select(Visualization.visualization_type)
        .where(
            Visualization.step_id == step_uuid,
        )
        .order_by(desc(Visualization.created_at))
    )
    viz_type = db.exec(viz_statement).first()
    
    if viz_type != "markdown":
        return VisualizationEditPermissionResponse(
            step_id=step_uuid,
            can_edit=False,
            edit_mode=edit_mode,
            can_manage=can_manage,
            reason=f"This step's visualization type is '{viz_type}', not 'markdown'. Only markdown visualizations can be edited.",
            collaborators=None,
        )

    # Augment with uninvited project members
    uninvited = get_uninvited_project_members(
        db,
        step_id=step_uuid,
        tenant_id=tenant_id,
        invited_user_ids=collab_user_ids,
        project_id=project_id,
    )
    all_members = raw_collabs + uninvited
    collaborators = [CollaboratorInfo(**c) for c in all_members] if all_members else None

    # --- determine can_edit ---------------------------------------------------
    # 1. journey owner -> always allowed
    if can_manage:
        can_edit = True
        reason = None
    elif user_id in collab_user_ids:
        # 2. non-owner but listed in journey_collaborator for this step
        can_edit = True
        reason = None
    else:
        can_edit = False
        reason = "You are not the journey owner and are not listed as a collaborator for this step."

    return VisualizationEditPermissionResponse(
        step_id=step_uuid,
        can_edit=can_edit,
        edit_mode=edit_mode,
        can_manage=can_manage,
        reason=reason,
        collaborators=collaborators,
    )

async def _fetch_source_from_result_url(
    *,
    result_url: str,
    full_response: dict,
) -> dict | None:
    """Fetch a full-analysis presigned result_url and extract source metadata.

    Returns a source dict with keys: type, branch, repoUrl, patToken.
    Returns None on failure or when required fields are missing.

    Branch is taken from the second entry in output_results (the git_pr record),
    preferring the fetched payload over the already-stored full_response fallback.
    repoUrl and patToken are read from stage_artifacts.ingestion.snapshot.source
    in the fetched payload.
    """
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(result_url)
            resp.raise_for_status()
            payload = resp.json()
    except Exception as exc:
        logger.warning("Failed to fetch full-analysis result_url: %s", exc)
        return None


    # repoUrl and patToken from stage_artifacts.ingestion.snapshot.source
    stage_artifacts = payload.get("stage_artifacts") or {}
    ingestion = stage_artifacts.get("ingestion") or {}
    snapshot = ingestion.get("snapshot") or {}
    source_obj = snapshot.get("source") or {}
    repo_url = source_obj.get("url") or ""
    pat_token = source_obj.get("token") or source_obj.get("patToken") or ""

    # branch: 2nd object in output_results (git_pr), prefer fetched payload over stored fallback
    branch = ""
    output_results = payload.get("output_results") or full_response.get("output_results") or []
    if isinstance(output_results, list) and len(output_results) >= 2:
        second = output_results[1]
        if isinstance(second, dict):
            branch = second.get("branch") or ""

    return {
        "branch": branch,
        "repoUrl": repo_url,
        "patToken": pat_token,
    }


def _build_source_code_viz_data(source_data: dict) -> dict:
    """Build data/raw_output pair for a GitHub source-code viz from a cached source dict.

    Used for the GET-time fallback when a full-analysis step completed but the
    source-code visualization was never saved at webhook time.
    """
    # Local import to avoid circular dependencies between api and services layers.
    from app.services.project_service_new import _encrypt_pat_token  # noqa: PLC0415

    repo_url = (source_data.get("repoUrl") or "").rstrip("/")
    branch = source_data.get("branch") or ""
    pat_token = source_data.get("patToken") or ""

    clean_url = repo_url.replace(".git", "")
    url_parts = [p for p in clean_url.split("/") if p]
    repo_name = url_parts[-1] if url_parts else ""
    namespace = url_parts[-2] if len(url_parts) >= 2 else ""
    repo_id = f"{namespace}/{repo_name}" if namespace else repo_name

    data = {
        "gitlab_enabled": False,
        "github_enabled": True,
        "project_name": repo_name,
        "github_repo_url": clean_url,
        "github_branch": branch,
        "github_namespace": namespace,
        "github_project_id": repo_id,
        "github_project_url": f"{clean_url}/tree/{branch}" if branch else clean_url,
    }

    raw_output: dict = {}
    if pat_token:
        try:
            raw_output["pat_token"] = _encrypt_pat_token(pat_token)
        except Exception:
            pass  # Don't hard-fail if the encryption key is not configured

    return {"data": data, "raw_output": raw_output}


@router.get("/journeys/{journey_id}/visualization/{step_id}", response_model=VisualizationListResponse)
async def api_get_visualization(
    journey_id: str,
    step_id: str,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
    db: Session = Depends(get_db),
):
    """
    Get the latest visualization for each visualization type for a given step_id.
    Returns a list containing at most one newest row per detected type.

    Authorization:
      1. Journey owner (user who owns the JourneyChatSession) always has access.
      2. Otherwise the requester must be a JourneyCollaborator for this step with
         collab_status = 'accepted'.

    Args:
        journey_id: UUID of the journey — used directly for authorization, no context resolution.
        step_id: The step UUID to fetch visualizations for
        request: Request carrying the BFF session cookie
        credentials: Optional bearer token fallback for non-BFF callers
        service: Visualization service instance
        db: DB session

    Returns:
        VisualizationListResponse containing the newest visualization per type

    Raises:
        HTTPException 401: Invalid or expired token
        HTTPException 403: Requester is not the owner and has no accepted collaborator invite
        HTTPException 404: Visualizations not found for the given step_id
    """
    # Validate path params
    try:
        journey_uuid = UUID(journey_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid journey_id format. Must be a valid UUID.")

    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    # Extract authenticated user from cookie / bearer token
    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
    except Exception as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    # ------------------------------------------------------------------
    # Authorization
    # ------------------------------------------------------------------
    try:
        resolve_visualization_read_access(
            db,
            journey_id=journey_uuid,
            step_id=step_uuid,
            tenant_id=tenant_id,
            user_id=user_id,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    try:
        # Fetch visualizations using an efficient DISTINCT ON query scoped to the
        # known journey. Authorization is already enforced above.
        results = service.get_visualizations_for_step_and_journey(
            step_id=step_uuid,
            journey_id=journey_uuid,
        )
        if not results:
            # Fallback: try fetching the step output from IH and persist it locally.
            # journey_id is already known — pass it through to skip the DB lookup inside the fallback.
            backfilled = await _try_ih_visualization_fallback(
                step_uuid=step_uuid,
                tenant_id=tenant_id,
                user_id=user_id,
                access_token=(
                    credentials.credentials
                    if credentials and credentials.credentials
                    else getattr(getattr(request.state, "auth_session", None), "access_token", None)
                ),
                viz_service=service,
                journey_id=journey_uuid,
            )
            if backfilled:
                results = service.get_visualizations_for_step_and_journey(
                    step_id=step_uuid,
                    journey_id=journey_uuid,
                )
            if not results:
                raise HTTPException(status_code=404, detail="Visualizations not found for the given step_id")
        
        visualizations = []
        # Track whether any source-code row already exists so we know whether the
        # GET-time fallback needs to create one (for full-analysis records saved before
        # the save-time fix was deployed).
        _has_source_code_viz = any(
            r["visualization"].visualization_type == "source-code" for r in results
        )
        _pending_sc_save: dict | None = None  # set inside the loop, consumed after it

        for result in results:
            visualization = result["visualization"]

            # Validate required fields in visualization
            if not hasattr(visualization, "data") or not isinstance(visualization.data, dict):
                logger.error("Visualization data missing or invalid for step_id: %s", step_id)
                continue

            # Prepare response — strip sensitive fields from raw_output before returning
            response_data = visualization.model_dump()
            response_data["step_id"] = result.get("step_id")
            response_data["journey_id"] = result.get("journey_id")
            raw = response_data.get("raw_output") or {}
            raw.pop("pat_token", None)
            response_data["raw_output"] = raw

            # --- full-analysis: enrich with source metadata from result_url ---
            # On the first successful fetch the result is written back to raw_output
            # under "_cached_source" so that subsequent GETs reuse it without hitting
            # the (soon-to-expire) presigned URL again.
            full_resp = raw.get("full_response") or {}
            if full_resp.get("mode") == "full-analysis" and full_resp.get("result_url"):
                cached = raw.get("_cached_source")
                if cached:
                    source_data = cached
                else:
                    source_data = await _fetch_source_from_result_url(
                        result_url=full_resp["result_url"],
                        full_response=full_resp,
                    )
                    if source_data:
                        try:
                            updated_raw = dict(visualization.raw_output or {})
                            updated_raw["_cached_source"] = source_data
                            visualization.raw_output = updated_raw
                            db.add(visualization)
                            db.commit()
                        except Exception as cache_exc:
                            logger.warning(
                                "Failed to persist cached source for visualization %s: %s",
                                visualization.visualization_id,
                                cache_exc,
                            )
                response_data["source"] = source_data
                response_data["patToken"] = (source_data or {}).get("patToken") or None

                # Remember the data needed for the GET-time fallback (first hit only).
                if (
                    source_data
                    and source_data.get("repoUrl")
                    and not _has_source_code_viz
                    and _pending_sc_save is None
                ):
                    _pending_sc_save = {
                        "source_data": source_data,
                        "message_id": visualization.message_id,
                    }

            visualizations.append(VisualizationResponse.model_validate(response_data))

        # ── GET-time fallback: persist source-code viz if none exists ──────────────
        # Full-analysis records saved before the save-time fix won't have a
        # source-code row.  When we successfully resolved the source metadata above,
        # create one now so the "Go to Editor" button works on the very next render.
        if _pending_sc_save:
            try:
                _sc_built = _build_source_code_viz_data(_pending_sc_save["source_data"])
                service.store_visual_output(
                    step_id=step_uuid,
                    journey_id=journey_uuid,
                    message_id=_pending_sc_save["message_id"],
                    visualization_output=_sc_built["data"],
                    raw_output=_sc_built["raw_output"],
                    visualization_type="source-code",
                )
                logger.info(
                    "GET-time fallback: source-code viz saved for full-analysis | step=%s",
                    step_uuid,
                )
                # Append a synthetic response row so the client sees it immediately
                # (without needing a second round-trip to the DB).
                visualizations.append(
                    VisualizationResponse(
                        visualization_id=uuid4(),
                        message_id=_pending_sc_save["message_id"],
                        journey_id=journey_uuid,
                        step_id=step_uuid,
                        doc_id=f"visualization:{step_uuid}",
                        visualization_type="source-code",
                        version=0,
                        edited_by=None,
                        data=_sc_built["data"],
                        raw_output={},  # pat_token stripped from response
                        created_at=datetime.now(timezone.utc),
                        source=None,
                        patToken=None,
                    )
                )
            except Exception as _sc_save_exc:
                logger.warning(
                    "GET-time fallback: failed to save source-code viz for step %s: %s",
                    step_uuid,
                    _sc_save_exc,
                )

        if not visualizations:
            raise HTTPException(
                status_code=500,
                detail="Visualizations found but data validation failed"
            )

        return VisualizationListResponse(visualizations=visualizations)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get visualization: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get visualization",
        ) from e


@router.put("/visualization/{step_id}", response_model=VisualizationResponse)
async def api_save_visualization(
    step_id: str,
    payload: VisualizationEditRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
    db: Session = Depends(get_db),
):
    """Persist a new append-only markdown snapshot for a step visualization."""
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
    except Exception as e:
        logger.warning("Token validation failed for save visualization: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    if not tenant_id or not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token claims")

    allowed, deny_reason = evaluate_step_edit_permission(
        step_id=step_uuid,
        user_id=user_id,
        tenant_id=tenant_id,
        db_session=db,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": "You do not have permission to edit this step",
                "reason": deny_reason,
            },
        )

    try:
        saved = service.save_edited_visualization(
            step_id=step_uuid,
            content=payload.content,
            client_version=payload.version,
            tenant_id=tenant_id,
            user_id=user_id,
            journey_id=payload.journey_id,
            message_id=payload.message_id,
            doc_state=payload.doc_state,
            visualization_type="markdown",
        )
        response_data = saved.model_dump()
        response_data["step_id"] = saved.step_id
        response_data["journey_id"] = saved.journey_id
        result = VisualizationResponse.model_validate(response_data)

        # Resolve activity name for audit message (best-effort, never blocks response)
        activity_name = get_step_name_from_draft(db, step_id=step_uuid, tenant_id=tenant_id)
        activity_label = f'"{activity_name}" activity' if activity_name else "an activity"
        project_id_for_audit = get_project_id_linked_to_step(db, step_id=step_uuid, tenant_id=tenant_id)
        emit_audit_event(
            event_type="visualization.updated",
            resource_type="visualization",
            resource_id=str(saved.visualization_id),
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=project_id_for_audit,
            journey_id=saved.journey_id,
            step_id=step_uuid,
            event_data={
                "message": f"Updated deliverables for {activity_label}.",
                "changed_fields": ["content"],
                "visualization_type": saved.visualization_type,
                "version": saved.version,
                "activity_name": activity_name,
            },
        )

        # If final_submit is true and journey_id is available, synchronously attempt IH output sync (best-effort).
        if payload.final_submit and saved.journey_id:
            access_token = (
                credentials.credentials
                if credentials and credentials.credentials
                else getattr(getattr(request.state, "auth_session", None), "access_token", None)
            )
            ih_response = await send_output_to_ih(
                journey_id=saved.journey_id,
                step_id=step_uuid,
                markdown_output=payload.content,
                access_token=access_token,
            )
            if ih_response is not None:
                result.ih_response = ih_response
                logger.info(
                    "Successfully sent output to IH for journey=%s step=%s",
                    saved.journey_id,
                    step_uuid,
                )

        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in save visualization: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save visualization",
        ) from e


@router.get("/visualization/canvas/{journey_id}")
async def api_list_canvas_mcp_ui(
    journey_id: str,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
):
    """Return all ``mcp-ui`` visualizations for a journey, oldest first.

    Used by the FE to hydrate ``useCanvasStore`` on session resume so the
    canvas history (back/forward navigation) survives reloads.

    Response shape::

        { "items": [
            { "visualization_id": "...",
              "step_id": "..." | null,
              "ui": { "responseType":"ui", "uiKind":"...", ... },
              "raw_output": { ...original canvas_view event... },
              "created_at": "..." },
            ...
        ] }
    """
    try:
        journey_uuid = UUID(journey_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid journey_id format. Must be a valid UUID.") from exc

    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
    except Exception as e:
        logger.warning("Token validation failed for list canvas mcp-ui: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e
    if not tenant_id or not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token claims")

    rows = service.list_mcp_ui_for_journey(journey_id=journey_uuid)
    items = [
        {
            "visualization_id": str(v.visualization_id),
            "step_id": str(v.step_id) if v.step_id else None,
            "ui": v.data,
            "raw_output": v.raw_output,
            "created_at": v.created_at.isoformat() if v.created_at else None,
        }
        for v in rows
    ]
    return {"items": items}

