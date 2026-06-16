"""Loads and hot-reloads callers.yaml. Thread-safe reads."""
from __future__ import annotations

import threading
from pathlib import Path

import yaml
from pydantic import BaseModel

from app.core.config import settings


class CallerConfig(BaseModel):
    prompt_check: bool = True
    doc_check: bool = True
    enabled_categories: list[str] = []
    enforce: bool = True
    enforced_rules: list[str] = []


_lock = threading.RLock()
_configs: dict[str, CallerConfig] = {}


def _load() -> dict[str, CallerConfig]:
    path = Path(settings.callers_config_path)
    raw = yaml.safe_load(path.read_text())
    return {
        caller_id: CallerConfig(**cfg)
        for caller_id, cfg in (raw.get("callers") or {}).items()
    }


def reload() -> None:
    with _lock:
        global _configs
        _configs = _load()


def get(caller_id: str) -> CallerConfig | None:
    with _lock:
        if not _configs:
            reload()
        return _configs.get(caller_id)


def upsert(caller_id: str, cfg: CallerConfig) -> None:
    with _lock:
        _configs[caller_id] = cfg
        _persist()


def all_configs() -> dict[str, CallerConfig]:
    with _lock:
        if not _configs:
            reload()
        return dict(_configs)


def _persist() -> None:
    path = Path(settings.callers_config_path)
    data = {"callers": {k: v.model_dump() for k, v in _configs.items()}}
    path.write_text(yaml.dump(data, default_flow_style=False))
