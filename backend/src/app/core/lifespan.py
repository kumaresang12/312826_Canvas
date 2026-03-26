from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any


@asynccontextmanager
async def lifespan(_app: Any) -> AsyncGenerator[None, None]:
    # startup logic (DB connections, etc.)
    yield
    # shutdown logic
