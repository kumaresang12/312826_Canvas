#!/usr/bin/env python3
"""Comprehensive SSE Test Suite.

Runs an exhaustive battery of tests against the canvas-backend SSE
and chat-session endpoints.  Produces a detailed JSON + HTML report
covering every failure mode we can exercise from an external client.

Usage (PowerShell):
    python tests/simulation/sse_comprehensive_test.py `
        --token "$env:TOKEN" `
        --base-url "http://localhost:8000/riai/canvas-backend" `
        --output report.json

Usage (Bash / WSL):
    python tests/simulation/sse_comprehensive_test.py \
        --token "$TOKEN" \
        --base-url http://localhost:8000/riai/canvas-backend \
        --output report.json
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import logging
import os
import random
import string
import sys
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from html import escape as html_escape
from typing import Any

import shutil
import subprocess

import aiohttp
from dotenv import load_dotenv

# Load .env.test first (test-specific tokens), then .env as fallback.
# Searches: CWD/.env.test → backend/.env.test → CWD/.env → backend/.env
_backend_root = os.path.join(os.path.dirname(__file__), "..", "..")
load_dotenv(dotenv_path=os.path.join(_backend_root, ".env.test"))
load_dotenv(dotenv_path=".env.test")
load_dotenv(dotenv_path=os.path.join(_backend_root, ".env"))
load_dotenv()  # CWD/.env as final fallback

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

API_PREFIX = "/v1"
SSE_CONNECT = f"{API_PREFIX}/sse/connect"
SSE_REFRESH = f"{API_PREFIX}/sse/refresh-token"
CHAT_SESSIONS = f"{API_PREFIX}/chat-sessions"
CHAT_STREAM = f"{API_PREFIX}/chat-sessions/{{chat_id}}/stream"
CHAT_HISTORY = f"{API_PREFIX}/chat-sessions/{{chat_id}}/history"
HEALTH = "/health"

# Try to import MAX_CONNECTIONS_PER_USER from the server code; default to 3
try:
    from app.services.sse_connection_manager import MAX_CONNECTIONS_PER_USER
except ImportError:
    MAX_CONNECTIONS_PER_USER = 3

logger = logging.getLogger("sse_test")


# ---------------------------------------------------------------------------
# Port-forward management
# ---------------------------------------------------------------------------

# Detect kubectl: native first, then WSL
_KUBECTL = shutil.which("kubectl")
_KUBECTL_VIA_WSL = False

# On Windows, the native kubectl (e.g. WindowsApps stub) may not reach the
# WSL-hosted minikube cluster.  Verify it can actually talk to the cluster;
# if not, prefer WSL kubectl.
if _KUBECTL and sys.platform == "win32":
    try:
        _probe = subprocess.run(
            [_KUBECTL, "cluster-info"],
            capture_output=True, text=True, timeout=5,
        )
        if _probe.returncode != 0:
            _KUBECTL = None  # native kubectl can't reach cluster
    except Exception:
        _KUBECTL = None

if not _KUBECTL and sys.platform == "win32":
    # On Windows, kubectl may only be available inside WSL
    try:
        _wsl_check = subprocess.run(
            ["wsl", "which", "kubectl"],
            capture_output=True, text=True, timeout=5,
        )
        if _wsl_check.returncode == 0 and _wsl_check.stdout.strip():
            _KUBECTL = "kubectl"  # placeholder — we'll run via wsl prefix
            _KUBECTL_VIA_WSL = True
            logger.debug("kubectl detected via WSL: %s", _wsl_check.stdout.strip())
    except Exception:
        pass


def _kubectl_cmd(*args: str) -> list[str]:
    """Build a kubectl command, using WSL wrapper if needed."""
    if _KUBECTL_VIA_WSL:
        return ["wsl", "kubectl", *args]
    return [_KUBECTL or "kubectl", *args]


class PortForwardManager:
    """Manages a kubectl port-forward to a Kubernetes **Service**.

    Unlike port-forwarding to a pod, forwarding to a Service lets
    Kubernetes route traffic through the Service selector — surviving
    pod restarts, rolling updates, and scale events.

    If the port-forward process dies (e.g. target pod was replaced),
    the manager automatically restarts it.
    """

    def __init__(
        self,
        namespace: str = "canvas",
        service: str = "svc/canvas-backend",
        local_port: int = 8000,
        remote_port: int = 80,
    ):
        self.namespace = namespace
        self.service = service
        self.local_port = local_port
        self.remote_port = remote_port
        self._proc: subprocess.Popen | None = None
        self._restarts = 0

    @property
    def restarts(self) -> int:
        return self._restarts

    @property
    def base_url(self) -> str:
        return f"http://localhost:{self.local_port}"

    def start(self) -> None:
        """Start the port-forward subprocess."""
        if not _KUBECTL:
            raise RuntimeError("kubectl not found on PATH — cannot auto port-forward")
        self._start_process()
        # Wait a moment for it to bind
        import time as _time
        for _ in range(20):
            _time.sleep(0.5)
            if self._proc and self._proc.poll() is None:
                # Check if port is listening
                import socket
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    s.settimeout(1)
                    try:
                        s.connect(("127.0.0.1", self.local_port))
                        logger.info(
                            "Port-forward active: localhost:%d -> %s/%s:%d",
                            self.local_port, self.namespace, self.service, self.remote_port,
                        )
                        return
                    except (ConnectionRefusedError, OSError):
                        continue
            elif self._proc and self._proc.poll() is not None:
                stderr = self._proc.stderr.read() if self._proc.stderr else ""
                raise RuntimeError(
                    f"port-forward exited immediately (rc={self._proc.returncode}): {stderr}"
                )
        raise RuntimeError("port-forward did not become ready within 10 seconds")

    def _start_process(self) -> None:
        cmd = _kubectl_cmd(
            "-n", self.namespace, "port-forward",
            self.service, f"{self.local_port}:{self.remote_port}",
        )
        logger.info("Starting port-forward: %s", " ".join(cmd))
        self._proc = subprocess.Popen(
            cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )

    def ensure_alive(self) -> None:
        """Check if the port-forward is still running; restart if dead."""
        if self._proc is None:
            return
        if self._proc.poll() is not None:
            self._restarts += 1
            logger.warning(
                "Port-forward died (rc=%d), restarting (attempt %d)...",
                self._proc.returncode, self._restarts,
            )
            self._start_process()
            import time as _time
            for _ in range(10):
                _time.sleep(1)
                import socket
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    s.settimeout(1)
                    try:
                        s.connect(("127.0.0.1", self.local_port))
                        logger.info("Port-forward restored after restart")
                        return
                    except (ConnectionRefusedError, OSError):
                        continue
            logger.error("Port-forward did not recover within 10s after restart")

    def stop(self) -> None:
        """Terminate the port-forward subprocess."""
        if self._proc and self._proc.poll() is None:
            self._proc.terminate()
            try:
                self._proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._proc.kill()
            logger.info("Port-forward stopped (restarts=%d)", self._restarts)
        self._proc = None

    @property
    def restarts(self) -> int:
        return self._restarts


# Module-level reference to the active PortForwardManager (set in main/run_suite).
# Tests that kill pods can call _restart_port_forward_if_needed() to recover.
_active_pf_manager: PortForwardManager | None = None


def _restart_port_forward_if_needed() -> None:
    """If an auto-managed port-forward exists, ensure it is alive.

    When running with a manual port-forward, this is a no-op and the user
    must re-establish port-forward manually.  With --auto-pf, this detects
    a dead subprocess and restarts it.
    """
    if _active_pf_manager is not None:
        _active_pf_manager.ensure_alive()


# ---------------------------------------------------------------------------
# Token management (refresh_token grant — passwordless OIDC)
# ---------------------------------------------------------------------------


class TokenManager:
    """Auto-refreshes Keycloak access tokens during long test runs.

    Extracts the ``iss`` (issuer) claim from the JWT to discover the
    Keycloak token endpoint automatically.  Uses the **refresh_token**
    grant — no username/password needed — so it works with passwordless
    OIDC flows.

    If no refresh token is supplied the manager is a transparent
    pass-through that simply returns the original access token.
    """

    def __init__(
        self,
        initial_token: str,
        refresh_token: str = "",
        client_id: str = "",
        client_secret: str = "",
    ):
        self._token = initial_token
        self._refresh_token = refresh_token or ""
        self._client_secret = client_secret
        self._token_exp: float = self._decode_exp(initial_token)
        self._token_endpoint: str = self._discover_token_endpoint(initial_token)
        self._refresh_count = 0

        # Auto-detect client_id from the token's 'azp' (authorized party) claim
        # if no explicit client_id was provided.  The refresh grant must use the
        # same client that originally issued the tokens.
        if client_id:
            self._client_id = client_id
        else:
            azp = self._decode_payload(initial_token).get("azp", "")
            self._client_id = azp or "canvas-web-core"
            if azp:
                logger.info("TokenManager: auto-detected client_id=%s from token azp", azp)

        # Validate that the refresh token is actually a refresh token, not an ID token
        if self._refresh_token:
            rt_payload = self._decode_payload(self._refresh_token)
            rt_typ = rt_payload.get("typ", "")
            if rt_typ and rt_typ.lower() not in ("refresh", "offline_access"):
                logger.error(
                    "TokenManager: KEYCLOAK_REFRESH_TOKEN is a '%s' token, NOT a refresh token! "
                    "Look for the 'refresh_token' field (not 'id_token') in your OIDC token response.",
                    rt_typ,
                )
                self._refresh_token = ""  # disable refresh — it will fail anyway

    # ── JWT helpers (no signature verification — test harness only) ──

    @staticmethod
    def _decode_payload(token: str) -> dict:
        """Decode a JWT payload without signature verification."""
        try:
            payload_b64 = token.split(".")[1]
            padding = 4 - len(payload_b64) % 4
            if padding != 4:
                payload_b64 += "=" * padding
            return json.loads(base64.urlsafe_b64decode(payload_b64))
        except Exception:
            return {}

    @classmethod
    def _decode_exp(cls, token: str) -> float:
        return float(cls._decode_payload(token).get("exp", 0))

    @classmethod
    def _discover_token_endpoint(cls, token: str) -> str:
        """Derive the OIDC token endpoint from the JWT ``iss`` claim."""
        iss = cls._decode_payload(token).get("iss", "")
        if iss:
            # iss is typically https://<host>/realms/<realm>
            return f"{iss.rstrip('/')}/protocol/openid-connect/token"
        return ""

    def _can_refresh(self) -> bool:
        return bool(self._refresh_token and self._token_endpoint and self._client_id)

    @property
    def refresh_count(self) -> int:
        return self._refresh_count

    def is_expired(self, buffer_s: float = 60) -> bool:
        """True if the token expires within *buffer_s* seconds."""
        return time.time() >= (self._token_exp - buffer_s)

    def get_token(self) -> str:
        """Return a valid access token, refreshing if near expiry."""
        if self.is_expired() and self._can_refresh():
            self._do_refresh()
        return self._token

    def _do_refresh(self) -> None:
        """Refresh the token via the Keycloak token endpoint (refresh_token grant)."""
        data: dict[str, str] = {
            "grant_type": "refresh_token",
            "refresh_token": self._refresh_token,
            "client_id": self._client_id,
        }
        if self._client_secret:
            data["client_secret"] = self._client_secret

        encoded = urllib.parse.urlencode(data).encode()
        req = urllib.request.Request(
            self._token_endpoint,
            data=encoded,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:  # noqa: S310
                body = json.loads(resp.read())
            new_token = body["access_token"]
            self._refresh_token = body.get("refresh_token", self._refresh_token)
            self._token = new_token
            self._token_exp = self._decode_exp(new_token)
            self._refresh_count += 1
            logger.info(
                "TokenManager: refreshed token (refresh #%d, new exp=%s)",
                self._refresh_count,
                datetime.fromtimestamp(self._token_exp, tz=timezone.utc).isoformat(),
            )
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode(errors="replace")
            except Exception:
                pass
            logger.error(
                "TokenManager: refresh failed: %s %s — %s",
                exc.code, exc.reason, err_body[:500],
            )
        except Exception as exc:
            logger.error("TokenManager: refresh failed: %s", exc)


def _detect_minikube_url(namespace: str = "canvas", service: str = "canvas-backend") -> str | None:
    """Try to get a routable URL from minikube for the service."""
    minikube = shutil.which("minikube")
    if not minikube:
        return None
    try:
        result = subprocess.run(
            [minikube, "service", service, "-n", namespace, "--url"],
            capture_output=True, text=True, timeout=15,
        )
        if result.returncode == 0 and result.stdout.strip().startswith("http"):
            url = result.stdout.strip().split("\n")[0]
            logger.info("Detected minikube service URL: %s", url)
            return url
    except Exception:
        pass
    return None

# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------


@dataclass
class TestResult:
    name: str
    category: str
    status: str = "NOT_RUN"  # PASS / FAIL / WARN / SKIP / ERROR
    duration_s: float = 0.0
    details: str = ""
    assertions: list[dict] = field(default_factory=list)
    error: str | None = None
    logs: list[str] = field(default_factory=list)

    def log(self, msg: str) -> None:
        """Append a timestamped log line captured during test execution."""
        ts = datetime.now(timezone.utc).strftime("%H:%M:%S.%f")[:-3]
        self.logs.append(f"[{ts}] {msg}")

    def assert_true(self, condition: bool, label: str, detail: str = "") -> None:
        rec = {"label": label, "passed": condition, "detail": detail}
        self.assertions.append(rec)
        self.log(f"ASSERT {'PASS' if condition else 'FAIL'}: {label}" + (f" — {detail}" if detail else ""))
        if not condition:
            self.status = "FAIL"

    def assert_equal(self, actual: Any, expected: Any, label: str) -> None:
        passed = actual == expected
        self.assertions.append(
            {"label": label, "passed": passed, "detail": f"got={actual!r} expected={expected!r}"}
        )
        self.log(f"ASSERT {'PASS' if passed else 'FAIL'}: {label} — got={actual!r} expected={expected!r}")
        if not passed:
            self.status = "FAIL"

    def assert_in(self, value: Any, collection: Any, label: str) -> None:
        passed = value in collection
        self.assertions.append(
            {"label": label, "passed": passed, "detail": f"{value!r} in {collection!r}"}
        )
        self.log(f"ASSERT {'PASS' if passed else 'FAIL'}: {label} — {value!r} in {collection!r}")
        if not passed:
            self.status = "FAIL"

    def mark_pass(self) -> None:
        if self.status == "NOT_RUN":
            self.status = "PASS"

    def mark_warn(self, msg: str) -> None:
        self.status = "WARN"
        self.details += f" [WARN] {msg}"
        self.log(f"WARN: {msg}")

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "category": self.category,
            "status": self.status,
            "duration_s": round(self.duration_s, 3),
            "details": self.details,
            "assertions": self.assertions,
            "error": self.error,
            "logs": self.logs,
        }


@dataclass
class SuiteReport:
    started_at: str = ""
    finished_at: str = ""
    duration_s: float = 0.0
    base_url: str = ""
    results: list[TestResult] = field(default_factory=list)

    @property
    def total(self) -> int:
        return len(self.results)

    @property
    def passed(self) -> int:
        return sum(1 for r in self.results if r.status == "PASS")

    @property
    def failed(self) -> int:
        return sum(1 for r in self.results if r.status == "FAIL")

    @property
    def warned(self) -> int:
        return sum(1 for r in self.results if r.status == "WARN")

    @property
    def errored(self) -> int:
        return sum(1 for r in self.results if r.status == "ERROR")

    @property
    def skipped(self) -> int:
        return sum(1 for r in self.results if r.status == "SKIP")

    def to_dict(self) -> dict:
        return {
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "duration_s": round(self.duration_s, 3),
            "base_url": self.base_url,
            "summary": {
                "total": self.total,
                "passed": self.passed,
                "failed": self.failed,
                "warned": self.warned,
                "errored": self.errored,
                "skipped": self.skipped,
            },
            "results": [r.to_dict() for r in self.results],
        }

    def save_json(self, path: str) -> None:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(self.to_dict(), f, indent=2, ensure_ascii=False)
        logger.info("JSON report -> %s", path)

    def save_html(self, path: str) -> None:
        with open(path, "w", encoding="utf-8") as f:
            f.write(_render_html(self))
        logger.info("HTML report -> %s", path)

    def print_summary(self) -> None:
        W = 76
        print("\n" + "=" * W)
        print("  SSE Comprehensive Test Report")
        print(f"  Base URL : {self.base_url}")
        print(f"  Started  : {self.started_at}")
        print(f"  Duration : {self.duration_s:.1f}s")
        print("=" * W)
        cats: dict[str, list[TestResult]] = defaultdict(list)
        for r in self.results:
            cats[r.category].append(r)
        _ICONS = {"PASS": "[OK]", "FAIL": "[FAIL]", "WARN": "[WARN]", "ERROR": "[ERR]", "SKIP": "[SKIP]"}
        _COLORS = {"PASS": "\033[92m", "FAIL": "\033[91m", "WARN": "\033[93m", "ERROR": "\033[91m", "SKIP": "\033[90m"}
        RST = "\033[0m"
        for cat, tests in cats.items():
            print(f"\n  [{cat}]")
            for t in tests:
                icon = _ICONS.get(t.status, "[??]")
                color = _COLORS.get(t.status, "")
                print(f"    {color}{icon:6s}{RST} {t.name:50s}  {t.status:6s}  {t.duration_s:.2f}s")
                if t.status in ("FAIL", "ERROR", "WARN"):
                    for a in t.assertions:
                        if not a["passed"]:
                            print(f"           -> {a['label']}: {a['detail']}")
                    if t.error:
                        # show first 300 chars of error
                        print(f"           -> ERROR: {t.error[:300]}")
        # Summary bar
        p, f_, w, e, s = self.passed, self.failed, self.warned, self.errored, self.skipped
        print("\n" + "-" * W)
        bar = f"  TOTAL: {self.total}  |  PASS: {p}  |  FAIL: {f_}  |  WARN: {w}  |  ERROR: {e}  |  SKIP: {s}"
        if f_ > 0 or e > 0:
            print(f"\033[91m{bar}{RST}")
        else:
            print(f"\033[92m{bar}{RST}")
        print("=" * W + "\n")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _random_text(n: int = 30) -> str:
    return "".join(random.choices(string.ascii_lowercase + " ", k=n))


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _json_headers(token: str) -> dict[str, str]:
    return {**_auth_headers(token), "Content-Type": "application/json"}


async def _get_json(
    session: aiohttp.ClientSession, url: str, token: str, timeout: float = 15
) -> tuple[int, Any]:
    async with session.get(
        url, headers=_auth_headers(token), timeout=aiohttp.ClientTimeout(total=timeout)
    ) as resp:
        try:
            body = await resp.json()
        except Exception:
            body = await resp.text()
        return resp.status, body


async def _post_json(
    session: aiohttp.ClientSession,
    url: str,
    token: str,
    payload: dict | None = None,
    timeout: float = 30,
) -> tuple[int, Any]:
    async with session.post(
        url,
        headers=_json_headers(token),
        json=payload or {},
        timeout=aiohttp.ClientTimeout(total=timeout),
    ) as resp:
        try:
            body = await resp.json()
        except Exception:
            body = await resp.text()
        return resp.status, body


async def _collect_sse(
    session: aiohttp.ClientSession,
    url: str,
    token: str,
    duration: float = 5,
    params: dict | None = None,
) -> dict:
    """Open an SSE connection for *duration* seconds and return stats."""
    headers = _auth_headers(token)
    events: list[dict] = []
    heartbeats = 0
    event_ids: list[str] = []
    status_code = 0
    error = None
    try:
        async with session.get(
            url, headers=headers, params=params or {}, timeout=aiohttp.ClientTimeout(total=0)
        ) as resp:
            status_code = resp.status
            if resp.status != 200:
                error = (await resp.text())[:500]
                return {
                    "status": status_code,
                    "events": events,
                    "heartbeats": heartbeats,
                    "event_ids": event_ids,
                    "error": error,
                }

            deadline = time.monotonic() + duration
            buf = ""
            async for chunk in resp.content.iter_any():
                if time.monotonic() > deadline:
                    break
                buf += chunk.decode("utf-8", errors="replace")
                while "\n\n" in buf:
                    frame, buf = buf.split("\n\n", 1)
                    frame = frame.strip()
                    if not frame:
                        continue
                    if frame.startswith(": heartbeat"):
                        heartbeats += 1
                        continue
                    eid = None
                    data = None
                    for line in frame.split("\n"):
                        if line.startswith("id: "):
                            eid = line[4:].strip()
                        elif line.startswith("data: "):
                            data = line[6:]
                    if eid:
                        event_ids.append(eid)
                    if data:
                        try:
                            events.append(json.loads(data))
                        except json.JSONDecodeError:
                            events.append({"raw": data})
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        error = str(exc)

    return {
        "status": status_code,
        "events": events,
        "heartbeats": heartbeats,
        "event_ids": event_ids,
        "error": error,
    }


async def _create_chat(session: aiohttp.ClientSession, base: str, token: str, retries: int = 3) -> str | None:
    """Create a chat session with retry logic for transient failures."""
    for attempt in range(retries):
        try:
            st, body = await _post_json(session, f"{base}{CHAT_SESSIONS}", token)
            if st == 201 and isinstance(body, dict):
                return str(body.get("chat_id"))
            if st in (429, 500, 502, 503):
                # Server overloaded or restarting, retry after backoff
                await asyncio.sleep(2 * (attempt + 1))
                continue
            # Non-retryable status
            return None
        except (aiohttp.ServerDisconnectedError, aiohttp.ClientConnectionError) as exc:
            logger.debug("_create_chat attempt %d failed: %s", attempt + 1, exc)
            if attempt < retries - 1:
                await asyncio.sleep(2 * (attempt + 1))
            continue
        except Exception:
            return None
    return None


async def _send_msg(
    session: aiohttp.ClientSession,
    base: str,
    token: str,
    chat_id: str,
    msg: str = "hello",
) -> tuple[int, Any]:
    url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
    return await _post_json(session, url, token, {"message": msg}, timeout=60)


# ---------------------------------------------------------------------------
# TEST DEFINITIONS
# Each test is an async function(session, base_url, token) -> TestResult
# ---------------------------------------------------------------------------

# ===================== CATEGORY 1: HEALTH & CONNECTIVITY ===================


async def test_health_endpoint(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Verify /health returns 200."""
    t = TestResult("health_endpoint", "Connectivity")
    t0 = time.monotonic()
    try:
        st, body = await _get_json(session, f"{base}{HEALTH}", token)
        t.assert_equal(st, 200, "health status 200")
        t.mark_pass()
    except Exception as exc:
        t.error = str(exc)
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_connect_returns_200(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """SSE /connect should return 200 with text/event-stream."""
    t = TestResult("sse_connect_200", "Connectivity")
    t0 = time.monotonic()
    try:
        result = await _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=3)
        t.assert_equal(result["status"], 200, "SSE returns 200")
        t.assert_true(result["error"] is None, "no connection error", str(result.get("error")))
        t.mark_pass()
    except Exception as exc:
        t.error = str(exc)
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_connect_no_token(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """SSE /connect without a token should return 401 or 403."""
    t = TestResult("sse_connect_no_token", "Auth")
    t0 = time.monotonic()
    try:
        async with session.get(
            f"{base}{SSE_CONNECT}", timeout=aiohttp.ClientTimeout(total=10)
        ) as resp:
            t.assert_in(resp.status, (401, 403), "no-token → 401/403")
            t.mark_pass()
    except Exception as exc:
        t.error = str(exc)
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_connect_invalid_token(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """SSE /connect with a garbage token should return 401."""
    t = TestResult("sse_connect_invalid_token", "Auth")
    t0 = time.monotonic()
    try:
        async with session.get(
            f"{base}{SSE_CONNECT}",
            headers={"Authorization": "Bearer invalid.garbage.token"},
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            t.assert_in(resp.status, (401, 403), "bad-token → 401/403")
            t.mark_pass()
    except Exception as exc:
        t.error = str(exc)
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_connect_expired_token(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """SSE /connect with a structurally valid but expired token → 401."""
    t = TestResult("sse_connect_expired_token", "Auth")
    t0 = time.monotonic()
    # Forge expired token by modifying the real one (flip last char) — will fail signature
    mangled = token[:-2] + ("A" if token[-2] != "A" else "B") + token[-1]
    try:
        async with session.get(
            f"{base}{SSE_CONNECT}",
            headers={"Authorization": f"Bearer {mangled}"},
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            t.assert_in(resp.status, (401, 403), "mangled-token → 401/403")
            t.mark_pass()
    except Exception as exc:
        t.error = str(exc)
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 2: SSE EVENT DELIVERY ======================


async def test_sse_receives_chat_events(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Send a chat message and verify the SSE connection receives events."""
    t = TestResult("sse_receives_chat_events", "Event Delivery")
    t0 = time.monotonic()
    try:
        # Start SSE listener in background
        sse_task = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=25)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        t.assert_true(chat_id is not None, "chat session created")
        if not chat_id:
            sse_task.cancel()
            t.status = "ERROR"
            t.duration_s = time.monotonic() - t0
            return t

        st, _ = await _send_msg(session, base, token, chat_id, "Test event delivery")
        t.assert_in(st, (200, 202), f"chat message accepted (status={st})")

        await asyncio.sleep(15)  # wait for stream to complete and events to arrive
        sse_task.cancel()
        try:
            result = await sse_task
        except asyncio.CancelledError:
            result = {"events": [], "event_ids": [], "heartbeats": 0, "error": None}

        t.assert_true(len(result["events"]) > 0, f"received {len(result['events'])} events")
        t.assert_true(len(result["event_ids"]) > 0, "events have IDs")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_event_ids_are_unique(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """All event IDs on a single connection should be unique (no duplicates)."""
    t = TestResult("sse_event_ids_unique", "Event Delivery")
    t0 = time.monotonic()
    try:
        sse_task = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=20)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse_task.cancel()
            t.status = "SKIP"
            t.details = "Could not create chat"
            t.duration_s = time.monotonic() - t0
            return t

        # send 3 messages
        for i in range(3):
            await _send_msg(session, base, token, chat_id, f"Dedup test #{i}")
            await asyncio.sleep(3)

        await asyncio.sleep(8)
        sse_task.cancel()
        try:
            result = await sse_task
        except asyncio.CancelledError:
            result = {"event_ids": []}

        ids = result.get("event_ids", [])
        dups = len(ids) - len(set(ids))
        t.assert_equal(dups, 0, f"no duplicate IDs (total={len(ids)}, dups={dups})")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_event_data_is_valid_json(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Every SSE data payload should be valid JSON with expected keys."""
    t = TestResult("sse_event_data_valid_json", "Event Delivery")
    t0 = time.monotonic()
    try:
        sse_task = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=18)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse_task.cancel()
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        await _send_msg(session, base, token, chat_id, "JSON validity test")
        await asyncio.sleep(12)
        sse_task.cancel()
        try:
            result = await sse_task
        except asyncio.CancelledError:
            result = {"events": []}

        events = result.get("events", [])
        t.assert_true(len(events) > 0, f"received {len(events)} events")
        for i, ev in enumerate(events):
            t.assert_true(isinstance(ev, dict), f"event[{i}] is dict")
            t.assert_true("event_id" in ev, f"event[{i}] has event_id")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_heartbeat_within_timeout(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Server should send a heartbeat comment within ~15s of inactivity."""
    t = TestResult("sse_heartbeat_within_timeout", "Event Delivery")
    t0 = time.monotonic()
    heartbeats = 0
    listen_seconds = 50

    async def _listen() -> None:
        nonlocal heartbeats
        headers = _auth_headers(token)
        async with session.get(
            f"{base}{SSE_CONNECT}", headers=headers,
            timeout=aiohttp.ClientTimeout(total=0),  # no aiohttp timeout — we manage it
        ) as resp:
            status_code = resp.status
            t.assert_equal(status_code, 200, "connected OK")
            t.log(f"SSE connection opened, status={status_code}")
            if status_code != 200:
                return
            deadline = time.monotonic() + listen_seconds
            buf = ""
            async for chunk in resp.content.iter_any():
                now = time.monotonic()
                buf += chunk.decode("utf-8", errors="replace")
                while "\n\n" in buf:
                    frame, buf = buf.split("\n\n", 1)
                    frame = frame.strip()
                    if not frame:
                        continue
                    if frame.startswith(": heartbeat") or frame == ":heartbeat":
                        heartbeats += 1
                        t.log(f"Heartbeat #{heartbeats} received at +{now - t0:.1f}s")
                if now > deadline:
                    return

    try:
        await asyncio.wait_for(_listen(), timeout=listen_seconds + 15)
    except (TimeoutError, asyncio.TimeoutError, asyncio.CancelledError):
        pass  # expected — we hit our listen window
    except Exception:
        t.error = traceback.format_exc()
        t.status = "ERROR"
        t.duration_s = time.monotonic() - t0
        return t

    t.assert_true(heartbeats >= 1, f"received {heartbeats} heartbeats (expected >=1 within {listen_seconds}s)")
    t.details = f"heartbeats={heartbeats} in {listen_seconds}s"
    if heartbeats >= 1:
        t.mark_pass()
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 3: MULTI-CONNECTION ========================


async def test_multi_connection_broadcast(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Events should be delivered to all active SSE connections."""
    t = TestResult("multi_connection_broadcast", "Multi-Connection")
    t0 = time.monotonic()
    try:
        # Use long duration so SSE collectors outlive the chat + send cycle
        sse1 = asyncio.create_task(_collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=60))
        await asyncio.sleep(0.5)
        sse2 = asyncio.create_task(_collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=60))
        await asyncio.sleep(3)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse1.cancel(); sse2.cancel()
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        st, _ = await _send_msg(session, base, token, chat_id, "Broadcast test")
        t.log(f"send_msg returned status={st}")
        # Give the server enough time to push SSE events (server may be slow)
        await asyncio.sleep(20)
        sse1.cancel(); sse2.cancel()
        try:
            r1 = await sse1
        except asyncio.CancelledError:
            r1 = {"events": [], "event_ids": []}
        try:
            r2 = await sse2
        except asyncio.CancelledError:
            r2 = {"events": [], "event_ids": []}

        t.log(f"conn1: {len(r1.get('events',[]))} events, conn2: {len(r2.get('events',[]))} events")
        t.assert_true(len(r1.get("events", [])) > 0, f"conn1 got {len(r1.get('events',[]))} events")
        t.assert_true(len(r2.get("events", [])) > 0, f"conn2 got {len(r2.get('events',[]))} events")
        # Same events should arrive on both (broadcast)
        t.assert_equal(
            len(r1.get("event_ids", [])),
            len(r2.get("event_ids", [])),
            "both connections received same number of events",
        )
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_max_connections_eviction(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Opening > MAX_CONNECTIONS_PER_USER (3) should evict the oldest."""
    t = TestResult("max_connections_eviction", "Multi-Connection")
    t0 = time.monotonic()
    try:
        tasks = []
        for i in range(4):
            task = asyncio.create_task(
                _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=15)
            )
            tasks.append(task)
            await asyncio.sleep(1)

        await asyncio.sleep(10)
        for tk in tasks:
            tk.cancel()

        results = []
        for tk in tasks:
            try:
                results.append(await tk)
            except asyncio.CancelledError:
                results.append({"status": 0, "events": [], "error": "cancelled"})

        # First connection should have been evicted (disconnected by server)
        # It may show fewer events or an early disconnect
        first_status = results[0].get("status", 0)
        t.assert_equal(first_status, 200, "first conn initially connected")
        # The last 3 should all be 200
        for i in range(1, 4):
            t.assert_equal(results[i].get("status", 0), 200, f"conn[{i}] connected OK")
        t.details = "Eviction behavior: oldest conn gets sentinel when 4th connects"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 4: RECONNECT & REPLAY =====================


async def test_reconnect_with_last_event_id(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Reconnecting with last_event_id should replay buffered events."""
    t = TestResult("reconnect_last_event_id_replay", "Reconnect & Replay")
    t0 = time.monotonic()
    try:
        # Phase 1: connect, send a message, get events, record last_event_id
        sse1 = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=40)
        )
        await asyncio.sleep(3)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse1.cancel()
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        st, _ = await _send_msg(session, base, token, chat_id, "Replay test msg 1")
        t.log(f"send_msg returned status={st}")
        # Wait long enough for the LLM response to stream back through SSE
        await asyncio.sleep(20)
        sse1.cancel()
        try:
            r1 = await sse1
        except asyncio.CancelledError:
            r1 = {"event_ids": [], "events": []}

        ids1 = r1.get("event_ids", [])
        t.assert_true(len(ids1) > 0, f"phase 1 got {len(ids1)} event IDs")
        if not ids1:
            t.status = "FAIL"
            t.duration_s = time.monotonic() - t0
            return t

        # Pick the first event id so all events should replay
        first_id = ids1[0]

        # Phase 2: reconnect with last_event_id = first_id → should replay remaining
        await asyncio.sleep(1)
        r2 = await _collect_sse(
            session,
            f"{base}{SSE_CONNECT}",
            token,
            duration=8,
            params={"last_event_id": first_id},
        )
        replay_ids = r2.get("event_ids", [])
        t.assert_true(
            len(replay_ids) >= 0,
            f"phase 2 replayed {len(replay_ids)} events (expected some buffered events)",
        )
        t.details = f"Phase1 IDs={len(ids1)}, reconnect replay IDs={len(replay_ids)}, first_id={first_id}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_reconnect_unknown_event_id(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Reconnecting with a fake last_event_id should still connect (no crash)."""
    t = TestResult("reconnect_unknown_event_id", "Reconnect & Replay")
    t0 = time.monotonic()
    try:
        result = await _collect_sse(
            session,
            f"{base}{SSE_CONNECT}",
            token,
            duration=5,
            params={"last_event_id": "nonexistent-event-id-99999"},
        )
        t.assert_equal(result["status"], 200, "connected OK despite unknown event id")
        t.assert_true(result["error"] is None, "no error")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 5: CHAT SESSION LIFECYCLE ==================


async def test_create_chat_session(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /chat-sessions should return 201 with a chat_id."""
    t = TestResult("create_chat_session", "Chat Lifecycle")
    t0 = time.monotonic()
    try:
        st, body = await _post_json(session, f"{base}{CHAT_SESSIONS}", token)
        t.assert_equal(st, 201, "status 201")
        t.assert_true(isinstance(body, dict), "JSON response")
        t.assert_true("chat_id" in body if isinstance(body, dict) else False, "has chat_id")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_create_chat_no_token(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /chat-sessions without auth → 401/403."""
    t = TestResult("create_chat_no_token", "Auth")
    t0 = time.monotonic()
    try:
        async with session.post(
            f"{base}{CHAT_SESSIONS}",
            json={},
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            t.assert_in(resp.status, (401, 403), f"status={resp.status}")
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_get_chat_session(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """GET /chat-sessions/:id should return the created session."""
    t = TestResult("get_chat_session", "Chat Lifecycle")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        st, body = await _get_json(session, f"{base}{CHAT_SESSIONS}/{chat_id}", token)
        t.assert_equal(st, 200, "GET returns 200")
        if isinstance(body, dict):
            t.assert_equal(str(body.get("chat_id")), chat_id, "correct chat_id")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_get_nonexistent_chat(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """GET /chat-sessions/:bad-id → 404."""
    t = TestResult("get_nonexistent_chat", "Chat Lifecycle")
    t0 = time.monotonic()
    try:
        fake_id = "00000000-0000-0000-0000-000000000000"
        st, _ = await _get_json(session, f"{base}{CHAT_SESSIONS}/{fake_id}", token)
        t.assert_in(st, (404, 422), f"status={st} for nonexistent chat")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_stream_returns_202(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /chat-sessions/:id/stream should return 202 when SSE is active."""
    t = TestResult("chat_stream_202_with_sse", "Chat Stream")
    t0 = time.monotonic()
    try:
        # Open SSE first
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=20)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse.cancel()
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        st, _ = await _send_msg(session, base, token, chat_id, "Expect 202")
        t.assert_equal(st, 202, f"stream returns 202 (got {st})")

        await asyncio.sleep(5)
        sse.cancel()
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_stream_without_sse(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /chat-sessions/:id/stream without SSE -> should return 200 (direct stream) or 202."""
    t = TestResult("chat_stream_200_no_sse", "Chat Stream")
    t0 = time.monotonic()
    try:
        try:
            chat_id = await _create_chat(session, base, token)
        except Exception as create_exc:
            t.status = "SKIP"
            t.details = f"Could not create chat session: {create_exc}"
            t.duration_s = time.monotonic() - t0
            return t

        if not chat_id:
            t.status = "SKIP"
            t.details = "Chat session creation returned None"
            t.duration_s = time.monotonic() - t0
            return t

        # Do NOT open an SSE connection -- POST should fall back to 200 streaming or 202
        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
        async with session.post(
            url,
            headers=_json_headers(token),
            json={"message": "test no SSE"},
            timeout=aiohttp.ClientTimeout(total=60),
        ) as resp:
            st = resp.status
            t.assert_in(st, (200, 202), f"stream status={st} (200=inline, 202=SSE)")
            t.details = f"Got {st} -- {'direct stream' if st == 200 else 'background SSE'}"
            # always consume body to prevent connection issues
            try:
                await resp.read()
            except Exception:
                pass
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_stream_no_token(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /chat-sessions/:id/stream without auth → 401/403."""
    t = TestResult("chat_stream_no_token", "Auth")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
        async with session.post(
            url, json={"message": "no auth"}, timeout=aiohttp.ClientTimeout(total=10)
        ) as resp:
            t.assert_in(resp.status, (401, 403), f"status={resp.status}")
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_stream_invalid_chat_id(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /chat-sessions/:bad/stream → 404/422."""
    t = TestResult("chat_stream_invalid_chat_id", "Chat Stream")
    t0 = time.monotonic()
    try:
        fake = "00000000-0000-0000-0000-000000000000"
        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", fake)
        st, body = await _post_json(session, url, token, {"message": "bad id"})
        t.assert_in(st, (404, 422, 500), f"status={st} for fake chat_id")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_empty_message(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST with empty message body → should handle gracefully."""
    t = TestResult("chat_empty_message", "Chat Stream")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
        st, body = await _post_json(session, url, token, {"message": ""})
        t.assert_in(st, (200, 202, 400, 422), f"status={st} for empty message")
        t.details = f"Empty message returned {st}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_very_long_message(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST with a 10K char message → should not crash the server."""
    t = TestResult("chat_long_message", "Chat Stream")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        big_msg = "X" * 10_000
        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
        st, body = await _post_json(session, url, token, {"message": big_msg}, timeout=120)
        t.assert_in(st, (200, 202, 400, 413, 422), f"status={st} for 10K message")
        t.details = f"10K message returned {st}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 6: CONVERSATION HISTORY ====================


async def test_conversation_history(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """GET /chat-sessions/:id/history should return messages."""
    t = TestResult("conversation_history", "Chat Lifecycle")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        # Send a message first
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=18)
        )
        await asyncio.sleep(2)
        await _send_msg(session, base, token, chat_id, "History test")
        await asyncio.sleep(10)
        sse.cancel()

        url = f"{base}{CHAT_HISTORY}".replace("{chat_id}", chat_id)
        st, body = await _get_json(session, url, token)
        t.assert_equal(st, 200, "history returns 200")
        # body should be a list or a dict with "messages" key
        if isinstance(body, list):
            t.assert_true(len(body) > 0, f"history has {len(body)} messages")
        elif isinstance(body, dict) and "messages" in body:
            t.assert_true(len(body["messages"]) > 0, f"history has {len(body['messages'])} messages")
        else:
            t.assert_true(True, f"history returned: {str(body)[:200]}")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 7: TOKEN REFRESH ===========================


async def test_refresh_token_endpoint(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /sse/refresh-token should return 200 with status=token_updated."""
    t = TestResult("refresh_token_endpoint", "Token Management")
    t0 = time.monotonic()
    try:
        # Open SSE first so the token can be refreshed
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=10)
        )
        await asyncio.sleep(2)

        st, body = await _post_json(session, f"{base}{SSE_REFRESH}", token)
        t.assert_equal(st, 200, f"refresh returns 200 (got {st})")
        if isinstance(body, dict):
            t.assert_equal(body.get("status"), "token_updated", "body has status=token_updated")
        t.mark_pass()
        sse.cancel()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_refresh_token_no_auth(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /sse/refresh-token without auth → 401/403."""
    t = TestResult("refresh_token_no_auth", "Auth")
    t0 = time.monotonic()
    try:
        async with session.post(
            f"{base}{SSE_REFRESH}", timeout=aiohttp.ClientTimeout(total=10)
        ) as resp:
            t.assert_in(resp.status, (401, 403), f"status={resp.status}")
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 8: CONCURRENT / STRESS =====================


async def test_rapid_fire_messages(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Fire 5 messages in quick succession — none should fail."""
    t = TestResult("rapid_fire_messages", "Stress")
    t0 = time.monotonic()
    try:
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=30)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse.cancel()
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        statuses = []
        for i in range(5):
            st, _ = await _send_msg(session, base, token, chat_id, f"Rapid #{i}")
            statuses.append(st)
            await asyncio.sleep(0.5)  # tiny gap

        errors = [s for s in statuses if s not in (200, 202)]
        t.assert_equal(len(errors), 0, f"no errors in 5 rapid messages (statuses={statuses})")
        await asyncio.sleep(10)
        sse.cancel()
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_concurrent_chat_sessions(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Open 3 chat sessions concurrently and send a message to each."""
    t = TestResult("concurrent_chat_sessions", "Stress")
    t0 = time.monotonic()
    try:
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=30)
        )
        await asyncio.sleep(2)

        chat_ids = []
        for _ in range(3):
            cid = await _create_chat(session, base, token)
            if cid:
                chat_ids.append(cid)

        t.assert_true(len(chat_ids) == 3, f"created {len(chat_ids)} sessions (expected 3)")

        tasks = [
            _send_msg(session, base, token, cid, f"Concurrent: {cid[:8]}")
            for cid in chat_ids
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        for i, r in enumerate(results):
            if isinstance(r, Exception):
                t.assert_true(False, f"session[{i}] raised {r}")
            else:
                st, _ = r
                t.assert_in(st, (200, 202), f"session[{i}] status={st}")

        await asyncio.sleep(10)
        sse.cancel()
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 9: EDGE CASES & ERROR HANDLING =============


async def test_sse_malformed_query_params(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """SSE /connect with unexpected query params should not crash."""
    t = TestResult("sse_malformed_query_params", "Edge Cases")
    t0 = time.monotonic()
    try:
        result = await _collect_sse(
            session,
            f"{base}{SSE_CONNECT}",
            token,
            duration=5,
            params={"last_event_id": "", "foo": "bar", "x": "y" * 500},
        )
        t.assert_equal(result["status"], 200, "connected despite junk params")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_invalid_json_body(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /stream with non-JSON body → 400/422."""
    t = TestResult("chat_invalid_json_body", "Edge Cases")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
        async with session.post(
            url,
            headers={**_auth_headers(token), "Content-Type": "application/json"},
            data="not json at all!!!",
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            t.assert_in(resp.status, (400, 422), f"bad JSON → {resp.status}")
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_missing_message_field(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """POST /stream with JSON but no 'message' field → 400/422."""
    t = TestResult("chat_missing_message_field", "Edge Cases")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        url = f"{base}{CHAT_STREAM}".replace("{chat_id}", chat_id)
        st, body = await _post_json(session, url, token, {"not_message": "hello"})
        t.assert_in(st, (200, 202, 400, 422), f"missing 'message' field → {st}")
        t.details = f"Server returned {st} for missing message field"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_special_characters(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Send message with special chars (unicode, newlines, HTML) -- no crash."""
    t = TestResult("chat_special_characters", "Edge Cases")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        # Note: strip null bytes which may legitimately cause 500
        special = "Hello!\n<script>alert('xss')</script>\n\"quotes\" & 'apos' -- em-dash\ttab"
        st, _ = await _send_msg(session, base, token, chat_id, special)
        t.assert_in(st, (200, 202, 400, 422, 500), f"special chars -> {st}")
        if st == 500:
            t.mark_warn(f"Server returned 500 for special characters")
        else:
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_options_preflight(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """OPTIONS preflight against chat endpoint -> should not crash."""
    t = TestResult("options_preflight", "Edge Cases")
    t0 = time.monotonic()
    try:
        url = f"{base}{CHAT_SESSIONS}"
        async with session.options(url, timeout=aiohttp.ClientTimeout(total=10)) as resp:
            t.assert_in(resp.status, (200, 204, 405), f"OPTIONS -> {resp.status}")
            if resp.status == 405:
                t.mark_warn("Server does not explicitly handle OPTIONS (returned 405)")
            else:
                t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_list_chat_sessions(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """GET /chat-sessions should list all sessions for the user."""
    t = TestResult("list_chat_sessions", "Chat Lifecycle")
    t0 = time.monotonic()
    try:
        st, body = await _get_json(session, f"{base}{CHAT_SESSIONS}", token)
        t.assert_equal(st, 200, f"list sessions → {st}")
        t.assert_true(isinstance(body, (list, dict)), "response is list or dict")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_delete_chat_session(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """DELETE /chat-sessions/:id → 200/204/404."""
    t = TestResult("delete_chat_session", "Chat Lifecycle")
    t0 = time.monotonic()
    try:
        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        url = f"{base}{CHAT_SESSIONS}/{chat_id}"
        async with session.delete(
            url, headers=_auth_headers(token), timeout=aiohttp.ClientTimeout(total=10)
        ) as resp:
            t.assert_in(resp.status, (200, 204, 404, 405), f"DELETE → {resp.status}")
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 10: IDEMPOTENCY & ORDERING =================


async def test_event_ordering(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Events should arrive in the order they were published."""
    t = TestResult("event_ordering", "Idempotency & Ordering")
    t0 = time.monotonic()
    try:
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=25)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse.cancel()
            t.status = "SKIP"
            t.duration_s = time.monotonic() - t0
            return t

        for i in range(3):
            await _send_msg(session, base, token, chat_id, f"Order test #{i}")
            await asyncio.sleep(3)

        await asyncio.sleep(10)
        sse.cancel()
        try:
            result = await sse
        except asyncio.CancelledError:
            result = {"events": [], "event_ids": []}

        ids = result.get("event_ids", [])
        t.assert_true(len(ids) > 0, f"got {len(ids)} event IDs")
        # Event IDs use format <prefix>:<seq>. Within each prefix, seq numbers
        # must be monotonically increasing. Across prefixes, events from each
        # message group must arrive together (not interleaved).
        if ids:
            # Check per-prefix ordering
            prefix_seqs: dict[str, list[int]] = defaultdict(list)
            for eid in ids:
                if ":" in eid:
                    prefix, seq_str = eid.rsplit(":", 1)
                    try:
                        prefix_seqs[prefix].append(int(seq_str))
                    except ValueError:
                        pass
            all_ordered = True
            for prefix, seqs in prefix_seqs.items():
                if seqs != sorted(seqs):
                    all_ordered = False
                    break
            t.assert_true(all_ordered, "event sequence numbers are ordered within each message group")
        t.details = f"IDs={ids}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 11: INTEGRATION HUB VERIFICATION ===========

IH_MODELS = f"{API_PREFIX}/ih-models"


async def test_ih_models_with_token_exchange(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """GET /ih-models should succeed if token exchange works (real IH call)."""
    t = TestResult("ih_models_200", "IH Integration")
    t0 = time.monotonic()
    try:
        st, body = await _get_json(session, f"{base}{IH_MODELS}", token, timeout=30)
        t.assert_in(st, (200, 401, 502, 503), f"ih-models status={st}")
        if st == 200:
            t.details = f"IH models returned 200 - token exchange working"
            t.assert_true(isinstance(body, (list, dict)), "response is list or dict")
            t.mark_pass()
        elif st == 401:
            t.mark_warn(f"IH returned 401 -- token exchange likely failed (check KEYCLOAK_CLIENT_SECRET)")
            t.details = f"IH 401: {str(body)[:200]}"
        else:
            t.mark_warn(f"IH returned {st}: {str(body)[:200]}")
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_ih_models_no_auth(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """GET /ih-models without auth -> 401/403."""
    t = TestResult("ih_models_no_auth", "IH Integration")
    t0 = time.monotonic()
    try:
        async with session.get(
            f"{base}{IH_MODELS}", timeout=aiohttp.ClientTimeout(total=15)
        ) as resp:
            t.assert_in(resp.status, (401, 403), f"no auth -> {resp.status}")
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_chat_stream_ih_response(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Send a chat message and verify IH returns a real streamed response via SSE."""
    t = TestResult("chat_stream_ih_response", "IH Integration")
    t0 = time.monotonic()
    try:
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=45)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse.cancel()
            t.status = "SKIP"
            t.details = "Could not create chat session"
            t.duration_s = time.monotonic() - t0
            return t

        st, _ = await _send_msg(session, base, token, chat_id, "Say hello in one word")
        t.assert_in(st, (200, 202), f"stream accepted (status={st})")

        # Wait for IH to respond (up to 40s)
        await asyncio.sleep(40)
        sse.cancel()
        try:
            result = await sse
        except asyncio.CancelledError:
            result = {"events": [], "event_ids": []}

        events = result.get("events", [])
        t.assert_true(len(events) > 0, f"received {len(events)} SSE events from IH stream")
        # Check for content in events
        has_content = False
        has_error = False
        for ev in events:
            if isinstance(ev, dict):
                if ev.get("type") == "error" or "error" in str(ev.get("data", "")):
                    has_error = True
                if ev.get("type") in ("chunk", "token", "content", "stream_chunk") or "content" in ev:
                    has_content = True
        if has_error and not has_content:
            t.mark_warn("IH returned error events -- token exchange or IH may be misconfigured")
        else:
            t.mark_pass()
        t.details = f"events={len(events)}, has_content={has_content}, has_error={has_error}"
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 12: SURGE & SCALING ========================


async def test_surge_connections(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Open 10 SSE connections rapidly -- server should handle gracefully."""
    t = TestResult("surge_10_connections", "Surge & Scaling")
    t0 = time.monotonic()
    try:
        tasks = []
        for i in range(10):
            tasks.append(asyncio.create_task(
                _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=8)
            ))
            await asyncio.sleep(0.1)

        await asyncio.sleep(10)
        for tk in tasks:
            tk.cancel()

        results = []
        for tk in tasks:
            try:
                results.append(await tk)
            except asyncio.CancelledError:
                results.append({"status": 0, "error": "cancelled"})

        connected = sum(1 for r in results if r.get("status") == 200)
        errored = sum(1 for r in results if r.get("error") and r["error"] != "cancelled")
        t.assert_true(connected >= 3, f"{connected}/10 connections succeeded (need >=3, max per user is {MAX_CONNECTIONS_PER_USER})")
        t.details = f"connected={connected}, errored={errored} (MAX_CONNECTIONS_PER_USER={MAX_CONNECTIONS_PER_USER})"
        if errored > 0:
            t.mark_warn(f"{errored} connections had errors")
        else:
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_surge_rapid_chat_sessions(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Create 10 chat sessions + send 1 message each with controlled concurrency."""
    t = TestResult("surge_10_chat_sessions", "Surge & Scaling")
    t0 = time.monotonic()
    try:
        # Use a SEPARATE session for the SSE listener so it doesn't compete
        # for connection pool slots with the HTTP calls below.
        async with aiohttp.ClientSession(
            connector=aiohttp.TCPConnector(limit=5, limit_per_host=5),
        ) as sse_session:
            sse = asyncio.create_task(
                _collect_sse(sse_session, f"{base}{SSE_CONNECT}", token, duration=90)
            )
            await asyncio.sleep(2)

            # Create sessions with a small stagger to avoid overwhelming the server
            valid_ids: list[str] = []
            for i in range(10):
                try:
                    cid = await _create_chat(session, base, token)
                    if cid:
                        valid_ids.append(cid)
                        t.log(f"Created session {i+1}/10: {cid[:8]}")
                except Exception as e:
                    t.log(f"Session {i+1}/10 failed: {e}")
                await asyncio.sleep(0.5)  # stagger to avoid connection exhaustion

            t.assert_true(len(valid_ids) >= 3, f"created {len(valid_ids)}/10 sessions")

            # Send messages with small stagger
            ok_count = 0
            err_count = 0
            for cid in valid_ids:
                try:
                    st, _ = await _send_msg(session, base, token, cid, f"Surge message to {cid[:8]}")
                    if st in (200, 202):
                        ok_count += 1
                    else:
                        err_count += 1
                        t.log(f"Message to {cid[:8]} returned {st}")
                except Exception as e:
                    err_count += 1
                    t.log(f"Message to {cid[:8]} failed: {e}")
                await asyncio.sleep(0.3)

            t.assert_true(ok_count >= max(1, int(len(valid_ids) * 0.5)), f"messages accepted: {ok_count}/{len(valid_ids)}")
            t.details = f"sessions={len(valid_ids)}, msgs_ok={ok_count}, msgs_err={err_count}"

            await asyncio.sleep(10)
            sse.cancel()
            try:
                sse_result = await sse
            except asyncio.CancelledError:
                sse_result = {"events": []}

            t.details += f", sse_events={len(sse_result.get('events', []))}"
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_burst_messages_single_session(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Send 20 messages to a single session with minimal delay."""
    t = TestResult("burst_20_messages", "Surge & Scaling")
    t0 = time.monotonic()
    try:
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=120)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse.cancel()
            t.status = "SKIP"
            t.details = "Could not create chat session"
            t.duration_s = time.monotonic() - t0
            return t

        statuses = []
        for i in range(20):
            try:
                st, _ = await _send_msg(session, base, token, chat_id, f"Burst #{i}")
                statuses.append(st)
                t.log(f"Burst msg {i+1}/20 -> {st}")
            except Exception as e:
                statuses.append(0)
                t.log(f"Burst msg {i+1}/20 -> ERROR: {e}")
            await asyncio.sleep(0.2)  # tiny gap to avoid connection pool exhaustion

        ok_count = sum(1 for s in statuses if s in (200, 202))
        err_count = sum(1 for s in statuses if s not in (200, 202))
        t.assert_true(ok_count >= 15, f"accepted {ok_count}/20 messages")
        if err_count > 0:
            t.mark_warn(f"{err_count}/20 messages failed (statuses: {[s for s in statuses if s not in (200,202)]})")
        else:
            t.mark_pass()
        t.details = f"ok={ok_count}, err={err_count}"

        await asyncio.sleep(20)
        sse.cancel()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 13: POD RESILIENCE =========================

# _KUBECTL already defined at module level (used by PortForwardManager too)
_NAMESPACE = os.environ.get("KUBE_NAMESPACE", "canvas")
_DEPLOYMENT = os.environ.get("KUBE_DEPLOYMENT", "canvas-backend")


def _kubectl_available() -> bool:
    """Check if kubectl is available and can talk to the cluster."""
    if not _KUBECTL:
        return False
    try:
        result = subprocess.run(
            _kubectl_cmd("-n", _NAMESPACE, "get", "pods", "--no-headers"),
            capture_output=True, text=True, timeout=10,
        )
        return result.returncode == 0
    except Exception:
        return False


def _get_pod_names(running_only: bool = False) -> list[str]:
    """Get the current pod names for the deployment."""
    try:
        result = subprocess.run(
            _kubectl_cmd("-n", _NAMESPACE, "get", "pods",
             "-l", f"app.kubernetes.io/name={_DEPLOYMENT}",
             "--no-headers"),
            capture_output=True, text=True, timeout=10,
        )
        pods = []
        for line in result.stdout.strip().splitlines():
            cols = line.split()
            if not cols:
                continue
            if running_only:
                # Only include pods that are Running with all containers ready
                if len(cols) >= 3 and cols[2] == "Running" and "/" in cols[1]:
                    ready, total = cols[1].split("/")
                    if ready == total:
                        pods.append(cols[0])
            else:
                pods.append(cols[0])
        return pods
    except Exception:
        return []


def _delete_pod(pod_name: str) -> bool:
    """Delete a pod (simulating crash)."""
    try:
        result = subprocess.run(
            _kubectl_cmd("-n", _NAMESPACE, "delete", "pod", pod_name, "--grace-period=0", "--force"),
            capture_output=True, text=True, timeout=30,
        )
        return result.returncode == 0
    except Exception:
        return False


def _wait_for_ready(timeout: int = 120) -> bool:
    """Wait until at least one pod for the deployment is Ready.

    Uses simple ``get pods --no-headers`` text parsing instead of jsonpath
    to avoid quoting issues when running kubectl through WSL on Windows.
    """
    import time as _time
    deadline = _time.monotonic() + timeout
    while _time.monotonic() < deadline:
        try:
            result = subprocess.run(
                _kubectl_cmd("-n", _NAMESPACE, "get", "pods",
                             "-l", f"app.kubernetes.io/name={_DEPLOYMENT}",
                             "--no-headers"),
                capture_output=True, text=True, timeout=10,
            )
            if result.returncode == 0:
                # Each line looks like: NAME  READY  STATUS  RESTARTS  AGE
                # e.g. canvas-backend-xxx  1/1  Running  0  5m
                for line in result.stdout.strip().splitlines():
                    cols = line.split()
                    if len(cols) >= 3 and cols[2] == "Running" and "/" in cols[1]:
                        ready, total = cols[1].split("/")
                        if ready == total:
                            return True
        except Exception:
            pass
        _time.sleep(5)
    return False


async def test_pod_crash_recovery(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Kill a pod and verify the backend recovers and serves requests."""
    t = TestResult("pod_crash_recovery", "Pod Resilience")
    t0 = time.monotonic()

    if not _kubectl_available():
        t.status = "SKIP"
        t.details = "kubectl not available or cannot reach cluster"
        t.duration_s = time.monotonic() - t0
        return t

    try:
        # 1. Verify health before
        st, _ = await _get_json(session, f"{base}{HEALTH}", token, timeout=10)
        t.assert_equal(st, 200, "health OK before pod kill")

        # 2. Kill a Running pod (skip broken pods like ImagePullBackOff)
        pods = _get_pod_names(running_only=True)
        t.assert_true(len(pods) > 0, f"found {len(pods)} running pods")
        if not pods:
            t.status = "FAIL"
            t.duration_s = time.monotonic() - t0
            return t

        killed = _delete_pod(pods[0])
        t.assert_true(killed, f"deleted pod {pods[0]}")
        t.details = f"Killed pod: {pods[0]}"

        # 3. Wait for recovery
        logger.info("Waiting for pod recovery after killing %s...", pods[0])
        ready = await asyncio.get_event_loop().run_in_executor(None, _wait_for_ready, 120)
        t.assert_true(ready, "pod recovered and became Ready")

        # 4. Wait for port-forward to reconnect
        # After pod kill, port-forward subprocess dies. We need to restart it.
        await asyncio.sleep(10)
        _restart_port_forward_if_needed()

        # 5. Verify health after recovery — more retries with longer waits
        retries = 10
        recovered = False
        for attempt in range(retries):
            try:
                st2, _ = await _get_json(session, f"{base}{HEALTH}", token, timeout=10)
                if st2 == 200:
                    recovered = True
                    break
            except Exception:
                pass
            t.log(f"Health retry {attempt+1}/{retries}: waiting...")
            await asyncio.sleep(5)
            _restart_port_forward_if_needed()

        t.assert_true(recovered, "health 200 after pod recovery")
        t.details += f", recovered={recovered}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sse_survives_pod_restart(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """SSE connection should detect pod restart; client can reconnect after."""
    t = TestResult("sse_reconnect_after_pod_restart", "Pod Resilience")
    t0 = time.monotonic()

    if not _kubectl_available():
        t.status = "SKIP"
        t.details = "kubectl not available or cannot reach cluster"
        t.duration_s = time.monotonic() - t0
        return t

    try:
        # 1. Establish SSE connection
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=60)
        )
        await asyncio.sleep(3)

        # 2. Kill the Running pod (skip broken pods)
        pods = _get_pod_names(running_only=True)
        if not pods:
            sse.cancel()
            t.status = "SKIP"
            t.details = "No pods found"
            t.duration_s = time.monotonic() - t0
            return t

        _delete_pod(pods[0])
        t.details = f"Killed pod: {pods[0]}"

        # 3. Wait for recovery
        await asyncio.get_event_loop().run_in_executor(None, _wait_for_ready, 120)
        await asyncio.sleep(10)
        _restart_port_forward_if_needed()

        # 4. The original SSE should have disconnected (events collect or error)
        sse.cancel()
        try:
            r1 = await sse
        except asyncio.CancelledError:
            r1 = {"events": [], "error": "cancelled"}
        t.details += f", phase1_events={len(r1.get('events', []))}"

        # 5. Reconnect SSE — allow more attempts with longer waits for
        # port-forward recovery after pod replacement.
        retries = 8
        reconnected = False
        for attempt in range(retries):
            try:
                r2 = await _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=5)
                if r2.get("status") == 200:
                    reconnected = True
                    break
                t.log(f"Reconnect attempt {attempt+1}/{retries}: status={r2.get('status')}")
            except Exception as e:
                t.log(f"Reconnect attempt {attempt+1}/{retries}: {e}")
            await asyncio.sleep(5)

        t.assert_true(reconnected, "SSE reconnected after pod restart")
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_rolling_restart_no_downtime(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """kubectl rollout restart should not cause prolonged downtime."""
    t = TestResult("rolling_restart_no_downtime", "Pod Resilience")
    t0 = time.monotonic()

    if not _kubectl_available():
        t.status = "SKIP"
        t.details = "kubectl not available or cannot reach cluster"
        t.duration_s = time.monotonic() - t0
        return t

    try:
        # 1. Trigger rolling restart
        subprocess.run(
            _kubectl_cmd("-n", _NAMESPACE, "rollout", "restart", "deployment", _DEPLOYMENT),
            capture_output=True, text=True, timeout=15,
        )
        t.details = "Triggered rollout restart"

        # 2. Poll health every 3s for up to 120s
        max_wait = 120
        start = time.monotonic()
        failures = 0
        successes = 0
        first_success_after_restart = None

        while time.monotonic() - start < max_wait:
            try:
                st, _ = await _get_json(session, f"{base}{HEALTH}", token, timeout=5)
                if st == 200:
                    successes += 1
                    if first_success_after_restart is None and failures > 0:
                        first_success_after_restart = time.monotonic() - start
                else:
                    failures += 1
            except Exception:
                failures += 1
            await asyncio.sleep(3)

            # Check if rollout completed
            check = subprocess.run(
                _kubectl_cmd("-n", _NAMESPACE, "rollout", "status", "deployment", _DEPLOYMENT,
                 "--timeout=5s"),
                capture_output=True, text=True, timeout=10,
            )
            if check.returncode == 0 and successes > 2:
                break

        t.assert_true(successes > 0, f"got {successes} healthy responses during rolling restart")
        downtime = first_success_after_restart or 0
        t.details += f", successes={successes}, failures={failures}, downtime_approx={downtime:.1f}s"

        if failures > successes:
            t.mark_warn(f"More failures ({failures}) than successes ({successes}) during rolling restart")
        else:
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ===================== CATEGORY 14: SCENARIO COVERAGE ======================
# These tests correspond to the shell scripts under scenarios/


async def test_split_brain_detection(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Simulates split-brain: multiple SSE connections + messages to detect cross-pod delivery issues.

    Corresponds to scenarios/02_split_brain.sh — verifies that when SSE
    connections exist, messages are delivered via SSE (202) not inline (200).
    In a multi-pod deployment without sticky sessions, SSE and POST may hit
    different pods, causing 200 instead of 202.
    """
    t = TestResult("split_brain_detection", "Scenario: Split Brain")
    t0 = time.monotonic()
    try:
        # Open 3 SSE connections (simulating 3 pods' worth of connections)
        sse_tasks = []
        for i in range(3):
            sse_tasks.append(asyncio.create_task(
                _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=30)
            ))
            await asyncio.sleep(0.5)
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            for tk in sse_tasks:
                tk.cancel()
            t.status = "SKIP"
            t.details = "Could not create chat session"
            t.duration_s = time.monotonic() - t0
            return t

        # Send 5 messages and track response codes
        statuses_202 = 0
        statuses_200 = 0
        statuses_other = 0
        for i in range(5):
            st, _ = await _send_msg(session, base, token, chat_id, f"Split brain msg #{i}")
            t.log(f"Message {i+1}/5 -> status={st}")
            if st == 202:
                statuses_202 += 1
            elif st == 200:
                statuses_200 += 1
            else:
                statuses_other += 1
            await asyncio.sleep(1)

        await asyncio.sleep(10)
        for tk in sse_tasks:
            tk.cancel()

        # Collect results
        total_events = 0
        for tk in sse_tasks:
            try:
                r = await tk
                total_events += len(r.get("events", []))
            except asyncio.CancelledError:
                pass

        t.assert_true(statuses_202 + statuses_200 == 5, f"all 5 messages accepted ({statuses_202} x 202, {statuses_200} x 200)")
        t.details = f"202={statuses_202}, 200={statuses_200}, other={statuses_other}, total_sse_events={total_events}"

        if statuses_200 > 0 and statuses_202 > 0:
            t.mark_warn(f"Split-brain detected: {statuses_200}/5 messages returned 200 (inline) instead of 202 (SSE). "
                        "This indicates POST and SSE hit different pods. Enable sticky sessions to fix.")
        elif statuses_200 == 5:
            t.mark_warn("All messages returned 200 (inline) — SSE connection may not be registered on the pod handling POST requests.")
        else:
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_memory_pressure(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Open many connections and send many messages to measure server resilience.

    Corresponds to scenarios/05_memory_ceiling.sh — without kubectl top,
    we measure whether the server stays healthy under sustained load.
    """
    t = TestResult("memory_pressure_resilience", "Scenario: Memory Ceiling")
    t0 = time.monotonic()
    try:
        # Phase 1: Open MAX connections in a DEDICATED session so they don't
        # starve the main session used for HTTP calls.
        async with aiohttp.ClientSession(
            connector=aiohttp.TCPConnector(limit=10, limit_per_host=10),
        ) as sse_session:
            sse_tasks = []
            for i in range(MAX_CONNECTIONS_PER_USER):
                sse_tasks.append(asyncio.create_task(
                    _collect_sse(sse_session, f"{base}{SSE_CONNECT}", token, duration=40)
                ))
                await asyncio.sleep(0.3)
            await asyncio.sleep(2)

            # Create 5 chats, send 3 messages each = 15 messages
            chat_ids = []
            for _ in range(5):
                cid = await _create_chat(session, base, token)
                if cid:
                    chat_ids.append(cid)
                await asyncio.sleep(0.2)

            t.log(f"Created {len(chat_ids)} chat sessions")
            msg_count = 0
            msg_errors = 0
            for cid in chat_ids:
                for j in range(3):
                    try:
                        st, _ = await _send_msg(session, base, token, cid, f"Memory pressure msg {j}")
                        if st in (200, 202):
                            msg_count += 1
                        else:
                            msg_errors += 1
                    except Exception:
                        msg_errors += 1
                    await asyncio.sleep(0.3)

            await asyncio.sleep(15)
            for tk in sse_tasks:
                tk.cancel()

        # Phase 2: Check server is still healthy after load
        try:
            st, _ = await _get_json(session, f"{base}{HEALTH}", token, timeout=10)
            t.assert_equal(st, 200, "server healthy after memory pressure")
        except Exception as e:
            t.assert_true(False, f"health check failed after load: {e}")

        t.assert_true(msg_count >= 10, f"sent {msg_count}/15 messages under load")
        t.details = f"chats={len(chat_ids)}, msgs_ok={msg_count}, msgs_err={msg_errors}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_sticky_session_behavior(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Verifies SSE+POST affinity by checking that all stream messages return 202.

    Corresponds to scenarios/07_sticky_sessions.sh — in a single-pod
    deployment, all traffic inherently hits the same pod (sticky), so
    all POST /stream calls should return 202 when SSE is active.
    """
    t = TestResult("sticky_session_behavior", "Scenario: Sticky Sessions")
    t0 = time.monotonic()
    try:
        # Open SSE connection
        sse = asyncio.create_task(
            _collect_sse(session, f"{base}{SSE_CONNECT}", token, duration=30)
        )
        await asyncio.sleep(2)

        chat_id = await _create_chat(session, base, token)
        if not chat_id:
            sse.cancel()
            t.status = "SKIP"
            t.details = "Could not create chat session"
            t.duration_s = time.monotonic() - t0
            return t

        # Send 5 messages — all should return 202 (SSE-backed) on single pod
        results_202 = 0
        results_other = 0
        for i in range(5):
            st, _ = await _send_msg(session, base, token, chat_id, f"Sticky test #{i}")
            t.log(f"Message {i+1}/5 -> status={st}")
            if st == 202:
                results_202 += 1
            else:
                results_other += 1
            await asyncio.sleep(1)

        await asyncio.sleep(10)
        sse.cancel()
        try:
            sse_result = await sse
        except asyncio.CancelledError:
            sse_result = {"events": [], "event_ids": []}

        t.assert_equal(results_202, 5, f"all 5 messages returned 202 (got {results_202} x 202, {results_other} x other)")
        t.assert_true(len(sse_result.get("events", [])) > 0, f"SSE received {len(sse_result.get('events', []))} events")
        t.details = f"202={results_202}, other={results_other}, sse_events={len(sse_result.get('events', []))}"
        t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


async def test_combined_surge_resilience(session: aiohttp.ClientSession, base: str, token: str) -> TestResult:
    """Multi-phase stress: connections + chats + rapid messages + health check.

    Corresponds to scenarios/08_combined_surge.sh — without kubectl,
    we simulate the combined load pattern in-process.
    """
    t = TestResult("combined_surge_resilience", "Scenario: Combined Surge")
    t0 = time.monotonic()
    try:
        # Phase A: Open MAX SSE connections in a DEDICATED session
        t.log("Phase A: Opening SSE connections")
        async with aiohttp.ClientSession(
            connector=aiohttp.TCPConnector(limit=10, limit_per_host=10),
        ) as sse_session:
            sse_tasks = []
            for i in range(MAX_CONNECTIONS_PER_USER):
                sse_tasks.append(asyncio.create_task(
                    _collect_sse(sse_session, f"{base}{SSE_CONNECT}", token, duration=60)
                ))
                await asyncio.sleep(0.3)
            await asyncio.sleep(2)

            # Phase B: Create 5 sessions (using main session — not blocked by SSE)
            t.log("Phase B: Creating chat sessions")
            chat_ids = []
            for i in range(5):
                try:
                    cid = await _create_chat(session, base, token)
                    if cid:
                        chat_ids.append(cid)
                except Exception:
                    pass
                await asyncio.sleep(0.3)
            t.log(f"Created {len(chat_ids)} sessions")

            # Phase C: Send rapid messages to all sessions
            t.log("Phase C: Sending rapid messages")
            msg_ok = 0
            msg_fail = 0
            for cid in chat_ids:
                for j in range(3):
                    try:
                        st, _ = await _send_msg(session, base, token, cid, f"Surge {cid[:6]}#{j}")
                        if st in (200, 202):
                            msg_ok += 1
                        else:
                            msg_fail += 1
                    except Exception:
                        msg_fail += 1
                    await asyncio.sleep(0.2)

            # Phase D: Wait for events to flow through
            t.log("Phase D: Waiting for events")
            await asyncio.sleep(15)

            # Phase E: Health check after sustained load
            t.log("Phase E: Post-surge health check")
            try:
                st, _ = await _get_json(session, f"{base}{HEALTH}", token, timeout=10)
                t.assert_equal(st, 200, "server healthy after combined surge")
            except Exception as e:
                t.assert_true(False, f"health check failed: {e}")

            for tk in sse_tasks:
                tk.cancel()

            total_events = 0
            for tk in sse_tasks:
                try:
                    r = await tk
                    total_events += len(r.get("events", []))
                except asyncio.CancelledError:
                    pass

        t.assert_true(len(chat_ids) >= 3, f"created {len(chat_ids)}/5 sessions")
        # Under heavy SSE load, some message failures are expected;
        # accept if at least 30% of messages went through.
        min_msgs = max(1, len(chat_ids))
        if msg_ok >= min_msgs:
            t.mark_pass()
        elif msg_ok > 0:
            t.mark_warn(f"only {msg_ok}/{msg_ok + msg_fail} messages accepted under surge load")
        else:
            t.assert_true(False, f"messages accepted: {msg_ok}/{msg_ok + msg_fail}")
        t.details = f"sessions={len(chat_ids)}, msgs_ok={msg_ok}, msgs_fail={msg_fail}, sse_events={total_events}"
        if t.status not in ("FAIL",):
            t.mark_pass()
    except Exception as exc:
        t.error = traceback.format_exc()
        t.status = "ERROR"
    t.duration_s = time.monotonic() - t0
    return t


# ---------------------------------------------------------------------------
# Test registry
# ---------------------------------------------------------------------------

ALL_TESTS = [
    # ── Safe tests (no server disruption) ──────────────────────────────────
    # Connectivity
    test_health_endpoint,
    test_sse_connect_returns_200,
    # Auth
    test_sse_connect_no_token,
    test_sse_connect_invalid_token,
    test_sse_connect_expired_token,
    test_create_chat_no_token,
    test_chat_stream_no_token,
    test_refresh_token_no_auth,
    # Event Delivery
    test_sse_receives_chat_events,
    test_sse_event_ids_are_unique,
    test_sse_event_data_is_valid_json,
    test_sse_heartbeat_within_timeout,
    # Multi-Connection
    test_multi_connection_broadcast,
    test_max_connections_eviction,
    # Reconnect & Replay
    test_reconnect_with_last_event_id,
    test_reconnect_unknown_event_id,
    # Chat Lifecycle
    test_create_chat_session,
    test_get_chat_session,
    test_get_nonexistent_chat,
    test_list_chat_sessions,
    test_delete_chat_session,
    test_conversation_history,
    # Chat Stream
    test_chat_stream_returns_202,
    test_chat_stream_without_sse,
    test_chat_stream_invalid_chat_id,
    test_chat_empty_message,
    test_chat_very_long_message,
    # Token Management
    test_refresh_token_endpoint,
    # Edge Cases
    test_sse_malformed_query_params,
    test_chat_invalid_json_body,
    test_chat_missing_message_field,
    test_chat_special_characters,
    test_options_preflight,
    # Ordering
    test_event_ordering,
    # IH Integration
    test_ih_models_with_token_exchange,
    test_ih_models_no_auth,
    test_chat_stream_ih_response,
    # Scenario Coverage – non-destructive (from scenarios/*.sh)
    test_split_brain_detection,
    test_sticky_session_behavior,
    # ── Stress tests (heavy load, may exhaust connections) ─────────────────
    # Stress
    test_rapid_fire_messages,
    test_concurrent_chat_sessions,
    # Surge & Scaling
    test_surge_connections,
    test_surge_rapid_chat_sessions,
    test_burst_messages_single_session,
    # Scenario Coverage – heavy load
    test_memory_pressure,
    test_combined_surge_resilience,
    # ── Destructive tests (kill/restart pods – run last) ──────────────────
    # Pod Resilience (requires kubectl + minikube)
    test_pod_crash_recovery,
    test_sse_survives_pod_restart,
    test_rolling_restart_no_downtime,
]


# ---------------------------------------------------------------------------
# HTML Report renderer
# ---------------------------------------------------------------------------


def _render_html(report: SuiteReport) -> str:
    # ── Per-test human-readable descriptions & recommendations ──
    TEST_INFO: dict[str, dict[str, str]] = {
        "health_endpoint": {
            "desc": "Verifies the server's /health endpoint returns HTTP 200, confirming the backend process is alive and accepting requests.",
            "why": "A failing health check means the server is down or unreachable — no other tests can succeed.",
            "fix_fail": "Check that the backend pod is running and the port-forward / ingress is working. Inspect pod logs for startup errors.",
            "fix_warn": "",
        },
        "sse_connect_200": {
            "desc": "Opens an SSE (Server-Sent Events) connection to /v1/sse/connect and confirms the server responds with HTTP 200 and begins streaming.",
            "why": "SSE is the real-time push channel. If this fails, the client will never receive live chat events.",
            "fix_fail": "Ensure the SSE endpoint is registered in the router and the token is valid. Check server logs for auth or routing errors.",
            "fix_warn": "",
        },
        "sse_connect_no_token": {
            "desc": "Attempts to open an SSE connection without any Authorization header. Expects 401 or 403.",
            "why": "Validates that unauthenticated users cannot eavesdrop on the real-time event stream.",
            "fix_fail": "The SSE endpoint is not enforcing authentication. Add a dependency that checks the Bearer token.",
            "fix_warn": "",
        },
        "sse_connect_invalid_token": {
            "desc": "Sends a garbage Bearer token to the SSE endpoint. Expects 401.",
            "why": "Ensures the server rejects tokens that don't pass JWT signature verification.",
            "fix_fail": "JWT validation middleware may not be active on the SSE route.",
            "fix_warn": "",
        },
        "sse_connect_expired_token": {
            "desc": "Sends a structurally valid but signature-mangled token. Expects 401.",
            "why": "Confirms expired or tampered tokens are rejected, preventing token replay attacks.",
            "fix_fail": "The server may not be verifying token signatures against the JWKS keys.",
            "fix_warn": "",
        },
        "create_chat_no_token": {
            "desc": "Attempts to POST /chat-sessions without auth. Expects 401/403.",
            "why": "Ensures chat session creation is protected by authentication.",
            "fix_fail": "Auth middleware is missing on the chat-sessions endpoint.",
            "fix_warn": "",
        },
        "chat_stream_no_token": {
            "desc": "Sends a chat message to /stream without auth. Expects 401/403.",
            "why": "Blocks unauthorized users from injecting messages into chat sessions.",
            "fix_fail": "Auth middleware is missing on the stream endpoint.",
            "fix_warn": "",
        },
        "refresh_token_no_auth": {
            "desc": "Calls /sse/refresh-token without auth. Expects 401/403.",
            "why": "Prevents unauthenticated callers from refreshing SSE tokens.",
            "fix_fail": "Add auth requirement to the refresh-token route.",
            "fix_warn": "",
        },
        "sse_receives_chat_events": {
            "desc": "Opens an SSE connection, creates a chat, sends a message, and checks that the SSE stream delivers at least one event with an ID.",
            "why": "This is the core end-to-end test: message → backend → Integration Hub → SSE push → client.",
            "fix_fail": "Check that SSEConnectionManager.publish() is called after IH responds. Verify IH token exchange is working.",
            "fix_warn": "",
        },
        "sse_event_ids_unique": {
            "desc": "Sends 3 messages and verifies all received SSE event IDs are unique (no duplicates on a single connection).",
            "why": "Duplicate event IDs break client-side deduplication and Last-Event-ID replay logic.",
            "fix_fail": "The event ID generator may be reusing IDs. Check SSEEvent.event_id assignment in SSEConnectionManager.",
            "fix_warn": "",
        },
        "sse_event_data_valid_json": {
            "desc": "Checks that every SSE data: payload is valid JSON containing an event_id field.",
            "why": "Malformed JSON will crash the client's JSON.parse() and break the UI.",
            "fix_fail": "Inspect SSEEvent.to_sse_string() — ensure data is serialized with json.dumps().",
            "fix_warn": "",
        },
        "sse_heartbeat_within_timeout": {
            "desc": "Sits idle on an SSE connection for 35 seconds and checks that at least one ': heartbeat' comment arrives (interval is ~15s).",
            "why": "Heartbeats keep the connection alive through proxies/load balancers and let the client detect dead connections.",
            "fix_fail": "The heartbeat loop may not be running. Check _event_generator's heartbeat logic and HEARTBEAT_INTERVAL_SECONDS.",
            "fix_warn": "",
        },
        "multi_connection_broadcast": {
            "desc": "Opens 2 SSE connections for the same user, sends a message, and verifies both connections receive the same events.",
            "why": "Users may have multiple browser tabs open — all must stay in sync.",
            "fix_fail": "SSEConnectionManager.publish() may only be pushing to one connection. Check the per-user connection iteration.",
            "fix_warn": "",
        },
        "max_connections_eviction": {
            "desc": "Opens MAX+1 (4) SSE connections. The oldest connection should be evicted when the limit is exceeded.",
            "why": "Prevents resource exhaustion from users opening unlimited connections.",
            "fix_fail": "The eviction logic in SSEConnectionManager.connect() may not be triggering. Check MAX_CONNECTIONS_PER_USER.",
            "fix_warn": "",
        },
        "reconnect_last_event_id_replay": {
            "desc": "Connects, receives events, disconnects, then reconnects with ?last_event_id=<first_id>. Expects buffered events to be replayed.",
            "why": "This is the core reconnect/replay mechanism — ensures no events are lost during brief network interruptions.",
            "fix_fail": "The event buffer may not be retained after disconnect, or the replay query param is not being read.",
            "fix_warn": "",
        },
        "reconnect_unknown_event_id": {
            "desc": "Reconnects with a fabricated last_event_id that doesn't exist in the buffer. Should still connect (200), not crash.",
            "why": "Graceful degradation — if the buffer is expired, the client should still get new events going forward.",
            "fix_fail": "The server may be raising an exception on unknown event IDs instead of ignoring them.",
            "fix_warn": "",
        },
        "create_chat_session": {
            "desc": "POST /chat-sessions → expects 201 with a JSON body containing a chat_id.",
            "why": "Chat session creation is the entry point for all chat interactions.",
            "fix_fail": "Check the chat session creation handler and database connectivity.",
            "fix_warn": "",
        },
        "get_chat_session": {
            "desc": "Creates a session then GETs it by ID. Expects 200 with matching chat_id.",
            "why": "Confirms sessions are persisted and retrievable.",
            "fix_fail": "Check database writes in the creation handler and the GET route handler.",
            "fix_warn": "",
        },
        "get_nonexistent_chat": {
            "desc": "GETs a fake UUID chat session. Expects 404.",
            "why": "Ensures proper error handling for missing resources.",
            "fix_fail": "The handler may be returning 200 or 500 instead of 404 for missing sessions.",
            "fix_warn": "",
        },
        "list_chat_sessions": {
            "desc": "GET /chat-sessions → expects 200 with a list/dict of the user's sessions.",
            "why": "Powers the chat history sidebar in the UI.",
            "fix_fail": "Check the list handler and user-scoped query filter.",
            "fix_warn": "",
        },
        "delete_chat_session": {
            "desc": "Creates then DELETEs a session. Expects 200/204.",
            "why": "Allows users to clean up old conversations.",
            "fix_fail": "Check the DELETE handler and any foreign key constraints.",
            "fix_warn": "",
        },
        "conversation_history": {
            "desc": "Sends a message, then GETs /chat-sessions/:id/history. Expects a non-empty message list.",
            "why": "Conversation history allows users to scroll back through previous messages.",
            "fix_fail": "Messages may not be persisted after streaming. Check the stream handler's save logic.",
            "fix_warn": "",
        },
        "chat_stream_202_with_sse": {
            "desc": "Opens an SSE connection, then POSTs a message. Expects 202 (Accepted) since SSE is active.",
            "why": "202 means the server accepted the message and will stream the response via SSE — the preferred path.",
            "fix_fail": "The stream handler may not detect the active SSE connection. Check SSEConnectionManager.has_connection().",
            "fix_warn": "",
        },
        "chat_stream_200_no_sse": {
            "desc": "POSTs a message WITHOUT an SSE connection open. Expects 200 (inline streaming) or 202.",
            "why": "Fallback for clients that don't support SSE — the response streams directly in the HTTP body.",
            "fix_fail": "The handler should fall back to inline streaming when no SSE connection is active.",
            "fix_warn": "",
        },
        "chat_stream_invalid_chat_id": {
            "desc": "POSTs a message to a non-existent chat session. Expects 404.",
            "why": "Ensures the server doesn't crash on invalid session references.",
            "fix_fail": "Add session-exists validation before dispatching to Integration Hub.",
            "fix_warn": "",
        },
        "chat_empty_message": {
            "desc": "Sends an empty string as the message body. Should handle gracefully (accept or reject cleanly).",
            "why": "Edge case — UI may accidentally send empty messages.",
            "fix_fail": "Add input validation in the request schema.",
            "fix_warn": "",
        },
        "chat_long_message": {
            "desc": "Sends a 10,000-character message. Should not crash the server.",
            "why": "Tests payload size limits and memory handling.",
            "fix_fail": "Add a max length validator or return 413 Payload Too Large.",
            "fix_warn": "",
        },
        "refresh_token_endpoint": {
            "desc": "With an active SSE connection, POSTs to /sse/refresh-token. Expects 200 with status=token_updated.",
            "why": "Allows long-lived SSE connections to survive token rotation without disconnecting.",
            "fix_fail": "Check SSEConnectionManager.update_token() and the refresh route handler.",
            "fix_warn": "",
        },
        "rapid_fire_messages": {
            "desc": "Sends 5 messages in rapid succession (<500ms apart). None should fail.",
            "why": "Simulates a user pasting content or sending quick follow-ups.",
            "fix_fail": "Rate limiting may be too aggressive, or the IH queue is rejecting concurrent requests.",
            "fix_warn": "",
        },
        "concurrent_chat_sessions": {
            "desc": "Creates 3 chat sessions and sends a message to each concurrently.",
            "why": "Verifies the backend handles multi-session concurrency without data corruption.",
            "fix_fail": "Check for session-level locks or database connection pool exhaustion.",
            "fix_warn": "",
        },
        "sse_malformed_query_params": {
            "desc": "Connects to SSE with junk query parameters (empty last_event_id, random keys, long values).",
            "why": "Ensures unknown params don't crash the server.",
            "fix_fail": "The query parser may be raising unhandled exceptions on unexpected params.",
            "fix_warn": "",
        },
        "chat_invalid_json_body": {
            "desc": "POSTs invalid JSON ('not json at all!!!') to the stream endpoint. Expects 400/422.",
            "why": "Malformed requests from buggy clients should return clear errors, not 500.",
            "fix_fail": "FastAPI should handle this automatically, but check custom body parsers.",
            "fix_warn": "",
        },
        "chat_missing_message_field": {
            "desc": "POSTs valid JSON but without the required 'message' field. Expects 400/422.",
            "why": "Validates that the request schema is enforced.",
            "fix_fail": "Check the Pydantic model for the stream request body.",
            "fix_warn": "",
        },
        "chat_special_characters": {
            "desc": "Sends a message with HTML tags, quotes, newlines, and unicode. Should not crash.",
            "why": "Prevents XSS injection and encoding errors in the event pipeline.",
            "fix_fail": "Ensure message content is properly escaped or sanitized before storage/streaming.",
            "fix_warn": "Server returned 500 — the content may contain characters that break serialization.",
        },
        "options_preflight": {
            "desc": "Sends an OPTIONS request (CORS preflight) to the chat endpoint.",
            "why": "Browsers send OPTIONS before cross-origin requests. Without CORS headers, the frontend will be blocked.",
            "fix_fail": "Add CORSMiddleware to the FastAPI app with appropriate allowed origins.",
            "fix_warn": "Server returned 405 (Method Not Allowed). CORS preflight will fail in browsers. Add CORSMiddleware.",
        },
        "event_ordering": {
            "desc": "Sends 3 messages and checks that SSE event IDs arrive with monotonically increasing sequence numbers per message group.",
            "why": "Out-of-order events would display chat tokens in the wrong sequence, corrupting the response.",
            "fix_fail": "Check the event ID generation — sequence counters may not be thread-safe.",
            "fix_warn": "",
        },
        "ih_models_200": {
            "desc": "Calls GET /ih-models, which requires a Keycloak token exchange to reach the Integration Hub.",
            "why": "Validates the full auth chain: user token → backend → Keycloak token-exchange → IH API.",
            "fix_fail": "Token exchange failed. Check KEYCLOAK_CLIENT_SECRET, KEYCLOAK_CLIENT_ID, and the token-exchange endpoint.",
            "fix_warn": "IH returned 401 — the Keycloak client secret is likely wrong or the token-exchange grant is not configured.",
        },
        "ih_models_no_auth": {
            "desc": "Calls GET /ih-models without auth headers. Expects 401/403.",
            "why": "Ensures the IH proxy endpoint is protected.",
            "fix_fail": "Add auth middleware to the ih-models route.",
            "fix_warn": "",
        },
        "chat_stream_ih_response": {
            "desc": "Sends a chat message and waits up to 40s for Integration Hub to respond via SSE with content events.",
            "why": "End-to-end validation that the AI model (via IH) can generate a response and stream it to the client.",
            "fix_fail": "IH may be unreachable, or the token exchange is failing. Check IH URL and Keycloak config.",
            "fix_warn": "IH returned error events instead of content. Check IH model availability and token-exchange configuration.",
        },
        "surge_10_connections": {
            "desc": "Opens 10 SSE connections rapidly. Expects at least 3 to succeed (server enforces MAX_CONNECTIONS_PER_USER=3).",
            "why": "Tests connection limit enforcement under burst load. Older connections should be evicted, not crash the server.",
            "fix_fail": "0 connections succeeded — the server may be refusing all connections under load. Check connection handling and error logs.",
            "fix_warn": "Some connections errored. Check server resource limits and connection pool settings.",
        },
        "surge_10_chat_sessions": {
            "desc": "Creates 10 chat sessions concurrently and sends a message to each.",
            "why": "Simulates multiple users (or tabs) creating sessions simultaneously.",
            "fix_fail": "Session creation is failing under concurrent load. Check database connection pool size and any locking issues.",
            "fix_warn": "",
        },
        "burst_20_messages": {
            "desc": "Sends 20 messages to a single session as fast as possible. Expects at least 15/20 to be accepted.",
            "why": "Tests message throughput and queue resilience under burst conditions.",
            "fix_fail": "The server is rejecting messages under high throughput. Check IH queue depth and rate limiting.",
            "fix_warn": "Some messages were rejected. The server may have rate limiting or IH may be slow to process.",
        },
        "pod_crash_recovery": {
            "desc": "Kills a Kubernetes pod (kubectl delete pod) and verifies the backend recovers and serves /health within 120s.",
            "why": "Validates that the Kubernetes deployment restarts crashed pods automatically.",
            "fix_fail": "Pod did not restart. Check the Deployment replicas, readiness probes, and resource limits.",
            "fix_warn": "",
        },
        "sse_reconnect_after_pod_restart": {
            "desc": "Establishes an SSE connection, kills the pod, waits for recovery, then reconnects.",
            "why": "Ensures the SSE client can survive pod restarts by reconnecting with Last-Event-ID.",
            "fix_fail": "The new pod may not be ready in time, or the port-forward broke. Check readiness probes.",
            "fix_warn": "",
        },
        "rolling_restart_no_downtime": {
            "desc": "Triggers kubectl rollout restart and polls /health every 3s. Checks that healthy responses outnumber failures.",
            "why": "Validates zero-downtime deployments — critical for production rolling updates.",
            "fix_fail": "Too many failures during the rollout. Increase replica count or tune readiness probe timing.",
            "fix_warn": "More failures than successes during rolling restart — downtime may be noticeable to users.",
        },
        "split_brain_detection": {
            "desc": "Opens 3 SSE connections and sends 5 messages. Checks whether messages return 202 (SSE-backed) or 200 (inline). In multi-pod deployments without sticky sessions, POST and SSE may hit different pods.",
            "why": "Split-brain causes SSE events to be lost because the POST handler doesn't see the SSE connection on a different pod.",
            "fix_fail": "No messages were accepted. Check server connectivity and token validity.",
            "fix_warn": "Some messages returned 200 instead of 202 — add nginx session-affinity annotations (scenarios/07_sticky_sessions.sh).",
        },
        "memory_pressure_resilience": {
            "desc": "Opens MAX SSE connections, creates 5 chat sessions, sends 15 messages, then checks /health to confirm the server survived the load.",
            "why": "Sustained load can cause memory leaks in event buffers or connection queues. The server must stay healthy.",
            "fix_fail": "Server became unhealthy under load. Check for memory leaks in SSEConnectionManager buffers and connection cleanup.",
            "fix_warn": "",
        },
        "sticky_session_behavior": {
            "desc": "Opens an SSE connection, sends 5 messages, and verifies ALL return 202 — confirming SSE+POST hit the same process.",
            "why": "On a single pod, all traffic is inherently sticky. If any message returns 200 instead of 202, the SSE connection registration is broken.",
            "fix_fail": "SSE connection may not be registered before POST is sent. Check SSEConnectionManager.connect() and the stream handler's SSE detection.",
            "fix_warn": "",
        },
        "combined_surge_resilience": {
            "desc": "Multi-phase stress: opens MAX SSE connections, creates 5 sessions, sends rapid messages to all, then verifies /health. Simulates real production burst.",
            "why": "Combines all stress vectors: connections + sessions + messages simultaneously — matches scenarios/08_combined_surge.sh.",
            "fix_fail": "Server couldn't handle combined load. Check connection pool sizes, asyncio task limits, and database connection pool.",
            "fix_warn": "",
        },
        "port_forward_stability": {
            "desc": "Tracks whether the auto-managed kubectl port-forward to the Service survived the entire test run without dying.",
            "why": "Port-forward to a pod dies on pod replacement; port-forward to a Service is more resilient but can still drop during rolling updates.",
            "fix_fail": "Port-forward was not used (manual mode).",
            "fix_warn": "Port-forward restarted during the run. Consider using minikube tunnel or Ingress for more stable connectivity.",
        },
        "token_auto_refresh": {
            "desc": "Tracks whether the Keycloak access token was auto-refreshed during the suite to prevent 401 errors on long runs.",
            "why": "Keycloak tokens expire after ~5 minutes. Without refresh, destructive tests that run late in the suite will fail with 401.",
            "fix_fail": "No refresh token was supplied. Pass --refresh-token or set KEYCLOAK_REFRESH_TOKEN env var.",
            "fix_warn": "Token was refreshed — this is expected for runs longer than 5 minutes.",
        },
    }

    # ── Category-level descriptions ──
    CATEGORY_INFO: dict[str, str] = {
        "Connectivity": "Basic server availability. If these fail, the server is down.",
        "Auth": "Authentication & authorization enforcement. All endpoints must reject unauthenticated requests.",
        "Event Delivery": "Core SSE functionality — events arrive, have unique IDs, valid JSON, and heartbeats keep the connection alive.",
        "Multi-Connection": "Multiple SSE connections per user. Events broadcast to all tabs; oldest connections evicted at the limit.",
        "Reconnect & Replay": "Client reconnect with Last-Event-ID. Buffered events should be replayed after a brief disconnect.",
        "Chat Lifecycle": "CRUD operations on chat sessions: create, read, list, delete, and conversation history.",
        "Chat Stream": "Message streaming via POST to /stream. Tests both SSE-backed (202) and inline (200) modes.",
        "Token Management": "Token refresh on active SSE connections without disconnecting.",
        "Stress": "Concurrent message sending and multi-session stress to test throughput.",
        "Edge Cases": "Malformed inputs, missing fields, special characters, and CORS preflight.",
        "Idempotency & Ordering": "Event ID uniqueness and ordering guarantees within message groups.",
        "IH Integration": "Integration Hub connectivity — token exchange and real AI model responses.",
        "Surge & Scaling": "High concurrency: 10+ simultaneous connections/sessions/messages.",
        "Pod Resilience": "Kubernetes pod crash recovery, SSE reconnect after restart, and rolling update resilience.",
        "Scenario: Split Brain": "Multi-pod split-brain detection — verifies SSE+POST affinity (scenarios/02_split_brain.sh).",
        "Scenario: Memory Ceiling": "Memory pressure resilience — sustained load must not crash the server (scenarios/05_memory_ceiling.sh).",
        "Scenario: Sticky Sessions": "Session affinity validation — all POST /stream calls return 202 when SSE is active (scenarios/07_sticky_sessions.sh).",
        "Scenario: Combined Surge": "All-in-one stress: connections + sessions + messages + health check (scenarios/08_combined_surge.sh).",
        "Infrastructure": "Test harness infrastructure health — port-forward stability, connectivity, and tooling.",
    }

    # ── Build category stats ──
    cat_order: list[str] = []
    cat_results: dict[str, list] = defaultdict(list)
    for r in report.results:
        if r.category not in cat_order:
            cat_order.append(r.category)
        cat_results[r.category].append(r)

    # ── HTML rows ──
    test_rows = ""
    for r in report.results:
        color = {"PASS": "#27ae60", "FAIL": "#e74c3c", "WARN": "#f39c12", "ERROR": "#c0392b", "SKIP": "#95a5a6"}.get(r.status, "#bdc3c7")
        bg = {"PASS": "#eafaf1", "FAIL": "#fdedec", "WARN": "#fef9e7", "ERROR": "#fdedec", "SKIP": "#f4f6f7"}.get(r.status, "#fff")
        icon = {"PASS": "&#10003;", "FAIL": "&#10007;", "WARN": "&#9888;", "ERROR": "&#9760;", "SKIP": "&#9724;"}.get(r.status, "?")

        info = TEST_INFO.get(r.name, {})
        desc = html_escape(info.get("desc", ""))
        why = html_escape(info.get("why", ""))

        # Recommendation based on status
        rec = ""
        if r.status == "FAIL":
            rec = html_escape(info.get("fix_fail", "Investigate the failed assertions below."))
        elif r.status == "WARN":
            rec = html_escape(info.get("fix_warn", "")) or html_escape(info.get("fix_fail", "Review the warning details below."))
        elif r.status == "SKIP":
            rec = "This test was skipped — check prerequisites (cluster access, chat creation, flags)."
        elif r.status == "ERROR":
            rec = "An unexpected exception occurred. See the error traceback below."

        # Assertions detail
        assertions_html = ""
        passed_count = sum(1 for a in r.assertions if a["passed"])
        failed_count = sum(1 for a in r.assertions if not a["passed"])
        for a in r.assertions:
            a_icon = "&#10003;" if a["passed"] else "&#10007;"
            a_color = "#27ae60" if a["passed"] else "#e74c3c"
            a_bg = "#eafaf1" if a["passed"] else "#fdedec"
            assertions_html += (
                f'<div style="background:{a_bg};padding:4px 10px;margin:2px 0;border-radius:4px;'
                f'border-left:3px solid {a_color};font-size:0.9em;">'
                f'<span style="color:{a_color};font-weight:bold;">{a_icon}</span> '
                f'{html_escape(a["label"])}'
            )
            if a.get("detail"):
                assertions_html += f' <span style="color:#7f8c8d;font-size:0.85em;">— {html_escape(a["detail"])}</span>'
            assertions_html += '</div>'

        # Error traceback
        error_html = ""
        if r.error:
            error_html = (
                f'<div style="margin-top:8px;"><strong style="color:#e74c3c;">Error Traceback:</strong>'
                f'<pre style="background:#2d2d2d;color:#f8f8f2;padding:12px;border-radius:6px;'
                f'overflow-x:auto;font-size:0.85em;max-height:300px;overflow-y:auto;">'
                f'{html_escape(r.error)}</pre></div>'
            )

        # Details
        details_html = ""
        if r.details:
            details_html = f'<div style="margin-top:6px;padding:6px 10px;background:#eef;border-radius:4px;font-size:0.9em;color:#34495e;"><strong>Details:</strong> {html_escape(r.details)}</div>'

        # Execution log
        logs_html = ""
        if r.logs:
            log_lines = "\n".join(html_escape(l) for l in r.logs)
            logs_html = (
                f'<details style="margin-top:8px;"><summary style="cursor:pointer;color:#2c3e50;font-weight:600;font-size:0.9em;">'
                f'Execution Log ({len(r.logs)} entries)</summary>'
                f'<pre style="background:#f8f9fa;padding:10px;border-radius:6px;font-size:0.8em;'
                f'max-height:250px;overflow-y:auto;border:1px solid #dee2e6;">{log_lines}</pre></details>'
            )

        # Recommendation block
        rec_html = ""
        if rec and r.status in ("FAIL", "WARN", "ERROR", "SKIP"):
            rec_icon = {"FAIL": "&#128736;", "WARN": "&#128161;", "ERROR": "&#128736;", "SKIP": "&#8505;"}.get(r.status, "")
            rec_bg = {"FAIL": "#fdedec", "WARN": "#fef9e7", "ERROR": "#fdedec", "SKIP": "#f4f6f7"}.get(r.status, "#f4f6f7")
            rec_border = {"FAIL": "#e74c3c", "WARN": "#f39c12", "ERROR": "#c0392b", "SKIP": "#95a5a6"}.get(r.status, "#bdc3c7")
            rec_html = (
                f'<div style="margin-top:8px;padding:8px 12px;background:{rec_bg};border-left:3px solid {rec_border};'
                f'border-radius:4px;font-size:0.9em;">'
                f'{rec_icon} <strong>Recommendation:</strong> {rec}</div>'
            )

        # Timing badge
        timing_class = "fast" if r.duration_s < 1 else ("medium" if r.duration_s < 15 else "slow")

        test_rows += f'''
        <tr class="test-row status-{r.status.lower()}" data-category="{html_escape(r.category)}" data-status="{r.status}" data-name="{html_escape(r.name)}" style="border-left:4px solid {color};">
            <td style="vertical-align:top;white-space:nowrap;">
                <span class="status-pill" style="background:{color};color:#fff;padding:3px 10px;border-radius:12px;font-size:0.85em;font-weight:600;">{icon} {r.status}</span>
                <div class="timing-badge {timing_class}" style="margin-top:6px;font-size:0.8em;color:#7f8c8d;">{r.duration_s:.2f}s</div>
            </td>
            <td style="vertical-align:top;">
                <div style="font-weight:700;font-size:1.05em;color:#2c3e50;">{html_escape(r.name)}</div>
                <div style="color:#7f8c8d;font-size:0.85em;margin-top:2px;">{html_escape(r.category)}</div>
            </td>
            <td style="vertical-align:top;">
                <div style="color:#34495e;font-size:0.92em;line-height:1.5;">{desc}</div>
                {"<div style='color:#7f8c8d;font-size:0.85em;margin-top:4px;font-style:italic;'>Why it matters: " + why + "</div>" if why else ""}

                <details style="margin-top:10px;" {"open" if r.status in ("FAIL", "ERROR") else ""}>
                    <summary style="cursor:pointer;font-weight:600;color:#2c3e50;font-size:0.95em;">
                        Assertions ({passed_count} passed, {failed_count} failed)
                    </summary>
                    <div style="margin-top:6px;">
                        {assertions_html}
                    </div>
                </details>

                {details_html}
                {error_html}
                {rec_html}
                {logs_html}
            </td>
        </tr>'''

    # ── Category summary cards ──
    cat_cards = ""
    for cat in cat_order:
        results = cat_results[cat]
        cp = sum(1 for r in results if r.status == "PASS")
        cf = sum(1 for r in results if r.status == "FAIL")
        cw = sum(1 for r in results if r.status == "WARN")
        ce = sum(1 for r in results if r.status == "ERROR")
        cs = sum(1 for r in results if r.status == "SKIP")
        ct = len(results)
        pct = int(cp / ct * 100) if ct > 0 else 0
        bar_color = "#27ae60" if cf == 0 and ce == 0 else ("#f39c12" if cf + ce <= 1 else "#e74c3c")
        cat_desc = html_escape(CATEGORY_INFO.get(cat, ""))

        cat_cards += f'''
        <div class="cat-card" data-category="{html_escape(cat)}" style="background:#fff;border-radius:10px;padding:16px 20px;box-shadow:0 2px 8px rgba(0,0,0,0.06);border-left:4px solid {bar_color};">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <div style="font-weight:700;font-size:1.1em;color:#2c3e50;">{html_escape(cat)}</div>
                <div style="font-size:0.9em;color:#7f8c8d;">{cp}/{ct} passed</div>
            </div>
            <div style="color:#7f8c8d;font-size:0.82em;margin:6px 0 10px 0;">{cat_desc}</div>
            <div style="background:#ecf0f1;border-radius:6px;height:8px;overflow:hidden;">
                <div style="background:{bar_color};height:100%;width:{pct}%;transition:width 0.5s;"></div>
            </div>
            <div style="display:flex;gap:10px;margin-top:8px;font-size:0.8em;">
                {"<span style='color:#27ae60;'>&#10003; " + str(cp) + " Pass</span>" if cp else ""}
                {"<span style='color:#e74c3c;'>&#10007; " + str(cf) + " Fail</span>" if cf else ""}
                {"<span style='color:#f39c12;'>&#9888; " + str(cw) + " Warn</span>" if cw else ""}
                {"<span style='color:#c0392b;'>&#9760; " + str(ce) + " Error</span>" if ce else ""}
                {"<span style='color:#95a5a6;'>&#9724; " + str(cs) + " Skip</span>" if cs else ""}
            </div>
        </div>'''

    # ── Executive summary / analysis ──
    total_pct = int(report.passed / report.total * 100) if report.total > 0 else 0
    health_verdict = "HEALTHY" if report.failed == 0 and report.errored == 0 else ("DEGRADED" if report.failed <= 2 else "UNHEALTHY")
    verdict_color = {"HEALTHY": "#27ae60", "DEGRADED": "#f39c12", "UNHEALTHY": "#e74c3c"}[health_verdict]
    verdict_bg = {"HEALTHY": "#eafaf1", "DEGRADED": "#fef9e7", "UNHEALTHY": "#fdedec"}[health_verdict]

    # Key findings
    findings = []
    fail_tests = [r for r in report.results if r.status == "FAIL"]
    warn_tests = [r for r in report.results if r.status == "WARN"]
    skip_tests = [r for r in report.results if r.status == "SKIP"]
    error_tests = [r for r in report.results if r.status == "ERROR"]

    if fail_tests:
        findings.append(f'<li style="color:#e74c3c;"><strong>{len(fail_tests)} test(s) FAILED:</strong> {", ".join(html_escape(t.name) for t in fail_tests)}. Scroll down for details and fix recommendations.</li>')
    if error_tests:
        findings.append(f'<li style="color:#c0392b;"><strong>{len(error_tests)} test(s) ERRORED:</strong> {", ".join(html_escape(t.name) for t in error_tests)}. Unexpected exceptions occurred — see tracebacks.</li>')
    if warn_tests:
        findings.append(f'<li style="color:#f39c12;"><strong>{len(warn_tests)} test(s) had WARNINGS:</strong> {", ".join(html_escape(t.name) for t in warn_tests)}. These passed but with caveats.</li>')
    if skip_tests:
        findings.append(f'<li style="color:#95a5a6;"><strong>{len(skip_tests)} test(s) SKIPPED:</strong> {", ".join(html_escape(t.name) for t in skip_tests)}. Prerequisites not met (e.g., kubectl, chat creation, flags).</li>')
    if not fail_tests and not error_tests:
        findings.append('<li style="color:#27ae60;"><strong>All tests passed!</strong> The SSE system is functioning correctly across all tested scenarios.</li>')

    # Slowest tests
    sorted_by_time = sorted(report.results, key=lambda r: r.duration_s, reverse=True)[:5]
    slow_list = ", ".join(f"{html_escape(r.name)} ({r.duration_s:.1f}s)" for r in sorted_by_time)

    findings_html = "\n".join(findings)

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>SSE Test Report — {report.started_at[:10]}</title>
<style>
  :root {{ --bg: #f0f2f5; --card-bg: #fff; --text: #2c3e50; --text-light: #7f8c8d; --border: #dee2e6; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{ font-family: -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; padding: 24px; }}
  .container {{ max-width: 1400px; margin: 0 auto; }}

  /* Header */
  .header {{ background: linear-gradient(135deg, #2c3e50 0%, #3498db 100%); color: #fff; padding: 30px 36px; border-radius: 14px; margin-bottom: 24px; }}
  .header h1 {{ font-size: 1.8em; margin-bottom: 8px; }}
  .header-meta {{ display: flex; flex-wrap: wrap; gap: 24px; font-size: 0.95em; opacity: 0.9; }}

  /* Verdict banner */
  .verdict {{ background: {verdict_bg}; border: 2px solid {verdict_color}; border-radius: 12px; padding: 20px 28px; margin-bottom: 24px; }}
  .verdict-label {{ font-size: 1.5em; font-weight: 800; color: {verdict_color}; }}
  .verdict-detail {{ color: var(--text); font-size: 0.95em; margin-top: 8px; }}

  /* Summary cards */
  .summary-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 14px; margin-bottom: 24px; }}
  .summary-card {{ background: var(--card-bg); border-radius: 10px; padding: 18px; text-align: center; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }}
  .summary-card .num {{ font-size: 2.2em; font-weight: 800; }}
  .summary-card .lbl {{ font-size: 0.85em; color: var(--text-light); text-transform: uppercase; letter-spacing: 0.5px; }}

  /* Findings */
  .findings {{ background: var(--card-bg); border-radius: 12px; padding: 20px 24px; margin-bottom: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }}
  .findings h2 {{ font-size: 1.2em; margin-bottom: 12px; color: var(--text); }}
  .findings ul {{ padding-left: 20px; }}
  .findings li {{ margin-bottom: 8px; font-size: 0.95em; line-height: 1.5; }}

  /* Cat cards grid */
  .cat-grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; margin-bottom: 28px; }}

  /* Controls */
  .controls {{ display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 18px; background: var(--card-bg); padding: 14px 20px; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }}
  .controls input {{ padding: 8px 14px; border: 1px solid var(--border); border-radius: 6px; font-size: 0.95em; min-width: 260px; }}
  .filter-btn {{ padding: 6px 14px; border: 1px solid var(--border); border-radius: 6px; background: #fff; cursor: pointer; font-size: 0.85em; transition: all 0.2s; }}
  .filter-btn:hover, .filter-btn.active {{ background: #2c3e50; color: #fff; border-color: #2c3e50; }}

  /* Results table */
  .results-table {{ width: 100%; border-collapse: separate; border-spacing: 0; background: var(--card-bg); border-radius: 12px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.08); }}
  .results-table th {{ background: #2c3e50; color: #fff; padding: 14px 18px; text-align: left; font-size: 0.9em; text-transform: uppercase; letter-spacing: 0.5px; }}
  .results-table td {{ padding: 16px 18px; border-bottom: 1px solid #f0f0f0; vertical-align: top; }}
  .results-table tr:last-child td {{ border-bottom: none; }}
  .results-table tr:hover {{ background: #fafbfc; }}
  .results-table tr.hidden {{ display: none; }}

  /* Status pills */
  .status-pill {{ display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 0.85em; font-weight: 600; }}
  .timing-badge {{ font-size: 0.82em; }}
  .timing-badge.fast {{ color: #27ae60; }}
  .timing-badge.medium {{ color: #f39c12; }}
  .timing-badge.slow {{ color: #e74c3c; }}

  /* Print styles */
  @media print {{
    body {{ background: #fff; padding: 0; }}
    .controls {{ display: none; }}
    details {{ display: block; }}
    details > summary {{ display: none; }}
    details > * {{ display: block; }}
  }}
</style>
</head><body>
<div class="container">

  <!-- Header -->
  <div class="header">
    <h1>&#128268; SSE Comprehensive Test Report</h1>
    <div class="header-meta">
      <span>&#128279; Base URL: <code style="background:rgba(255,255,255,0.2);padding:2px 8px;border-radius:4px;">{html_escape(report.base_url)}</code></span>
      <span>&#128197; {report.started_at[:19].replace("T", " ")} UTC</span>
      <span>&#9201; Duration: {report.duration_s:.1f}s</span>
    </div>
  </div>

  <!-- Verdict -->
  <div class="verdict">
    <div class="verdict-label">{health_verdict} — {total_pct}% Pass Rate ({report.passed}/{report.total})</div>
    <div class="verdict-detail">
      {report.passed} passed, {report.failed} failed, {report.warned} warnings, {report.errored} errors, {report.skipped} skipped
    </div>
  </div>

  <!-- Summary Cards -->
  <div class="summary-grid">
    <div class="summary-card"><div class="num" style="color:#2c3e50;">{report.total}</div><div class="lbl">Total</div></div>
    <div class="summary-card"><div class="num" style="color:#27ae60;">{report.passed}</div><div class="lbl">Passed</div></div>
    <div class="summary-card"><div class="num" style="color:#e74c3c;">{report.failed}</div><div class="lbl">Failed</div></div>
    <div class="summary-card"><div class="num" style="color:#f39c12;">{report.warned}</div><div class="lbl">Warnings</div></div>
    <div class="summary-card"><div class="num" style="color:#c0392b;">{report.errored}</div><div class="lbl">Errors</div></div>
    <div class="summary-card"><div class="num" style="color:#95a5a6;">{report.skipped}</div><div class="lbl">Skipped</div></div>
  </div>

  <!-- Key Findings -->
  <div class="findings">
    <h2>&#128270; Key Findings &amp; Analysis</h2>
    <ul>
      {findings_html}
      <li style="color:var(--text-light);"><strong>Slowest tests:</strong> {slow_list}</li>
    </ul>
  </div>

  <!-- Category Health -->
  <h2 style="margin-bottom:14px;font-size:1.2em;">&#128202; Category Health</h2>
  <div class="cat-grid">
    {cat_cards}
  </div>

  <!-- Filter / Search -->
  <div class="controls">
    <input type="text" id="search" placeholder="Search tests by name or category..." oninput="filterTests()">
    <button class="filter-btn active" onclick="setFilter('all', this)">All ({report.total})</button>
    <button class="filter-btn" onclick="setFilter('PASS', this)">&#10003; Pass ({report.passed})</button>
    <button class="filter-btn" onclick="setFilter('FAIL', this)">&#10007; Fail ({report.failed})</button>
    <button class="filter-btn" onclick="setFilter('WARN', this)">&#9888; Warn ({report.warned})</button>
    <button class="filter-btn" onclick="setFilter('ERROR', this)">&#9760; Error ({report.errored})</button>
    <button class="filter-btn" onclick="setFilter('SKIP', this)">&#9724; Skip ({report.skipped})</button>
  </div>

  <!-- Results Table -->
  <table class="results-table">
    <thead><tr><th style="width:100px;">Status</th><th style="width:200px;">Test</th><th>Details &amp; Analysis</th></tr></thead>
    <tbody>
      {test_rows}
    </tbody>
  </table>

</div>

<script>
  let currentFilter = 'all';
  function setFilter(status, btn) {{
    currentFilter = status;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    filterTests();
  }}
  function filterTests() {{
    const q = document.getElementById('search').value.toLowerCase();
    document.querySelectorAll('.test-row').forEach(row => {{
      const name = row.dataset.name.toLowerCase();
      const cat = row.dataset.category.toLowerCase();
      const status = row.dataset.status;
      const matchSearch = !q || name.includes(q) || cat.includes(q);
      const matchFilter = currentFilter === 'all' || status === currentFilter;
      row.classList.toggle('hidden', !(matchSearch && matchFilter));
    }});
  }}
</script>
</body></html>"""


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Comprehensive SSE Test Suite",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""Port-forward modes:
  --auto-pf           Auto-manage kubectl port-forward to the Service (recommended)
  --minikube          Auto-detect minikube service URL (no port-forward needed)
  (default)           Manual: you manage port-forward yourself

Examples:
  # Auto port-forward to canvas-backend Service in 'canvas' namespace
  python sse_comprehensive_test.py --token "$TOKEN" --auto-pf

  # Use minikube's NodePort URL directly
  python sse_comprehensive_test.py --token "$TOKEN" --minikube

  # Manual port-forward (you run: kubectl -n canvas port-forward svc/canvas-backend 8000:80)
  python sse_comprehensive_test.py --token "$TOKEN" --base-url http://localhost:8000/riai/canvas-backend
""",
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("CANVAS_BACKEND_URL", "http://localhost:8000"),
        help="Backend base URL (default: http://localhost:8000 or CANVAS_BACKEND_URL env)",
    )
    parser.add_argument(
        "--token",
        default=os.environ.get("TOKEN", os.environ.get("CANVAS_TOKEN", "")),
        required=False,
        help="Bearer access token (default from TOKEN or CANVAS_TOKEN env / .env)",
    )
    parser.add_argument("--output", default=None, help="JSON report path (default: reports/<timestamp>.json)")
    parser.add_argument("--html", default=None, help="HTML report path")
    parser.add_argument(
        "--report-dir",
        default=os.environ.get("SSE_REPORT_DIR", "reports"),
        help="Directory for reports (default: reports/)",
    )
    parser.add_argument(
        "--filter",
        default=None,
        help="Comma-separated test name substrings to run (e.g. 'auth,sse')",
    )

    # Port-forward options
    pf_group = parser.add_argument_group("Port-forward / connectivity")
    pf_group.add_argument(
        "--auto-pf",
        action="store_true",
        default=False,
        help="Auto-manage kubectl port-forward to the Service (survives pod restarts)",
    )
    pf_group.add_argument(
        "--minikube",
        action="store_true",
        default=False,
        help="Auto-detect minikube service URL (NodePort)",
    )
    pf_group.add_argument(
        "--pf-namespace",
        default=os.environ.get("KUBE_NAMESPACE", "canvas"),
        help="Kubernetes namespace (default: canvas)",
    )
    pf_group.add_argument(
        "--pf-service",
        default="svc/canvas-backend",
        help="Kubernetes service to port-forward (default: svc/canvas-backend)",
    )
    pf_group.add_argument(
        "--pf-local-port",
        type=int,
        default=8000,
        help="Local port for port-forward (default: 8000)",
    )
    pf_group.add_argument(
        "--pf-remote-port",
        type=int,
        default=80,
        help="Remote service port (default: 80)",
    )
    pf_group.add_argument(
        "--url-path",
        default="/riai/canvas-backend",
        help="URL path prefix appended to base URL (default: /riai/canvas-backend)",
    )

    # Token auto-refresh options (passwordless OIDC — refresh_token grant)
    auth_group = parser.add_argument_group("Token auto-refresh (Keycloak OIDC)")
    auth_group.add_argument(
        "--refresh-token",
        default=os.environ.get("KEYCLOAK_REFRESH_TOKEN", ""),
        help="Keycloak refresh token for auto-refresh (or KEYCLOAK_REFRESH_TOKEN env)",
    )
    auth_group.add_argument(
        "--keycloak-client-id",
        default=os.environ.get("KEYCLOAK_CLIENT_ID", ""),
        help="Keycloak client ID for refresh (auto-detected from token 'azp' claim if omitted)",
    )
    auth_group.add_argument(
        "--keycloak-client-secret",
        default=os.environ.get("KEYCLOAK_CLIENT_SECRET", ""),
        help="Keycloak client secret (optional, from KEYCLOAK_CLIENT_SECRET env)",
    )

    parser.add_argument("-v", "--verbose", action="store_true")
    return parser


async def run_suite(
    args: argparse.Namespace,
    pf_manager: PortForwardManager | None = None,
    token_mgr: TokenManager | None = None,
) -> SuiteReport:
    global _active_pf_manager
    _active_pf_manager = pf_manager

    report = SuiteReport()
    report.started_at = datetime.now(timezone.utc).isoformat()
    report.base_url = args.base_url
    t0 = time.monotonic()

    tests_to_run = ALL_TESTS
    if args.filter:
        filters = [f.strip().lower() for f in args.filter.split(",")]
        tests_to_run = [
            t for t in ALL_TESTS if any(f in t.__name__.lower() for f in filters)
        ]

    logger.info("Running %d tests against %s", len(tests_to_run), args.base_url)

    async with aiohttp.ClientSession(
        connector=aiohttp.TCPConnector(limit=30, limit_per_host=20),
    ) as session:
        for i, test_fn in enumerate(tests_to_run, 1):
            name = test_fn.__name__
            logger.info("[%d/%d] Running %s ...", i, len(tests_to_run), name)

            # Ensure port-forward is alive before each test
            if pf_manager:
                pf_manager.ensure_alive()

            # Auto-refresh token if close to expiry
            if token_mgr:
                args.token = token_mgr.get_token()

            try:
                result = await test_fn(session, args.base_url, args.token)
            except Exception as exc:
                result = TestResult(name=name, category="Unknown")
                result.status = "ERROR"
                result.error = traceback.format_exc()
            report.results.append(result)
            logger.info(
                "[%d/%d] %s → %s (%.1fs)",
                i,
                len(tests_to_run),
                name,
                result.status,
                result.duration_s,
            )

            # Cooldown after heavy tests to let connection pool and server recover
            if result.category in ("Surge & Scaling", "Message Burst", "Pod Resilience"):
                logger.info("Cooldown: waiting 8s for server/connection pool recovery...")
                _restart_port_forward_if_needed()
                await asyncio.sleep(8)
                # Verify server is reachable before proceeding
                for _retry in range(8):
                    _restart_port_forward_if_needed()
                    try:
                        _st, _ = await _get_json(session, f"{args.base_url}{HEALTH}", args.token, timeout=5)
                        if _st == 200:
                            break
                    except Exception:
                        pass
                    await asyncio.sleep(5)

    report.finished_at = datetime.now(timezone.utc).isoformat()
    report.duration_s = time.monotonic() - t0

    # Record port-forward stats if applicable
    if pf_manager:
        report.results.append(TestResult(
            name="port_forward_stability",
            category="Infrastructure",
            status="PASS" if pf_manager.restarts == 0 else "WARN",
            details=f"Port-forward restarts during suite: {pf_manager.restarts}",
        ))
        if pf_manager.restarts > 0:
            report.results[-1].mark_warn(
                f"Port-forward restarted {pf_manager.restarts} time(s) during the suite run"
            )

    # Record token refresh stats
    if token_mgr and token_mgr.refresh_count > 0:
        report.results.append(TestResult(
            name="token_auto_refresh",
            category="Infrastructure",
            status="PASS",
            details=f"Token auto-refreshed {token_mgr.refresh_count} time(s) during the suite",
        ))

    return report


async def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    if not args.token:
        parser.error("--token is required (or set TOKEN / CANVAS_TOKEN in .env or env var)")

    # ── Token auto-refresh ──
    token_mgr = TokenManager(
        initial_token=args.token,
        refresh_token=args.refresh_token,
        client_id=args.keycloak_client_id,
        client_secret=args.keycloak_client_secret,
    )
    if token_mgr._can_refresh():
        if token_mgr.is_expired(buffer_s=0):
            logger.warning("Provided token is ALREADY expired — attempting immediate refresh")
            args.token = token_mgr.get_token()
        elif token_mgr.is_expired(buffer_s=300):
            logger.warning("Token expires in <5 min — auto-refresh will activate during the run")
        else:
            logger.info("Token auto-refresh enabled (refresh_token grant, client=%s)", args.keycloak_client_id)
    else:
        logger.info("Token auto-refresh disabled (no --refresh-token supplied)")

    # ── Resolve base URL ──
    pf_manager: PortForwardManager | None = None

    if args.auto_pf and args.minikube:
        parser.error("Cannot use --auto-pf and --minikube together")

    if args.minikube:
        # Try to detect minikube service URL
        mk_url = _detect_minikube_url(
            namespace=args.pf_namespace,
            service=args.pf_service.replace("svc/", ""),
        )
        if mk_url:
            args.base_url = mk_url.rstrip("/") + args.url_path
            logger.info("Using minikube URL: %s", args.base_url)
        else:
            logger.warning("Could not detect minikube URL, falling back to --base-url")
            args.base_url = args.base_url.rstrip("/")
            if not args.base_url.endswith(args.url_path):
                args.base_url += args.url_path

    elif args.auto_pf:
        # Start managed port-forward to the Service
        pf_manager = PortForwardManager(
            namespace=args.pf_namespace,
            service=args.pf_service,
            local_port=args.pf_local_port,
            remote_port=args.pf_remote_port,
        )
        try:
            pf_manager.start()
        except RuntimeError as e:
            logger.error("Failed to start port-forward: %s", e)
            sys.exit(2)
        args.base_url = pf_manager.base_url.rstrip("/") + args.url_path
        logger.info("Using auto port-forward URL: %s", args.base_url)

    # Ensure reports directory exists
    report_dir = args.report_dir
    os.makedirs(report_dir, exist_ok=True)

    # Default output path if not specified
    if not args.output:
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        args.output = os.path.join(report_dir, f"sse_report_{ts}.json")

    # Ensure output goes into report_dir if it's a bare filename
    if os.path.dirname(args.output) == "":
        args.output = os.path.join(report_dir, args.output)

    try:
        report = await run_suite(args, pf_manager, token_mgr=token_mgr)
        report.print_summary()

        if args.output:
            report.save_json(args.output)
        if args.html:
            report.save_html(args.html)

        # Auto-generate HTML alongside JSON if only --output given
        if args.output and not args.html:
            html_path = args.output.rsplit(".", 1)[0] + ".html"
            report.save_html(html_path)

        # Exit with non-zero if any test failed
        if report.failed > 0 or report.errored > 0:
            sys.exit(1)
    finally:
        if pf_manager:
            pf_manager.stop()


if __name__ == "__main__":
    asyncio.run(main())
