"""Database session and connection management."""

from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

from ..config import settings


def _build_runtime_db_config() -> tuple[str, dict]:
    """Build async runtime DB URL/connect_args compatible with asyncpg."""
    database_url = settings.database_url
    connect_args: dict = {}

    parsed = urlsplit(database_url)
    query_params = parse_qs(parsed.query, keep_blank_values=True)

    # asyncpg does not accept sslmode=... as a DSN kwarg; use ssl connect_arg instead.
    ssl_mode = settings.db_sslmode or query_params.pop("sslmode", [None])[0]
    if ssl_mode:
        connect_args["ssl"] = ssl_mode

    if "sslmode" in parsed.query:
        rebuilt_query = urlencode(query_params, doseq=True)
        database_url = urlunsplit(
            (parsed.scheme, parsed.netloc, parsed.path, rebuilt_query, parsed.fragment)
        )

    return database_url, connect_args


runtime_db_url, runtime_connect_args = _build_runtime_db_config()

# Create async engine
engine = create_async_engine(
    runtime_db_url,
    echo=settings.database_echo,
    future=True,
    pool_pre_ping=True,
    connect_args=runtime_connect_args,
)

# Create async session factory
AsyncSessionLocal = sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    future=True,
)


async def get_db() -> AsyncSession:
    """Dependency to get database session."""
    async with AsyncSessionLocal() as session:
        yield session
