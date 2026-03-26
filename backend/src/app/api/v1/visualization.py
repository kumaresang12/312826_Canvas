"""
Visualization endpoints.
GET /v1/visualization/{step_id} (header: access_token) -> returns list of visualization outputs (HTML and Markdown)
"""

import logging
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.security import extract_tenant_and_user
from app.models.visualization import VisualizationResponse, VisualizationListResponse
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

@router.get("/visualization/{step_id}", response_model=VisualizationListResponse)
async def api_get_visualization(
    step_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
):
    """
    Get all visualizations for a given step_id.
    Returns both HTML and Markdown visualizations if they exist.
    
    Authorization: Only returns visualizations that belong to the authenticated user's tenant.
    Access is scoped by joining Visualization ??? ConversationHistory and validating
    tenant_id and user_id match.
    
    Args:
        step_id: The step UUID to fetch visualizations for
        credentials: Bearer token for authentication
        service: Visualization service instance
        
    Returns:
        VisualizationListResponse containing list of visualizations ordered by creation time
        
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
            
            # Prepare response
            response_data = visualization.model_dump()
            response_data["step_id"] = result.get("step_id")
            response_data["journey_id"] = result.get("journey_id")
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

