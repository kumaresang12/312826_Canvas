#!/usr/bin/env python3
"""SSE Load Simulation Harness.

Drives multiplexed SSE connections and chat messages against the
canvas-backend to measure resilience under K8s failure scenarios.

Usage:
    # Basic SSE connection test (open 5 connections, hold 60s)
    python sse_sim.py connect --token $TOKEN --connections 5 --duration 60

    # Send chat messages while SSE is connected
    python sse_sim.py chat --token $TOKEN --connections 2 --messages 10

    # Split-brain test: multiple connections, verify 202 vs 200
    python sse_sim.py split-brain --token $TOKEN --connections 3 --messages 5

    # Reconnect + replay: disconnect, reconnect with last_event_id
    python sse_sim.py reconnect --token $TOKEN --messages 5

    # Full surge: ramp up connections, send messages, report stats
    python sse_sim.py surge --token $TOKEN --users 10 --connections-per-user 2 --messages 20 --duration 120

Environment:
    CANVAS_BACKEND_URL  Base URL of the backend (default: http://localhost:8000)
    CANVAS_TOKEN        Access token (alternative to --token)
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import random
import string
import sys
import time
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import aiohttp

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

DEFAULT_BASE_URL = "http://localhost:8000"
# Server uses `/v1` (router prefix). Match the backend API prefix here.
API_PREFIX = "/v1"
SSE_CONNECT_PATH = f"{API_PREFIX}/sse/connect"
CHAT_CREATE_PATH = f"{API_PREFIX}/chat-sessions"
CHAT_STREAM_PATH = f"{API_PREFIX}/chat-sessions/{{chat_id}}/stream"

logger = logging.getLogger("sse_sim")


# ---------------------------------------------------------------------------
# Metrics collection
# ---------------------------------------------------------------------------


@dataclass
class SSEMetrics:
    """Collects metrics for a single SSE connection."""

    connection_id: str
    connected_at: float = 0.0
    disconnected_at: float = 0.0
    events_received: int = 0
    heartbeats_received: int = 0
    reconnect_count: int = 0
    last_event_id: str | None = None
    errors: list[str] = field(default_factory=list)
    event_ids: list[str] = field(default_factory=list)


@dataclass
class ChatMetrics:
    """Collects metrics for a single chat message send."""

    chat_id: str
    message_index: int
    status_code: int = 0
    response_body: str = ""
    sent_at: float = 0.0
    responded_at: float = 0.0
    latency_ms: float = 0.0
    is_202: bool = False
    error: str | None = None


@dataclass
class SimulationReport:
    """Aggregated report for a simulation run."""

    scenario: str
    started_at: str = ""
    finished_at: str = ""
    duration_seconds: float = 0.0
    sse_connections: list[SSEMetrics] = field(default_factory=list)
    chat_results: list[ChatMetrics] = field(default_factory=list)
    summary: dict[str, Any] = field(default_factory=dict)

    def compute_summary(self) -> None:
        total_events = sum(m.events_received for m in self.sse_connections)
        total_heartbeats = sum(m.heartbeats_received for m in self.sse_connections)
        total_errors = sum(len(m.errors) for m in self.sse_connections)
        total_reconnects = sum(m.reconnect_count for m in self.sse_connections)

        chat_202 = sum(1 for c in self.chat_results if c.is_202)
        chat_200 = sum(1 for c in self.chat_results if c.status_code == 200)
        chat_errors = sum(1 for c in self.chat_results if c.error)
        avg_latency = (
            sum(c.latency_ms for c in self.chat_results) / len(self.chat_results)
            if self.chat_results
            else 0
        )

        # Dedup check: look for duplicate event IDs across connections
        all_event_ids: list[str] = []
        for m in self.sse_connections:
            all_event_ids.extend(m.event_ids)
        unique_ids = set(all_event_ids)
        duplicate_count = len(all_event_ids) - len(unique_ids)

        self.summary = {
            "sse_connections_total": len(self.sse_connections),
            "sse_events_total": total_events,
            "sse_heartbeats_total": total_heartbeats,
            "sse_errors_total": total_errors,
            "sse_reconnects_total": total_reconnects,
            "sse_duplicate_event_ids": duplicate_count,
            "chat_messages_total": len(self.chat_results),
            "chat_202_count": chat_202,
            "chat_200_count": chat_200,
            "chat_error_count": chat_errors,
            "chat_avg_latency_ms": round(avg_latency, 2),
        }

    def to_dict(self) -> dict:
        self.compute_summary()
        return {
            "scenario": self.scenario,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "duration_seconds": round(self.duration_seconds, 2),
            "summary": self.summary,
            "sse_connections": [
                {
                    "connection_id": m.connection_id,
                    "events_received": m.events_received,
                    "heartbeats_received": m.heartbeats_received,
                    "reconnect_count": m.reconnect_count,
                    "last_event_id": m.last_event_id,
                    "errors": m.errors,
                    "event_ids_count": len(m.event_ids),
                }
                for m in self.sse_connections
            ],
            "chat_results": [
                {
                    "chat_id": c.chat_id,
                    "message_index": c.message_index,
                    "status_code": c.status_code,
                    "is_202": c.is_202,
                    "latency_ms": round(c.latency_ms, 2),
                    "error": c.error,
                }
                for c in self.chat_results
            ],
        }

    def print_summary(self) -> None:
        self.compute_summary()
        print("\n" + "=" * 60)
        print(f"  Scenario: {self.scenario}")
        print(f"  Duration: {self.duration_seconds:.1f}s")
        print("=" * 60)
        for k, v in self.summary.items():
            print(f"  {k:35s} : {v}")
        print("=" * 60 + "\n")

    def save_json(self, path: str) -> None:
        with open(path, "w") as f:
            json.dump(self.to_dict(), f, indent=2)
        logger.info("Report saved to %s", path)


# ---------------------------------------------------------------------------
# SSE connection helpers
# ---------------------------------------------------------------------------


async def open_sse_connection(
    session: aiohttp.ClientSession,
    base_url: str,
    token: str,
    metrics: SSEMetrics,
    stop_event: asyncio.Event,
    last_event_id: str | None = None,
    on_event: asyncio.Queue | None = None,
) -> None:
    """Open a persistent SSE connection and consume events until stopped."""

    url = f"{base_url}{SSE_CONNECT_PATH}"
    params = {}
    if last_event_id:
        params["last_event_id"] = last_event_id

    headers = {"Authorization": f"Bearer {token}"}
    metrics.connected_at = time.monotonic()

    try:
        async with session.get(
            url, headers=headers, params=params, timeout=aiohttp.ClientTimeout(total=0)
        ) as resp:
            if resp.status != 200:
                body = await resp.text()
                metrics.errors.append(f"HTTP {resp.status}: {body[:200]}")
                try:
                    hdrs = dict(resp.headers)
                except Exception:
                    hdrs = str(resp.headers)
                logger.error(
                    "SSE connect failed: %s %s headers=%s url=%s",
                    resp.status,
                    body[:200],
                    hdrs,
                    url,
                )
                return

            logger.info(
                "[%s] SSE connected (status=%s)", metrics.connection_id, resp.status
            )

            buffer = ""
            async for chunk in resp.content.iter_any():
                if stop_event.is_set():
                    break

                buffer += chunk.decode("utf-8", errors="replace")
                while "\n\n" in buffer:
                    frame, buffer = buffer.split("\n\n", 1)
                    frame = frame.strip()
                    if not frame:
                        continue

                    # Heartbeat comment
                    if frame.startswith(": heartbeat"):
                        metrics.heartbeats_received += 1
                        continue

                    # Parse id: and data: lines
                    event_id = None
                    data_line = None
                    for line in frame.split("\n"):
                        if line.startswith("id: "):
                            event_id = line[4:].strip()
                        elif line.startswith("data: "):
                            data_line = line[6:]

                    if event_id:
                        metrics.last_event_id = event_id
                        metrics.event_ids.append(event_id)

                    metrics.events_received += 1

                    if on_event and data_line:
                        try:
                            parsed = json.loads(data_line)
                            await on_event.put(parsed)
                        except json.JSONDecodeError:
                            pass

    except asyncio.CancelledError:
        pass
    except Exception as exc:
        metrics.errors.append(str(exc))
        logger.error("[%s] SSE error: %s", metrics.connection_id, exc)
    finally:
        metrics.disconnected_at = time.monotonic()
        logger.info(
            "[%s] SSE disconnected (events=%d, heartbeats=%d)",
            metrics.connection_id,
            metrics.events_received,
            metrics.heartbeats_received,
        )


async def create_chat_session(
    session: aiohttp.ClientSession, base_url: str, token: str
) -> str | None:
    """Create a chat session and return its chat_id."""
    url = f"{base_url}{CHAT_CREATE_PATH}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    try:
        async with session.post(url, headers=headers, json={}) as resp:
            if resp.status == 201:
                body = await resp.json()
                chat_id = body.get("chat_id")
                logger.info("Created chat session: %s", chat_id)
                return str(chat_id)
            else:
                text = await resp.text()
                try:
                    hdrs = dict(resp.headers)
                except Exception:
                    hdrs = str(resp.headers)
                logger.error(
                    "Failed to create chat: %s %s headers=%s url=%s",
                    resp.status,
                    text[:400],
                    hdrs,
                    url,
                )
                return None
    except Exception as exc:
        logger.error("Error creating chat session: %s", exc)
        return None


async def send_chat_message(
    session: aiohttp.ClientSession,
    base_url: str,
    token: str,
    chat_id: str,
    message: str,
    msg_index: int,
) -> ChatMetrics:
    """Send a chat message and record the response status."""
    url = f"{base_url}{CHAT_STREAM_PATH}".replace("{chat_id}", chat_id)
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    payload = {"message": message}

    m = ChatMetrics(chat_id=chat_id, message_index=msg_index)
    m.sent_at = time.monotonic()

    try:
        async with session.post(
            url, headers=headers, json=payload, timeout=aiohttp.ClientTimeout(total=60)
        ) as resp:
            m.status_code = resp.status
            m.is_202 = resp.status == 202

            if resp.status == 202:
                m.response_body = await resp.text()
            elif resp.status == 200:
                # Classic streaming response — consume it
                body_parts = []
                async for chunk in resp.content.iter_any():
                    body_parts.append(chunk.decode("utf-8", errors="replace"))
                m.response_body = "".join(body_parts)[:500]
            else:
                text = await resp.text()
                m.response_body = text[:1000]
                try:
                    hdrs = dict(resp.headers)
                except Exception:
                    hdrs = str(resp.headers)
                m.error = f"HTTP {resp.status}"
                logger.error(
                    "Chat send failed: status=%s url=%s headers=%s body=%s",
                    resp.status,
                    url,
                    hdrs,
                    text[:1000],
                )

    except Exception as exc:
        m.error = str(exc)
        logger.error("Chat send error: %s", exc)
    finally:
        m.responded_at = time.monotonic()
        m.latency_ms = (m.responded_at - m.sent_at) * 1000

    logger.info(
        "Chat msg #%d → %s (status=%s, latency=%.0fms)",
        msg_index,
        chat_id[:8],
        m.status_code,
        m.latency_ms,
    )
    return m


# ---------------------------------------------------------------------------
# Scenario: connect
# ---------------------------------------------------------------------------


async def scenario_connect(args: argparse.Namespace) -> SimulationReport:
    """Open N SSE connections and hold them for --duration seconds."""
    report = SimulationReport(scenario="connect")
    report.started_at = datetime.now(timezone.utc).isoformat()
    t0 = time.monotonic()

    stop = asyncio.Event()
    tasks = []

    async with aiohttp.ClientSession() as session:
        for i in range(args.connections):
            m = SSEMetrics(connection_id=f"conn-{i}")
            report.sse_connections.append(m)
            task = asyncio.create_task(
                open_sse_connection(session, args.base_url, args.token, m, stop)
            )
            tasks.append(task)
            # Stagger connections slightly
            await asyncio.sleep(0.2)

        logger.info(
            "All %d connections opened, holding for %ds ...",
            args.connections,
            args.duration,
        )
        await asyncio.sleep(args.duration)
        stop.set()

        # Give connections a moment to close
        await asyncio.sleep(2)
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    report.finished_at = datetime.now(timezone.utc).isoformat()
    report.duration_seconds = time.monotonic() - t0
    return report


# ---------------------------------------------------------------------------
# Scenario: chat
# ---------------------------------------------------------------------------


async def scenario_chat(args: argparse.Namespace) -> SimulationReport:
    """Open SSE connections, then send chat messages and verify 202."""
    report = SimulationReport(scenario="chat")
    report.started_at = datetime.now(timezone.utc).isoformat()
    t0 = time.monotonic()

    stop = asyncio.Event()
    event_queue: asyncio.Queue = asyncio.Queue()
    tasks = []

    async with aiohttp.ClientSession() as session:
        # Open SSE connections
        for i in range(args.connections):
            m = SSEMetrics(connection_id=f"conn-{i}")
            report.sse_connections.append(m)
            task = asyncio.create_task(
                open_sse_connection(
                    session, args.base_url, args.token, m, stop, on_event=event_queue
                )
            )
            tasks.append(task)
            await asyncio.sleep(0.3)

        # Wait for connections to stabilize
        await asyncio.sleep(2)

        # Create a chat session
        chat_id = await create_chat_session(session, args.base_url, args.token)
        if not chat_id:
            logger.error("Cannot proceed without a chat session")
            stop.set()
            for t in tasks:
                t.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            report.finished_at = datetime.now(timezone.utc).isoformat()
            report.duration_seconds = time.monotonic() - t0
            return report

        # Send messages
        for i in range(args.messages):
            msg = f"Simulation test message #{i}: {_random_text()}"
            cm = await send_chat_message(
                session, args.base_url, args.token, chat_id, msg, i
            )
            report.chat_results.append(cm)
            # Wait between messages for the stream to complete
            await asyncio.sleep(args.message_delay)

        # Collect remaining SSE events
        logger.info("Messages sent, collecting SSE events for 10s ...")
        await asyncio.sleep(10)

        stop.set()
        await asyncio.sleep(1)
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    # Drain event queue
    delivered_events = []
    while not event_queue.empty():
        delivered_events.append(event_queue.get_nowait())
    logger.info("SSE events delivered to queue: %d", len(delivered_events))

    report.finished_at = datetime.now(timezone.utc).isoformat()
    report.duration_seconds = time.monotonic() - t0
    return report


# ---------------------------------------------------------------------------
# Scenario: split-brain
# ---------------------------------------------------------------------------


async def scenario_split_brain(args: argparse.Namespace) -> SimulationReport:
    """Test split-brain: SSE on one pod, chat POST may hit another.

    With multiple pods and no sticky sessions, POST /stream may hit a pod
    that doesn't know about the SSE connection → returns 200 instead of 202.
    """
    report = SimulationReport(scenario="split-brain")
    report.started_at = datetime.now(timezone.utc).isoformat()
    t0 = time.monotonic()

    stop = asyncio.Event()
    tasks = []

    async with aiohttp.ClientSession() as session:
        # Open SSE connections
        for i in range(args.connections):
            m = SSEMetrics(connection_id=f"conn-{i}")
            report.sse_connections.append(m)
            task = asyncio.create_task(
                open_sse_connection(session, args.base_url, args.token, m, stop)
            )
            tasks.append(task)
            await asyncio.sleep(0.2)

        await asyncio.sleep(2)

        # Create chat and send messages
        chat_id = await create_chat_session(session, args.base_url, args.token)
        if chat_id:
            for i in range(args.messages):
                cm = await send_chat_message(
                    session,
                    args.base_url,
                    args.token,
                    chat_id,
                    f"Split-brain test #{i}: {_random_text()}",
                    i,
                )
                report.chat_results.append(cm)
                await asyncio.sleep(args.message_delay)

        await asyncio.sleep(5)
        stop.set()
        await asyncio.sleep(1)
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    report.finished_at = datetime.now(timezone.utc).isoformat()
    report.duration_seconds = time.monotonic() - t0
    return report


# ---------------------------------------------------------------------------
# Scenario: reconnect
# ---------------------------------------------------------------------------


async def scenario_reconnect(args: argparse.Namespace) -> SimulationReport:
    """Test disconnect → reconnect with last_event_id → verify replay."""
    report = SimulationReport(scenario="reconnect")
    report.started_at = datetime.now(timezone.utc).isoformat()
    t0 = time.monotonic()

    event_queue: asyncio.Queue = asyncio.Queue()

    async with aiohttp.ClientSession() as session:
        # Phase 1: connect, send messages, collect some events
        stop1 = asyncio.Event()
        m1 = SSEMetrics(connection_id="initial")
        report.sse_connections.append(m1)
        task1 = asyncio.create_task(
            open_sse_connection(
                session, args.base_url, args.token, m1, stop1, on_event=event_queue
            )
        )
        await asyncio.sleep(2)

        chat_id = await create_chat_session(session, args.base_url, args.token)
        if not chat_id:
            stop1.set()
            task1.cancel()
            report.finished_at = datetime.now(timezone.utc).isoformat()
            report.duration_seconds = time.monotonic() - t0
            return report

        # Send a few messages
        for i in range(args.messages):
            cm = await send_chat_message(
                session,
                args.base_url,
                args.token,
                chat_id,
                f"Pre-disconnect msg #{i}: {_random_text()}",
                i,
            )
            report.chat_results.append(cm)
            await asyncio.sleep(args.message_delay)

        await asyncio.sleep(5)
        saved_last_id = m1.last_event_id
        events_before = m1.events_received
        logger.info(
            "Phase 1 done: %d events, last_event_id=%s",
            events_before,
            saved_last_id,
        )

        # Disconnect
        stop1.set()
        task1.cancel()
        await asyncio.gather(task1, return_exceptions=True)
        await asyncio.sleep(2)

        # Phase 2: reconnect with last_event_id
        stop2 = asyncio.Event()
        m2 = SSEMetrics(connection_id="reconnect")
        m2.reconnect_count = 1
        report.sse_connections.append(m2)

        replay_queue: asyncio.Queue = asyncio.Queue()
        task2 = asyncio.create_task(
            open_sse_connection(
                session,
                args.base_url,
                args.token,
                m2,
                stop2,
                last_event_id=saved_last_id,
                on_event=replay_queue,
            )
        )

        # Send one more message to verify new events also arrive
        await asyncio.sleep(3)
        cm = await send_chat_message(
            session,
            args.base_url,
            args.token,
            chat_id,
            f"Post-reconnect msg: {_random_text()}",
            args.messages,
        )
        report.chat_results.append(cm)

        await asyncio.sleep(10)
        stop2.set()
        task2.cancel()
        await asyncio.gather(task2, return_exceptions=True)

    # Compute replay stats
    replayed = []
    while not replay_queue.empty():
        replayed.append(replay_queue.get_nowait())

    report.summary["events_before_disconnect"] = events_before
    report.summary["last_event_id_at_disconnect"] = saved_last_id
    report.summary["events_after_reconnect"] = m2.events_received
    report.summary["replayed_events_in_queue"] = len(replayed)

    report.finished_at = datetime.now(timezone.utc).isoformat()
    report.duration_seconds = time.monotonic() - t0
    return report


# ---------------------------------------------------------------------------
# Scenario: surge
# ---------------------------------------------------------------------------


async def scenario_surge(args: argparse.Namespace) -> SimulationReport:
    """Full surge: ramp up connections from multiple users, send messages."""
    report = SimulationReport(scenario="surge")
    report.started_at = datetime.now(timezone.utc).isoformat()
    t0 = time.monotonic()

    stop = asyncio.Event()
    tasks = []

    async with aiohttp.ClientSession() as session:
        # Note: with a single token, all connections belong to the same user.
        # This still stresses the server's connection handling and async queues.
        total_conns = args.users * args.connections_per_user
        logger.info(
            "Ramping up %d SSE connections (%d users × %d each) ...",
            total_conns,
            args.users,
            args.connections_per_user,
        )

        for u in range(args.users):
            for c in range(args.connections_per_user):
                m = SSEMetrics(connection_id=f"user{u}-conn{c}")
                report.sse_connections.append(m)
                task = asyncio.create_task(
                    open_sse_connection(session, args.base_url, args.token, m, stop)
                )
                tasks.append(task)
                await asyncio.sleep(0.1)

        logger.info("All connections established. Sending messages ...")
        await asyncio.sleep(3)

        # Create a chat and blast messages
        chat_id = await create_chat_session(session, args.base_url, args.token)
        if chat_id:
            for i in range(args.messages):
                cm = await send_chat_message(
                    session,
                    args.base_url,
                    args.token,
                    chat_id,
                    f"Surge msg #{i}: {_random_text()}",
                    i,
                )
                report.chat_results.append(cm)
                await asyncio.sleep(max(0.5, args.message_delay))

        # Hold remaining duration
        elapsed = time.monotonic() - t0
        remaining = max(0, args.duration - elapsed)
        if remaining > 0:
            logger.info("Holding connections for %.0fs more ...", remaining)
            await asyncio.sleep(remaining)

        stop.set()
        await asyncio.sleep(2)
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    report.finished_at = datetime.now(timezone.utc).isoformat()
    report.duration_seconds = time.monotonic() - t0
    return report


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _random_text(length: int = 20) -> str:
    return "".join(random.choices(string.ascii_lowercase + " ", k=length))


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="SSE Load Simulation Harness",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("CANVAS_BACKEND_URL", DEFAULT_BASE_URL),
        help="Backend base URL (default: $CANVAS_BACKEND_URL or http://localhost:8000)",
    )
    parser.add_argument(
        "--token",
        default=os.environ.get("CANVAS_TOKEN", ""),
        help="Keycloak access token (or set CANVAS_TOKEN env var)",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Path to write JSON report (default: stdout summary only)",
    )
    parser.add_argument(
        "-v", "--verbose", action="store_true", help="Enable debug logging"
    )

    sub = parser.add_subparsers(dest="scenario", required=True)

    # --- connect ---
    p_conn = sub.add_parser("connect", help="Hold SSE connections for a duration")
    p_conn.add_argument("--connections", type=int, default=3)
    p_conn.add_argument("--duration", type=int, default=60, help="Seconds to hold")

    # --- chat ---
    p_chat = sub.add_parser("chat", help="SSE + send chat messages")
    p_chat.add_argument("--connections", type=int, default=2)
    p_chat.add_argument("--messages", type=int, default=5)
    p_chat.add_argument(
        "--message-delay", type=float, default=3.0, help="Seconds between messages"
    )

    # --- split-brain ---
    p_split = sub.add_parser("split-brain", help="Detect split-brain (202 vs 200)")
    p_split.add_argument("--connections", type=int, default=3)
    p_split.add_argument("--messages", type=int, default=5)
    p_split.add_argument("--message-delay", type=float, default=2.0)

    # --- reconnect ---
    p_recon = sub.add_parser("reconnect", help="Disconnect + reconnect + replay test")
    p_recon.add_argument("--messages", type=int, default=3)
    p_recon.add_argument("--message-delay", type=float, default=3.0)

    # --- surge ---
    p_surge = sub.add_parser("surge", help="Full surge stress test")
    p_surge.add_argument("--users", type=int, default=5)
    p_surge.add_argument("--connections-per-user", type=int, default=2)
    p_surge.add_argument("--messages", type=int, default=10)
    p_surge.add_argument("--message-delay", type=float, default=2.0)
    p_surge.add_argument("--duration", type=int, default=120)

    return parser


SCENARIOS = {
    "connect": scenario_connect,
    "chat": scenario_chat,
    "split-brain": scenario_split_brain,
    "reconnect": scenario_reconnect,
    "surge": scenario_surge,
}


async def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    if not args.token:
        parser.error("--token is required (or set CANVAS_TOKEN env var)")

    handler = SCENARIOS.get(args.scenario)
    if not handler:
        parser.error(f"Unknown scenario: {args.scenario}")

    logger.info("Starting scenario '%s' against %s", args.scenario, args.base_url)
    report = await handler(args)
    report.print_summary()

    if args.output:
        report.save_json(args.output)


if __name__ == "__main__":
    asyncio.run(main())
