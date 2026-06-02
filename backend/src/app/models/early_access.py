import uuid
from datetime import datetime
from pydantic import BaseModel, Field
from pydantic import field_validator


_DISALLOWED_SQL_TOKENS = (";", "--", "'", '"', "/*", "*/")
_SAFE_TEXT_PATTERN = r"^[A-Za-z0-9.,()&/\-\s]+$"


class EarlyPreviewAccessRequest(BaseModel):
    email: str = Field(
        ...,
        max_length=254,
        pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$",
        examples=["jane.doe@company.com"]
    )
    business_and_regions: str = Field(..., min_length=1, max_length=255, pattern=_SAFE_TEXT_PATTERN)
    markets_and_industry_details: str = Field(..., min_length=1, max_length=1000, pattern=_SAFE_TEXT_PATTERN)
    location: str = Field(..., min_length=1, max_length=255, pattern=_SAFE_TEXT_PATTERN)

    @field_validator(
        "email",
        "business_and_regions",
        "markets_and_industry_details",
        "location",
        mode="before",
    )
    @classmethod
    def reject_disallowed_sql_tokens(cls, value: str) -> str:
        if not isinstance(value, str):
            raise ValueError("Invalid field type")

        normalized = value.strip()
        if any(token in normalized for token in _DISALLOWED_SQL_TOKENS):
            raise ValueError("Input contains disallowed characters")

        return normalized


class EarlyAccessResponse(BaseModel):
    request_id: uuid.UUID
    email: str
    business_and_regions: str
    markets_and_industry_details: str
    location: str
    created_at: datetime

    model_config = {"from_attributes": True}