import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, check
from app.core import caller_config
from app.guardrails import warmup

logging.basicConfig(level=logging.INFO)

app = FastAPI(
    title="Guardrails Service",
    version="0.1.0",
    description="Shared guardrails for Canvas, IH, and EM.",
    docs_url="/docs",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[],   # internal service — no CORS needed, locked down
    allow_methods=["POST", "GET", "PUT"],
    allow_headers=["X-Guardrails-Key", "X-Admin-Key", "Content-Type"],
)

app.include_router(check.router)
app.include_router(admin.router)


@app.on_event("startup")
async def startup() -> None:
    caller_config.reload()
    await warmup()


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
