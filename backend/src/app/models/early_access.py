import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class EarlyPreviewAccessRequest(BaseModel):
    email: str = Field(
        ...,
        max_length=255,
        pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$",
        examples=["jane.doe@company.com"]
    )
    business_and_regions: str
    markets_and_industry_details: str
    location: str


class EarlyAccessResponse(BaseModel):
    request_id: uuid.UUID
    email: str
    business_and_regions: str
    markets_and_industry_details: str
    location: str
    created_at: datetime

    model_config = {"from_attributes": True}