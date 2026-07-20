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

audit_db = None
audit_db_init_error: str | None = None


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
    )


def get_audit_connection():
    """Return a new psycopg connection to the audit database (agent_registry)."""
    if psycopg is None:
        raise ImportError("psycopg is not installed")

    return psycopg.connect(
        host=settings.db_host,
        port=settings.db_port,
        dbname=settings.audit_db_name,
        user=settings.audit_db_user,
        password=settings.audit_db_password,
        sslmode=settings.db_sslmode,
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

try:
    if psycopg is None:
        raise ImportError("psycopg is not available")

    logger.info(
        "Agent registry DB: connecting — host=%s port=%s db=%s user=%s",
        settings.db_host,
        settings.db_port,
        settings.audit_db_name,
        settings.audit_db_user,
    )
    _audit_conn = get_audit_connection()
    _audit_conn.close()
    audit_db = True
    logger.info(
        "Agent registry DB: connection established — agent data will be written to db=%s user=%s host=%s:%s",
        settings.audit_db_name,
        settings.audit_db_user,
        settings.db_host,
        settings.db_port,
    )
except Exception as e:
    audit_db_init_error = str(e)
    audit_db = None
    logger.error(
        "Agent registry DB: connection FAILED — db=%s user=%s host=%s:%s. "
        "Check AUDIT_DB_USER and AUDIT_DB_PASSWORD. Error: %s",
        settings.audit_db_name,
        settings.audit_db_user,
        settings.db_host,
        settings.db_port,
        e,
        exc_info=True,
    )
