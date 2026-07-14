"""Custom exception classes for the application."""

from typing import Any


class AppException(Exception):
    """Base exception for application-specific errors."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 500,
        details: Any | None = None,
    ):
        """Initialize application exception.

        Args:
            code: Error code for programmatic handling
            message: Human-readable error message
            status_code: HTTP status code
            details: Additional error details
        """
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details
        super().__init__(message)


class ValidationError(AppException):
    """Raised when input validation fails."""

    def __init__(self, message: str, details: Any | None = None, code: str = "VALIDATION_ERROR"):
        super().__init__(
            code=code,
            message=message,
            status_code=400,
            details=details,
        )


class NotFoundError(AppException):
    """Raised when a resource is not found."""

    def __init__(self, message: str, resource: str | None = None, code: str = "NOT_FOUND"):
        super().__init__(
            code=code,
            message=message,
            status_code=404,
            details={"resource": resource},
        )


class UnauthorizedError(AppException):
    """Raised when authentication fails."""

    def __init__(self, message: str = "Unauthorized", code: str = "UNAUTHORIZED"):
        super().__init__(
            code=code,
            message=message,
            status_code=401,
        )


class ForbiddenError(AppException):
    """Raised when authorization fails."""

    def __init__(self, message: str = "Forbidden", code: str = "FORBIDDEN"):
        super().__init__(
            code=code,
            message=message,
            status_code=403,
        )


class DatabaseError(AppException):
    """Raised when a database operation fails."""

    def __init__(self, message: str, details: Any | None = None, code: str = "DATABASE_ERROR"):
        super().__init__(
            code=code,
            message=message,
            status_code=503,
            details=details,
        )


class ExternalServiceError(AppException):
    """Raised when an external service call fails.

    The error code is derived from the service name so the frontend can
    distinguish between services:
        ExternalServiceError("EM", ...)  → EXTERNAL_EM_ERROR
        ExternalServiceError("IH", ...)  → EXTERNAL_IH_ERROR
    """

    def __init__(self, service: str, message: str):
        service_key = service.upper().replace(" ", "_").replace("-", "_")
        super().__init__(
            code=f"EXTERNAL_{service_key}_ERROR",
            message=f"{service}: {message}",
            status_code=503,
            details={"service": service},
        )
