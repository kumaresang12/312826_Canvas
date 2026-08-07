
from sqlmodel import create_engine
from app.core.config import settings
from sqlalchemy.engine import URL

# Construct database URL from settings using SQLAlchemy's URL utility for proper escaping
_db_query = {}
if settings.db_sslmode:
    _db_query["sslmode"] = settings.db_sslmode
DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=settings.db_user,
    password=settings.db_password,
    host=settings.db_host,
    port=settings.db_port,
    database=settings.db_name,
    query=_db_query,
)

engine = create_engine(
    DATABASE_URL,
    echo=settings.debug,
    connect_args={"options": f"-c search_path={settings.db_schema or 'canvas_backend'}"},
)
