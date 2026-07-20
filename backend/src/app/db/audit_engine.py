import logging

from sqlalchemy import create_engine
from sqlalchemy.engine import URL

from app.core.config import settings

logger = logging.getLogger(__name__)

_db_query = {}
if settings.db_sslmode:
    _db_query["sslmode"] = settings.db_sslmode

AUDIT_DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=settings.audit_db_user,
    password=settings.audit_db_password,
    host=settings.db_host,
    port=settings.db_port,
    database=settings.audit_db_name,
    query=_db_query,
)

logger.info(
    "Agent registry DB engine initialised — agent data will be written to db=%s user=%s host=%s:%s",
    settings.audit_db_name,
    settings.audit_db_user,
    settings.db_host,
    settings.db_port,
)

audit_engine = create_engine(AUDIT_DATABASE_URL, echo=settings.debug)
