"""API key middleware for docs and OpenAPI endpoints."""

import logging
from collections.abc import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger(__name__)


class APIKeyMiddleware(BaseHTTPMiddleware):
    """Validate X-API-Key for docs, redoc, and OpenAPI routes."""

    def __init__(
        self,
        app,
        valid_keys: set[str] | list[str] | tuple[str, ...] | None = None,
    ):
        super().__init__(app)
        self.valid_keys = set(valid_keys or [])

    @staticmethod
    def _is_protected_docs_path(path: str) -> bool:
        return (
            path == "/openapi.json"
            or path.startswith("/docs")
            or path.startswith("/redoc")
        )

    @staticmethod
    def _auth_error(message: str) -> JSONResponse:
        return JSONResponse(
            status_code=401,
            content={
                "error": {
                    "message": message,
                    "type": "authentication_error",
                    "code": 401,
                }
            },
        )

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        """Enforce API key only for docs and OpenAPI endpoints."""
        if request.method == "OPTIONS":
            return await call_next(request)

        if not self._is_protected_docs_path(request.url.path):
            return await call_next(request)

        api_key = request.headers.get("X-API-Key")

        if not api_key:
            logger.warning(
                "Missing API key for docs access: %s %s",
                request.method,
                request.url.path,
            )
            return self._auth_error(
                "Missing API key. Please provide X-API-Key header."
            )

        if api_key not in self.valid_keys:
            logger.warning(
                "Invalid API key for docs access: %s %s",
                request.method,
                request.url.path,
            )
            return self._auth_error("Invalid API key.")

        return await call_next(request)