"""AgentCore build + execute smoke test (HTTP and/or A2A)."""
from __future__ import annotations

import json
import sys
import time
import urllib.request

import boto3

from app.core.config import settings

BASE = "http://127.0.0.1:8000"
TOKEN = "dev-token"
DEFAULT_MODEL = "gpt-4o-mini"


def http(method: str, path: str, body: dict | None = None) -> dict:
    data = None if body is None else json.dumps(body).encode("utf-8")
    r = urllib.request.Request(
        BASE + path,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(r, timeout=180) as resp:
        return json.loads(resp.read().decode("utf-8"))


def smoke(protocol: str, model: str = DEFAULT_MODEL) -> None:
    region = settings.aws_region or "us-east-1"
    kw = {
        "aws_access_key_id": settings.aws_access_key_id,
        "aws_secret_access_key": settings.aws_secret_access_key,
    }
    cb = boto3.client("codebuild", region_name=region, **kw)

    print(f"=== protocol={protocol} model={model} ===")
    created = http(
        "POST",
        "/v1/agents/build",
        {
            "name": f"AgentCore {protocol.upper()} Smoke",
            "model": model,
            "protocol": protocol,
            "runtime": "bedrock_agentcore",
            "instructions": "Be short.",
            "test_query": "Hello",
            "tools": [],
            "knowledge_files_metadata": [],
        },
    )
    agent_id = created["agent_id"]
    print("created", agent_id, created.get("status"))

    for i in range(240):
        time.sleep(5)
        agent = http("GET", f"/v1/agents/{agent_id}")
        status = agent.get("status")
        print(
            f"poll[{i}] status={status} build_id={agent.get('build_id')} "
            f"deploy={agent.get('deploy_url')}"
        )
        err = agent.get("build_error")
        if err:
            print("build_error:", err[:2000])
            if "log-events/" in err:
                stream = err.split("log-events/")[-1].split()[0]
                build_id = f"{settings.codebuild_project_name}:{stream}"
                try:
                    b = cb.batch_get_builds(ids=[build_id])["builds"][0]
                    for p in b.get("phases") or []:
                        if p.get("phaseStatus") in ("FAILED", "FAULT", "TIMED_OUT"):
                            ctx = p.get("contexts") or []
                            msg = str(ctx[0].get("message", ""))[:1500] if ctx else ""
                            print(f"FAIL_PHASE {p.get('phaseType')}: {msg}")
                except Exception as e:
                    print("cb_details:", type(e).__name__, str(e)[:300])
        if status in {"PREPARED", "FAILED", "READY", "ERROR"}:
            rc = agent.get("runtime_config") or {}
            print("runtime:", rc.get("runtime"))
            print("protocol:", rc.get("protocol") or agent.get("protocol"))
            arn = (rc.get("agentcore_config") or {}).get("agent_runtime_arn")
            print("agentcore_arn:", arn)
            if protocol == "a2a":
                print("a2a_config:", bool(rc.get("a2a_config")))
            if status == "PREPARED":
                try:
                    result = http(
                        "POST",
                        f"/v1/agents/{agent_id}/execute",
                        {"message": "Say hello in one short sentence."},
                    )
                    print("execute_status:", result.get("status"))
                    out = result.get("output") or result.get("error") or ""
                    print("execute_output:", str(out)[:800])
                except Exception as e:
                    print("execute_error:", type(e).__name__, str(e)[:500])
            break
    print(f"DONE protocol={protocol}")


def main() -> None:
    args = [a for a in sys.argv[1:] if a]
    protocols = args or ["a2a"]
    models = http("GET", "/v1/agents/models")
    model = models.get("default") or DEFAULT_MODEL
    print("models_source:", models.get("source"), "default:", model)
    for protocol in protocols:
        if protocol not in {"http", "a2a"}:
            raise SystemExit(f"unsupported protocol: {protocol}")
        smoke(protocol, model=model)


if __name__ == "__main__":
    main()
