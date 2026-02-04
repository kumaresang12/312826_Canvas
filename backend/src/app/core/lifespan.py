from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager


@asynccontextmanager
async def lifespan(_app) -> AsyncGenerator[None, None]:
    # startup logic (DB connections, etc.)
    yield
    # shutdown logic
