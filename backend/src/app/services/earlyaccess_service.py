"""Service layer for early access related operations."""

import html
import logging
from typing import List
from sqlmodel import Session, select

from app.api.exceptions import ValidationError
from app.db.engine import engine
from app.db.models import EarlyAccessRequest
from app.models.early_access import EarlyAccessResponse


logger = logging.getLogger(__name__)


def process_early_access_request(email: str, business_and_regions: str, markets_and_industry_details: str, location: str) -> None:
    """Process an early access request.

    In a real implementation, this would involve saving the request to a database,
    sending notifications, or integrating with a CRM system.

    Args:
        email: The email address of the requester.
        business_and_regions: Information about the requester's business and regions of operation.
        markets_and_industry_details: Details about the markets and industries relevant to the requester.
        location: The location of the requester.
    """
    session = None
    try:
        with Session(engine) as session:
            early_access_request = EarlyAccessRequest(
                email=email,
                business_and_regions=business_and_regions,
                markets_and_industry_details=markets_and_industry_details,
                location=location
            )
            session.add(early_access_request)
            session.commit()
    except ValidationError:
        raise
    except Exception as e:
        # Roll back any pending transaction before re-raising as domain validation error.
        try:
            if session is not None:
                session.rollback()
        except Exception:
            logger.debug("Rollback skipped after early access request failure", exc_info=True)
        logger.error("Error creating early access request: %s", e, exc_info=True)
        raise ValidationError(f"Failed to create early access request: {str(e)}")


def get_all_early_access_requests() -> List[EarlyAccessResponse]:
    """Retrieve all early access requests from the database.

    Returns:
        List of EarlyAccessRequest records ordered by created_at descending.
    """
    with Session(engine) as session:
        statement = select(EarlyAccessRequest).order_by(EarlyAccessRequest.created_at.desc())
        rows = session.exec(statement).all()

    return [
        EarlyAccessResponse(
            request_id=row.request_id,
            email=html.escape(row.email),
            business_and_regions=html.escape(row.business_and_regions or ""),
            markets_and_industry_details=html.escape(row.markets_and_industry_details or ""),
            location=html.escape(row.location or ""),
            created_at=row.created_at,
        )
        for row in rows
    ]
