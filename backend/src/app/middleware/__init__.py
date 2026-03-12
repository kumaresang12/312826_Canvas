"""Application middleware package."""

from .auth_api_key import DocsAPIKeyMiddleware

__all__ = ["APIKeyMiddleware"]