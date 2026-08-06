import os
import sys
import warnings
from logging.config import fileConfig
from urllib.parse import quote_plus

from alembic import context
from dotenv import load_dotenv
from sqlalchemy import create_engine, pool, text
from sqlalchemy.exc import SAWarning
from sqlmodel import SQLModel

# Project <-> ChatSession have mutual FKs (circular). SQLAlchemy warns when
# it cannot topologically sort them, but the warning is harmless — the actual
# migration operations and autogenerate work correctly.
warnings.filterwarnings(
    "ignore",
    message="Cannot correctly sort tables.*",
    category=SAWarning,
)

env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
load_dotenv(env_path)

config = context.config

# ---------------------------------------------------------------------------
# Database URL resolution
# ---------------------------------------------------------------------------


def _resolve_db_url() -> str:
    """Build the SQLAlchemy database URL from environment variables.

    Prefers ``DB_URL`` when set.  Falls back to constructing the URL from
    individual ``DB_USER``, ``DB_PASSWORD``, ``DB_HOST``, ``DB_PORT``, and
    ``DB_NAME`` variables.  The password is URL-encoded so that special
    characters (``@``, ``#``, ``%``, etc.) don't break the connection string.
    """
    explicit_url = os.getenv("DB_URL")
    if explicit_url:
        return explicit_url

    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_host = os.getenv("DB_HOST")
    db_port = os.getenv("DB_PORT")
    db_name = "canvas_backend"  # TODO: revert — was: os.getenv("DB_NAME")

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
            "Alembic cannot determine the database URL.  "
            "Either set DB_URL or provide all of: DB_USER, DB_PASSWORD, "
            f"DB_HOST, DB_PORT, DB_NAME.  Missing: {', '.join(missing)}"
        )

    encoded_password = quote_plus(db_password)
    return (
        f"postgresql+psycopg2://{db_user}:{encoded_password}"
        f"@{db_host}:{db_port}/{db_name}"
    )


# Keep the URL out of configparser to avoid its %-interpolation choking
# on URL-encoded characters (e.g. %21 in passwords).
_db_url = _resolve_db_url()
_db_schema = "canvas_backend"  # TODO: revert — was: os.getenv("DB_SCHEMA", "canvas_backend")

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# ---------------------------------------------------------------------------
# Import models so that SQLModel.metadata reflects all tables
# ---------------------------------------------------------------------------

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
from app.db import models  # noqa: E402, F401

target_metadata = SQLModel.metadata

# ---------------------------------------------------------------------------
# Autogenerate scope — only touch tables defined in our models
# ---------------------------------------------------------------------------

_CANVAS_TABLES = frozenset(target_metadata.tables.keys())


def _include_object(obj, name, type_, reflected, compare_to):
    """Restrict autogenerate to tables owned by this service.

    The database is shared with enterprise-memory, integration-hub,
    agent-registry, and others.  Without this filter, ``--autogenerate``
    would try to DROP every table it doesn't recognise.
    """
    if type_ == "table":
        return name in _CANVAS_TABLES
    if type_ == "column" and hasattr(obj, "table"):
        return obj.table.name in _CANVAS_TABLES
    if type_ == "index" and hasattr(obj, "table"):
        return obj.table.name in _CANVAS_TABLES
    if type_ == "unique_constraint" and hasattr(obj, "table"):
        return obj.table.name in _CANVAS_TABLES
    if type_ == "foreign_key_constraint" and hasattr(obj, "parent"):
        return obj.parent.name in _CANVAS_TABLES
    return True


# ---------------------------------------------------------------------------
# Custom type rendering for autogenerate (SQLModel AutoString -> sa.String)
# ---------------------------------------------------------------------------

from alembic.autogenerate import renderers  # noqa: E402

try:
    from sqlmodel.sql.sqltypes import AutoString
except ImportError:
    AutoString = None

if AutoString is not None:

    @renderers.dispatch_for(AutoString)
    def render_autostring(type_, autogen_context):
        return "sa.String%s" % autogen_context._repr_type_args(type_)


# ---------------------------------------------------------------------------
# Migration runners
# ---------------------------------------------------------------------------


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (emit SQL without a live connection)."""
    context.configure(
        url=_db_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=_include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode (with a live database connection)."""
    connectable = create_engine(_db_url, poolclass=pool.NullPool)

    with connectable.connect() as connection:
        # Ensure the target schema exists and all migrations run against it
        connection.execute(text(f"CREATE SCHEMA IF NOT EXISTS {_db_schema}"))
        connection.execute(text(f"SET search_path TO {_db_schema}"))
        connection.commit()

        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=_include_object,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
