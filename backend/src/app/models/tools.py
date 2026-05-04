from pydantic import BaseModel
from typing import Any, Optional


class GeneratePPTResponse(BaseModel):
    """Response model for PPT generation."""
    presigned_url: Optional[str] = None
    message: Optional[str] = None
    tools_response: Optional[Any] = None
    trace_id: Optional[str] = None
    run_id: Optional[str] = None


class InvokeToolResponse(BaseModel):
    """Generalized response model for tool invocations."""
    presigned_url: Optional[str] = None
    message: Optional[str] = None
    tools_response: Optional[Any] = None
    trace_id: Optional[str] = None
    run_id: Optional[str] = None