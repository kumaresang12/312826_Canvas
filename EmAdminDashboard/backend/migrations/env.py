import os
import sys
from logging.config import fileConfig
from urllib.parse import quote_plus

from alembic import context
from dotenv import load_dotenv
from sqlalchemy import create_engine, pool
from sqlmodel import SQLModel

env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
load_dotenv(env_path)

config = context.config


def _resolve_db_url() -> str:
    """Build the SQLAlchemy database URL from environment variables.

    Prefers ``DB_URL`` when set. Falls back to ``DB_USER``, ``DB_PASSWORD``,
    ``DB_HOST``, ``DB_PORT``, and ``DB_NAME``. Uses the psycopg v3 driver
    (``postgresql+psycopg://``), matching ``app.db.engine``.
    """
    explicit_url = os.getenv("DB_URL")
    if explicit_url:
        # Normalize legacy psycopg2 URLs to psycopg v3 (single driver for app + Alembic).
        if explicit_url.startswith("postgresql+psycopg2://"):
            explicit_url = explicit_url.replace(
                "postgresql+psycopg2://", "postgresql+psycopg://", 1
            )
        return explicit_url

    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_host = os.getenv("DB_HOST")
    db_port = os.getenv("DB_PORT")
    db_name = os.getenv("DB_NAME")

    missing = [
        name
        for name, val in [
            ("DB_USER", db_user),
            ("DB_PASSWORD", db_password),
            ("DB_HOST", db_host),
            ("DB_PORT", db_port),
            ("DB_NAME", db_name),
        ]
        if not val
    ]
    if missing:
        raise RuntimeError(
            "Alembic cannot determine the database URL. "
            "Either set DB_URL or provide all of: DB_USER, DB_PASSWORD, "
            f"DB_HOST, DB_PORT, DB_NAME. Missing: {', '.join(missing)}"
        )

    encoded_password = quote_plus(db_password)
    return (
        f"postgresql+psycopg://{db_user}:{encoded_password}"
        f"@{db_host}:{db_port}/{db_name}"
    )


_db_url = _resolve_db_url()

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
from app.db import models  # noqa: E402, F401

target_metadata = SQLModel.metadata

from alembic.autogenerate import renderers  # noqa: E402

try:
    from sqlmodel.sql.sqltypes import AutoString
except ImportError:
    AutoString = None

if AutoString is not None:

    @renderers.dispatch_for(AutoString)
    def render_autostring(type_, autogen_context):
        return "sa.String%s" % autogen_context._repr_type_args(type_)


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (emit SQL without a live connection)."""
    context.configure(
        url=_db_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode (with a live database connection)."""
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
