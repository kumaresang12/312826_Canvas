from sqlmodel import create_engine
from app.core.config import settings

# Construct database URL from settings
# Adjust scheme if needed (e.g. postgresql+psycopg://)
DATABASE_URL = f"postgresql+psycopg://{settings.db_user}:{settings.db_password}@{settings.db_host}:{settings.db_port}/{settings.db_name}"
if settings.db_sslmode:
    DATABASE_URL += f"?sslmode={settings.db_sslmode}"

engine = create_engine(DATABASE_URL, echo=settings.debug)
