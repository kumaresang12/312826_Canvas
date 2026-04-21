"""Database initialization and migration utilities."""

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy.exc import ProgrammingError
from sqlalchemy import engine_from_config, pool, text

from ..models.notification import Base
from ..config import settings

logger = logging.getLogger(__name__)
ALEMBIC_VERSION_TABLE = "alembic_version_notification"
LEGACY_ALEMBIC_VERSION_TABLE = "alembic_version"
INITIAL_NOTIFICATION_REVISION = "001_initial_schema"


def _with_connect_timeout(database_url: str, timeout_seconds: int = 5) -> str:
    """Ensure DB URL includes connect timeout to avoid hanging startup."""
    if "connect_timeout=" in database_url:
        return database_url
    separator = "&" if "?" in database_url else "?"
    return f"{database_url}{separator}connect_timeout={timeout_seconds}"


def _with_sslmode(database_url: str) -> str:
    """Ensure sync psycopg URL carries sslmode when configured."""
    if not settings.db_sslmode or "sslmode=" in database_url:
        return database_url
    separator = "&" if "?" in database_url else "?"
    return f"{database_url}{separator}sslmode={settings.db_sslmode}"


def _escape_for_alembic_config(database_url: str) -> str:
    """Escape percent signs for ConfigParser interpolation used by Alembic."""
    return database_url.replace("%", "%%")


def get_alembic_config() -> Config:
    """Get Alembic configuration."""
    # Get the path to the notification service directory
    service_root = Path(__file__).parent.parent.parent
    alembic_ini = service_root / "alembic.ini"

    if not alembic_ini.exists():
        raise FileNotFoundError(f"Alembic config not found at {alembic_ini}")

    config = Config(str(alembic_ini))
    # Use a sync driver for Alembic migrations while app runtime remains asyncpg.
    # Example:
    #   postgresql+asyncpg://... -> postgresql+psycopg://...
    sync_url = settings.database_url.replace("+asyncpg", "+psycopg")
    sync_url = _with_sslmode(sync_url)
    sync_url = _with_connect_timeout(sync_url)
    config.set_main_option("sqlalchemy.url", _escape_for_alembic_config(sync_url))
    return config


def get_current_alembic_version() -> str | None:
    """Get current Alembic version from database."""
    config = get_alembic_config()
    url = config.get_main_option("sqlalchemy.url")
    
    engine = engine_from_config(
        {"sqlalchemy.url": url},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    
    try:
        with engine.connect() as conn:
            for table_name in (ALEMBIC_VERSION_TABLE, LEGACY_ALEMBIC_VERSION_TABLE):
                try:
                    result = conn.execute(
                        text(f"SELECT version_num FROM {table_name} ORDER BY version_num DESC LIMIT 1")
                    )
                    row = result.fetchone()
                except Exception:
                    continue
                if row:
                    return row[0]
            return None
    except Exception:
        return None
    finally:
        engine.dispose()


def init_db() -> None:
    """
    Initialize the database:
    1. Create base tables from SQLAlchemy models using create_all()
    2. Run Alembic migrations to apply incremental schema changes
    
    This is a synchronous function meant to run in a thread pool via asyncio.to_thread().
    """
    logger.info("Initializing database with SQLAlchemy metadata...")

    try:
        # Step 1: Create base tables from models (idempotent)
        sync_url = settings.database_url.replace("+asyncpg", "+psycopg")
        sync_url = _with_connect_timeout(sync_url)
        
        engine = engine_from_config(
            {"sqlalchemy.url": sync_url},
            prefix="sqlalchemy.",
            poolclass=pool.NullPool,
        )
        
        logger.info("Creating base tables from SQLAlchemy models...")
        Base.metadata.create_all(engine)
        logger.info("Base tables created/verified successfully")
        engine.dispose()
        
        # Step 2: Run Alembic migrations for incremental changes
        logger.info("Running Alembic migrations...")
        current_version = get_current_alembic_version()
        if current_version:
            logger.info("Database already at migration version %s", current_version)
        
        config = get_alembic_config()
        try:
            command.upgrade(config, "head")
        except ProgrammingError as exc:
            # When create_all() has already created base tables in a fresh DB,
            # the initial Alembic CREATE TABLE statements can fail as duplicates.
            if (
                current_version is None
                and "duplicate" in str(exc).lower()
                and "notifications" in str(exc).lower()
            ):
                logger.warning(
                    "Initial migration conflicts with existing base tables; stamping %s and continuing",
                    INITIAL_NOTIFICATION_REVISION,
                )
                command.stamp(config, INITIAL_NOTIFICATION_REVISION)
                command.upgrade(config, "head")
            else:
                raise
        logger.info("Alembic migrations completed successfully")
        
    except Exception as exc:
        logger.error("Failed to initialize database: %s", exc, exc_info=True)
        raise


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    init_db()
