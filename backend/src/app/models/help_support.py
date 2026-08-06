"""Models for Help & Support asset APIs."""

from pydantic import BaseModel


class HelpAssetItem(BaseModel):
    """Single asset item returned by Help & Support listing APIs."""

    key: str
    name: str
    size: int
    size_mb: float
    modified: str | None = None
    content_type: str = "application/octet-stream"


class HelpAssetsResponse(BaseModel):
    """Response model for listing help assets."""

    status: str = "success"
    folder: str | None = None
    assets: dict[str, list[HelpAssetItem]]


class HelpPreviewUrlResponse(BaseModel):
    """Response model for presigned preview/download URL."""

    status: str = "success"
    url: str
    expires_in_hours: int


class HelpThumbnailResponse(BaseModel):
    """Response model for asset thumbnail URL."""

    thumbnail_url: str | None = None
