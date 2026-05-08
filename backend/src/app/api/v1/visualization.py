"""
Visualization endpoints.
GET /v1/visualization/{step_id} (header: access_token) -> returns list of visualization outputs (HTML and Markdown)
"""

import logging
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.security import extract_tenant_and_user
from app.models.visualization import (
    VisualizationResponse,
    VisualizationListResponse,
    VisualizationEditRequest,
    VisualizationEditPermissionResponse,
    CollaboratorInfo,
)
from app.helpers.authorization_helpers import (
    evaluate_step_edit_permission,
    get_journey_status_for_step,
    get_project_id_linked_to_step,
    get_step_collaborators,
    get_step_name_from_draft,
)
from app.helpers.visualization_helpers import extract_journey_id_for_step, extract_step_uuid
from app.services.audit_service import emit_audit_event
from app.services.ih_service import update_journey_step_output
from app.services.visualization_service import VisualizationService
from sqlmodel import Session
from app.db.engine import engine

logger = logging.getLogger(__name__)
security = HTTPBearer()
router = APIRouter()

def get_db():
    with Session(engine) as session:
        yield session

def get_service(db: Session = Depends(get_db)) -> VisualizationService:
    return VisualizationService(db)


@router.get("/visualization/{step_id}/can-edit", response_model=VisualizationEditPermissionResponse)
async def api_can_edit_visualization(
    step_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
):
    """Check whether the authenticated user can edit visualization content for the step."""
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
    except Exception as e:
        logger.warning("Token validation failed for can-edit: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    # --- fetch collaborators for this step -----------------------------------
    raw_collabs = get_step_collaborators(db, step_id=step_uuid)
    collaborators = (
        [CollaboratorInfo(**c) for c in raw_collabs] if raw_collabs else None
    )
    collab_user_ids = {c["user_id"] for c in raw_collabs}

    journey_status = (get_journey_status_for_step(
        db,
        step_id=step_uuid,
        tenant_id=tenant_id,
    ) or "").strip().lower()
    if journey_status == "execution_completed":
        return VisualizationEditPermissionResponse(
            step_id=step_uuid,
            can_edit=False,
            reason="Journey execution is already completed.",
            collaborators=collaborators,
        )

    # --- determine can_edit ---------------------------------------------------
    # 1. journey owner → always allowed
    from app.helpers.authorization_helpers import (
        get_journey_id_linked_to_step,
        is_user_journey_owner,
    )
    journey_id = get_journey_id_linked_to_step(
        db, step_id=step_uuid, tenant_id=tenant_id
    )
    is_owner = is_user_journey_owner(
        db, user_id=user_id, tenant_id=tenant_id, journey_id=journey_id
    )

    if is_owner:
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
        reason=reason,
        collaborators=collaborators,
    )

@router.get("/visualization/{step_id}", response_model=VisualizationListResponse)
async def api_get_visualization(
    step_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
):
    """
    Get the latest visualization for each visualization type for a given step_id.
    Returns a list containing at most one newest row per detected type.
    
    Authorization: Only returns visualizations that belong to the authenticated user's tenant.
    Access is scoped by joining Visualization → ConversationHistory and validating
    tenant_id and user_id match.
    
    Args:
        step_id: The step UUID to fetch visualizations for
        credentials: Bearer token for authentication
        service: Visualization service instance
        
    Returns:
        VisualizationListResponse containing the newest visualization per type
        
    Raises:
        HTTPException 401: Invalid or expired token
        HTTPException 403: User does not have access to this step
        HTTPException 404: Visualizations not found for the given step_id
    """
    # Validate step_id format
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    # Validate and extract user/tenant from token
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
    except Exception as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    try:
        # Fetch visualizations scoped to the authenticated user's tenant
        results = service.get_all_visualizations_by_step_id(
            step_uuid, 
            tenant_id=tenant_id, 
            user_id=user_id
        )
        if not results:
            raise HTTPException(status_code=404, detail="Visualizations not found for the given step_id or access denied")
        
        visualizations = []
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
            visualizations.append(VisualizationResponse.model_validate(response_data))
        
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
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
    db: Session = Depends(get_db),
):
    """Persist a new append-only markdown snapshot for a step visualization."""
    try:
        step_uuid = extract_step_uuid(step_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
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

        if payload.final_submit:
            resolved_journey_id = extract_journey_id_for_step(
                db,
                step_id=step_uuid,
                tenant_id=tenant_id,
                requested_journey_id=payload.journey_id,
                persisted_journey_id=saved.journey_id,
            )
            if resolved_journey_id is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Unable to resolve journey_id for final submit",
                )

            updated_output = ((saved.data or {}).get("visualization_output") if isinstance(saved.data, dict) else None) or payload.content

            await update_journey_step_output(
                credentials.credentials,
                journey_id=str(resolved_journey_id),
                step_id=str(step_uuid),
                output=updated_output,
            )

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

        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in save visualization: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save visualization",
        ) from e

