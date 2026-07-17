import os
import sys
from logging.config import fileConfig
from urllib.parse import quote_plus

from alembic import context
from dotenv import load_dotenv
from sqlalchemy import create_engine, pool

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
load_dotenv(env_path)

config = context.config

# ---------------------------------------------------------------------------
# Database URL resolution — reads AUDIT_DB_* env vars
# ---------------------------------------------------------------------------


def _resolve_audit_db_url() -> str:
    """Build the SQLAlchemy URL for the audit database.

    The audit DB shares host/port/user/password with the main Canvas DB.
    Only the database name differs — controlled by AUDIT_DB_NAME (default: agent_registry).

    Prefers AUDIT_DB_URL when set for full override. Otherwise reads DB_USER,
    DB_PASSWORD, DB_HOST, DB_PORT from the standard Canvas .env and appends
    AUDIT_DB_NAME (defaulting to agent_registry).
    """
    explicit_url = os.getenv("AUDIT_DB_URL")
    if explicit_url:
        return explicit_url

    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_host = os.getenv("DB_HOST")
    db_port = os.getenv("DB_PORT", "5432")
    db_name = os.getenv("AUDIT_DB_NAME", "agent_registry")

    missing = [
        name
        for name, val in [
            ("DB_USER", db_user),
            ("DB_PASSWORD", db_password),
            ("DB_HOST", db_host),
            ("DB_PORT", db_port),
        ]
        if not val
    ]
    if missing:
        raise RuntimeError(
            "Alembic (audit) cannot determine the database URL. "
            "Either set AUDIT_DB_URL or provide DB_USER, DB_PASSWORD, DB_HOST, DB_PORT "
            "(same credentials as the main Canvas DB). "
            f"Missing: {', '.join(missing)}"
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
    connectable = create_engine(_db_url, poolclass=pool.NullPool)

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
