"""Postgres connection wiring.

Provides a minimal module-level connection for health checks and simple
usage. For production, prefer using a database connection pool and an
ORM (SQLAlchemy) or an async DB driver (asyncpg) depending on async needs.
"""

import logging

from app.core.config import settings

logger = logging.getLogger(__name__)

try:
    import psycopg
except Exception as e:
    logger.error("Failed to import psycopg: %s", e)
    psycopg = None

# Module-level connection and init error
db = None
db_init_error: str | None = None


def get_connection():
    """Return a new psycopg connection using settings.

    This function creates a short-lived connection. Callers that need
    long-lived pooled connections should use a pool/ORM instead.
    """
    if psycopg is None:
        raise ImportError("psycopg is not installed")

    return psycopg.connect(
        host=settings.db_host,
        port=settings.db_port,
        dbname=settings.db_name,
        user=settings.db_user,
        password=settings.db_password,
        sslmode=settings.db_sslmode,
        options=f"-c search_path={settings.db_schema or 'canvas_backend'}",
    )


# Try to initialize a single connection at import time for basic checks
try:
    if psycopg is None:
        raise ImportError("psycopg is not available")

    # Simple connectivity check
    _conn = get_connection()
    _conn.close()
    db = True
    logger.info(
        "Successfully connected to Postgres database %s@%s:%s",
        settings.db_name,
        settings.db_host,
        settings.db_port,
    )
except Exception as e:
    db_init_error = str(e)
    db = None
    logger.error("Failed to initialize Postgres connection: %s", e, exc_info=True)
