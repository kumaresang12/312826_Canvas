from contextlib import asynccontextmanager


@asynccontextmanager
async def lifespan(_app) -> None:
    # startup logic (DB connections, etc.)
    yield
    # shutdown logic
