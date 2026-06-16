from fastapi import APIRouter, Depends, HTTPException

from app.auth.api_key import require_admin
from app.core import caller_config
from app.core.caller_config import CallerConfig

router = APIRouter(prefix="/v1/admin", tags=["admin"])


@router.get("/config", dependencies=[Depends(require_admin)])
def list_configs() -> dict:
    return {k: v.model_dump() for k, v in caller_config.all_configs().items()}


@router.get("/config/{caller_id}", dependencies=[Depends(require_admin)])
def get_config(caller_id: str) -> dict:
    cfg = caller_config.get(caller_id)
    if cfg is None:
        raise HTTPException(status_code=404, detail=f"No config for caller '{caller_id}'.")
    return cfg.model_dump()


@router.put("/config/{caller_id}", dependencies=[Depends(require_admin)])
def update_config(caller_id: str, body: CallerConfig) -> dict:
    caller_config.upsert(caller_id, body)
    return {"updated": caller_id, "config": body.model_dump()}


@router.post("/reload", dependencies=[Depends(require_admin)])
def reload_config() -> dict:
    caller_config.reload()
    return {"reloaded": True}
