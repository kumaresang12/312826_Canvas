from __future__ import annotations

from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

SUPPORTED_LOCALES = {"en", "fr", "de", "it", "es", "ar", "ja", "zh", "pt"}
VALID_MODES = {"ask", "agent"}


class PromptBuyerPersonaItem(BaseModel):
    group: str
    cxo_level: list[str] = Field(default_factory=list)
    vp_level: list[str] = Field(default_factory=list)


class PromptSeedRecord(BaseModel):
    """Single record from a prompt seed file (English or translated)."""

    prompt_key: str = Field(..., min_length=1, max_length=255)
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field(default="")
    mode: str = Field(default="ask")
    role: list[str] = Field(default_factory=list)
    buyer_persona: list[PromptBuyerPersonaItem] = Field(default_factory=list)
    industry: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)


class PromptSeedResponse(BaseModel):
    source_path: str
    total: int
    inserted: int
    skipped: int
    skipped_objects: list[dict[str, Any]] = Field(default_factory=list)
    dry_run: bool
    message: str


class PromptItem(BaseModel):
    prompt_id: UUID
    prompt_key: str
    title: str
    description: str
    locale: str
    mode: str
    role: list[str]
    buyer_persona: list[dict[str, Any]]
    industry: list[str]
    tags: list[str]


class PromptListResponse(BaseModel):
    items: list[PromptItem]
    page: int
    page_size: int
    total: int
    total_pages: int
