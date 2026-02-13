"""
Visualization endpoints.
GET /v1/visualization/{message_id} (header: access_token) -> returns visualization output
"""

import logging
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.security import extract_tenant_and_user
from app.models.visualization import VisualizationResponse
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

@router.get("/visualization/{step_id}", response_model=VisualizationResponse)
async def api_get_visualization(
    step_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    service: VisualizationService = Depends(get_service),
):
    # Validate step_id format
    try:
        step_uuid = UUID(step_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid step_id format. Must be a valid UUID.")

    # Validate and extract user/tenant from token
    try:
        extract_tenant_and_user(credentials)
    except Exception as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from e

    try:
        result = service.get_latest_visualization_by_step_id(step_uuid)
        if not result or not result.get("visualization"):
            raise HTTPException(status_code=404, detail="Visualization not found")
        visualization = result["visualization"]

        # Validate required fields in visualization
        if not hasattr(visualization, "data") or not isinstance(visualization.data, dict):
            logger.error("Visualization data missing or invalid for step_id: %s", step_id)
            raise HTTPException(status_code=500, detail="Visualization data is missing or invalid")

        # Prepare response
        response_data = visualization.model_dump()
        response_data["step_id"] = result.get("step_id")
        response_data["journey_id"] = result.get("journey_id")
        return VisualizationResponse.model_validate(response_data)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get visualization: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get visualization",
        ) from e

