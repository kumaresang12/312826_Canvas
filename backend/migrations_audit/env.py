import logging
import os
import sys
from logging.config import fileConfig
from urllib.parse import quote_plus

from alembic import context
from dotenv import load_dotenv
from sqlalchemy import create_engine, pool

logger = logging.getLogger("alembic.env")

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
load_dotenv(env_path)

config = context.config

# ---------------------------------------------------------------------------
# Database URL resolution — reads AUDIT_DB_* env vars
# ---------------------------------------------------------------------------


def _resolve_audit_db_url() -> str:
    """Build the SQLAlchemy URL for the audit / agent-registry database.

    The agent registry DB runs on the same host as the main Canvas DB but
    uses dedicated credentials (AUDIT_DB_USER / AUDIT_DB_PASSWORD) and its
    own database name (AUDIT_DB_NAME, default: agent_registry).

    Resolution order:
    1. AUDIT_DB_URL          — full override, used as-is.
    2. AUDIT_DB_USER + AUDIT_DB_PASSWORD + host/port from DB_HOST/DB_PORT
       + AUDIT_DB_NAME.
    """
    explicit_url = os.getenv("AUDIT_DB_URL")
    if explicit_url:
        logger.info("Audit migration: using AUDIT_DB_URL override")
        return explicit_url

    db_user = os.getenv("AUDIT_DB_USER")
    db_password = os.getenv("AUDIT_DB_PASSWORD")
    db_host = os.getenv("DB_HOST")
    db_port = os.getenv("DB_PORT", "5432")
    db_name = os.getenv("AUDIT_DB_NAME", "agent_registry")

    missing = [
        name
        for name, val in [
            ("AUDIT_DB_USER", db_user),
            ("AUDIT_DB_PASSWORD", db_password),
            ("DB_HOST", db_host),
            ("DB_PORT", db_port),
        ]
        if not val
    ]
    if missing:
        logger.error(
            "Audit migration FAILED — missing env vars: %s. "
            "Check that AUDIT_DB_USER, AUDIT_DB_PASSWORD, DB_HOST and DB_PORT are set.",
            ", ".join(missing),
        )
        raise RuntimeError(
            "Alembic (audit) cannot determine the database URL. "
            "Either set AUDIT_DB_URL or provide AUDIT_DB_USER, AUDIT_DB_PASSWORD "
            "(dedicated agent-registry credentials) plus DB_HOST and DB_PORT. "
            f"Missing: {', '.join(missing)}"
        )

    logger.info(
        "Audit migration: connecting to agent_registry DB — host=%s port=%s db=%s user=%s",
        db_host, db_port, db_name, db_user,
    )
    encoded_password = quote_plus(db_password)
    return (
        f"postgresql+psycopg2://{db_user}:{encoded_password}"
        f"@{db_host}:{db_port}/{db_name}"
    )


_db_url = _resolve_audit_db_url()

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# ---------------------------------------------------------------------------
# Metadata — import from audit_models so autogenerate detects audit tables.
# ---------------------------------------------------------------------------

from app.db.audit_models import audit_metadata  # noqa: E402

target_metadata = audit_metadata

# ---------------------------------------------------------------------------
# Migration runners
# ---------------------------------------------------------------------------


def run_migrations_offline() -> None:
    context.configure(
        url=_db_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    logger.info("Audit migration: establishing connection to agent_registry DB")
    try:
        connectable = create_engine(_db_url, poolclass=pool.NullPool)
        with connectable.connect() as connection:
            logger.info("Audit migration: connection established — running migrations")
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
            )
            with context.begin_transaction():
                context.run_migrations()
            logger.info("Audit migration: completed successfully")
    except Exception as e:
        logger.error(
            "Audit migration FAILED — could not connect to agent_registry DB. "
            "Check AUDIT_DB_USER, AUDIT_DB_PASSWORD and that the user has the correct grants. "
            "Error: %s",
            e,
        )
        raise


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
