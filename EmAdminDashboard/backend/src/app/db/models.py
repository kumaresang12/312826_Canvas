import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import Column, Numeric, String, TIMESTAMP, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlmodel import Field, SQLModel


class Collection(SQLModel, table=True):
    __tablename__ = "collections"

    id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        sa_column=Column(
            PG_UUID(as_uuid=True),
            primary_key=True,
            server_default=text("gen_random_uuid()"),
            nullable=False,
        ),
    )
    em_collection_id: str = Field(
        max_length=255,
        sa_column=Column(String(255), nullable=False),
    )
    name: str = Field(
        max_length=255,
        sa_column=Column(String(255), nullable=False),
    )
    status: str = Field(
        max_length=64,
        sa_column=Column(String(64), nullable=False),
    )
    created_by: uuid.UUID = Field(
        sa_column=Column(PG_UUID(as_uuid=True), nullable=False),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(
            TIMESTAMP(timezone=True),
            nullable=False,
            server_default=text("now()"),
        ),
    )
    visibility: str = Field(
        max_length=64,
        sa_column=Column(String(64), nullable=False),
    )
    data_lifecycle_time: Decimal = Field(
        sa_column=Column(Numeric(precision=20, scale=6), nullable=False),
    )
