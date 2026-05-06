from __future__ import annotations
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, validator
import json
import uuid


class AgentModel(BaseModel):
    name: Optional[str] = ""
    model: Optional[str] = ""
    type: Optional[str] = ""

class LayoutModel(BaseModel):
    rowIndex: Optional[int] = 0

class StepModel(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    phaseId: Optional[str] = None
    parentStepId: Optional[str] = None
    order: Optional[int] = 0
    stepIndex: Optional[int] = None
    phaseTitle: Optional[str] = None
    phaseDescription: Optional[str] = None
    subPhaseDescription: Optional[str] = None
    stepNo: Optional[str] = None
    step_id: Optional[str] = None
    stepName: Optional[str] = None
    step_full_name: Optional[str] = None
    stepDescription: Optional[str] = None
    stepPre_Required: Optional[Any] = Field(None, alias="stepPre-Requisite")
    count: Optional[int] = None
    status: Optional[str] = ""
    stepType: Optional[str] = "independent"
    layout: LayoutModel = Field(default_factory=LayoutModel)
    agent: AgentModel = Field(default_factory=AgentModel)
    users: List[Dict[str, Any]] = Field(default_factory=list)
    documents: List[Dict[str, Any]] = Field(default_factory=list)
    agent_matches: Optional[str] = ""
    phase: Optional[Dict[str, Any]] = Field(default_factory=dict)

    class Config:
        allow_population_by_field_name = True

    @validator("agent_matches", pre=True, always=True)
    def normalize_agent_matches(cls, v):
        # If provided as list/dict, store as JSON string of first match
        if v is None:
            return ""
        if isinstance(v, str):
            return v
        try:
            if isinstance(v, list) and len(v) > 0:
                return json.dumps(v[0], ensure_ascii=False)
            if isinstance(v, dict):
                return json.dumps(v, ensure_ascii=False)
        except Exception:
            pass
        # fallback stringify
        try:
            return json.dumps(v, ensure_ascii=False)
        except Exception:
            return str(v)


def normalize_step_dict(step_obj: Dict[str, Any]) -> Dict[str, Any]:
    """Validate/normalize a step dict through Pydantic and return a cleaned dict."""
    try:
        sm = StepModel(**step_obj)
        return sm.dict(by_alias=True)
    except Exception:
        # On validation errors, return original but ensure id exists
        out = dict(step_obj or {})
        out.setdefault("id", str(uuid.uuid4()))
        # try to ensure agent_matches is string
        am = out.get("agent_matches")
        if isinstance(am, (list, dict)):
            try:
                out["agent_matches"] = json.dumps(am[0] if isinstance(am, list) and am else am, ensure_ascii=False)
            except Exception:
                out["agent_matches"] = str(am)
        return out
