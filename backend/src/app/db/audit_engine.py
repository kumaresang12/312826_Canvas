from sqlalchemy import create_engine
from sqlalchemy.engine import URL

from app.core.config import settings

_db_query = {}
if settings.db_sslmode:
    _db_query["sslmode"] = settings.db_sslmode

AUDIT_DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=settings.db_user,
    password=settings.db_password,
    host=settings.db_host,
    port=settings.db_port,
    database=settings.audit_db_name,
    query=_db_query,
)

audit_engine = create_engine(AUDIT_DATABASE_URL, echo=settings.debug)
