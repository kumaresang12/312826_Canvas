"""Error response models."""

from typing import Any, ClassVar

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    """Detailed error information."""

    code: str = Field(..., description="Error code for programmatic handling")
    message: str = Field(..., description="Human-readable error message")
    details: Any | None = Field(None, description="Additional error details")


class ErrorResponse(BaseModel):
    """Standard error response format."""

    error: str = Field(..., description="Error type or title")
    status_code: int = Field(..., description="HTTP status code")
    detail: str | None = Field(None, description="Error detail message")
    errors: list[ErrorDetail] | None = Field(None, description="List of detailed errors")

    class Config:
        json_schema_extra: ClassVar = {
            "example": {
                "error": "ValidationError",
                "status_code": 400,
                "detail": "Invalid request parameters",
                "errors": [
                    {
                        "code": "INVALID_INPUT",
                        "message": "Field 'username' is required",
                        "details": None,
                    }
                ],
            }
        }
