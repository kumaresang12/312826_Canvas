"""Agent anomaly detection (RIAI-6196, Phase 7).

Scheduled queries over ``audit_events`` to surface suspicious agent behaviour:
  - high permission-denied rate (possible probing / mis-scoped agent),
  - same agent seen from multiple source IPs in a short window,
  - out-of-scope resource access (denied permissions).

Findings are emitted as structured ``ANOMALY_ALERT`` log lines (and can be wired
to ServiceNow/Slack). All functions are best-effort and never raise.
"""

import logging

logger = logging.getLogger(__name__)


def _query(sql: str, params: tuple) -> list[dict]:
    connection = None
    try:
        from psycopg.rows import dict_row

        from app.db.postgres import get_connection

        connection = get_connection()
        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(sql, params)
            return list(cursor.fetchall())
    except Exception:
        logger.exception("Anomaly query failed")
        return []
    finally:
        if connection is not None:
            try:
                connection.close()
            except Exception:
                logger.exception("Failed to close anomaly DB connection")


def detect_denied_rate(*, window_hours: int = 1, threshold: float = 0.05, min_events: int = 20) -> list[dict]:
    """Agents whose permission-denied rate exceeds ``threshold`` over the window."""
    rows = _query(
        """
        SELECT resource_id AS agent_id,
               count(*) FILTER (WHERE event_type = 'agent.permission_denied') AS denied,
               count(*) AS total
        FROM audit_events
        WHERE resource_type = 'agent'
          AND occurred_at >= now() - (%s || ' hours')::interval
        GROUP BY resource_id
        HAVING count(*) >= %s
        """,
        (str(window_hours), min_events),
    )
    findings = []
    for row in rows:
        total = row.get("total") or 0
        denied = row.get("denied") or 0
        rate = (denied / total) if total else 0.0
        if rate > threshold:
            findings.append({
                "type": "denied_rate_spike",
                "agent_id": row.get("agent_id"),
                "denied": denied,
                "total": total,
                "rate": round(rate, 4),
                "window_hours": window_hours,
            })
    return findings


def detect_multi_ip(*, window_minutes: int = 5, min_ips: int = 2) -> list[dict]:
    """Agents observed from multiple source IPs within the window.

    Reads ``event_data->>'ip'`` / ``'source_ip'`` (no-op if IPs aren't recorded).
    """
    rows = _query(
        """
        SELECT resource_id AS agent_id,
               count(DISTINCT coalesce(event_data->>'ip', event_data->>'source_ip')) AS ip_count
        FROM audit_events
        WHERE resource_type = 'agent'
          AND occurred_at >= now() - (%s || ' minutes')::interval
          AND coalesce(event_data->>'ip', event_data->>'source_ip') IS NOT NULL
        GROUP BY resource_id
        HAVING count(DISTINCT coalesce(event_data->>'ip', event_data->>'source_ip')) >= %s
        """,
        (str(window_minutes), min_ips),
    )
    return [
        {
            "type": "multi_ip",
            "agent_id": row.get("agent_id"),
            "ip_count": row.get("ip_count"),
            "window_minutes": window_minutes,
        }
        for row in rows
    ]


def detect_out_of_scope(*, window_hours: int = 24, min_denied: int = 1) -> list[dict]:
    """Agents that attempted out-of-scope access (permission denials) in the window."""
    rows = _query(
        """
        SELECT resource_id AS agent_id,
               count(*) AS denied,
               array_agg(DISTINCT event_data->>'permission') AS permissions
        FROM audit_events
        WHERE resource_type = 'agent'
          AND event_type = 'agent.permission_denied'
          AND occurred_at >= now() - (%s || ' hours')::interval
        GROUP BY resource_id
        HAVING count(*) >= %s
        """,
        (str(window_hours), min_denied),
    )
    return [
        {
            "type": "out_of_scope",
            "agent_id": row.get("agent_id"),
            "denied": row.get("denied"),
            "permissions": [p for p in (row.get("permissions") or []) if p],
            "window_hours": window_hours,
        }
        for row in rows
    ]


def _raise_alert(finding: dict) -> None:
    """Emit an anomaly alert. Currently logs; extend to ServiceNow/Slack as needed."""
    logger.warning("ANOMALY_ALERT %s", finding)


def run_anomaly_scan() -> dict:
    """Run all detectors, raise one alert per finding, and return a summary."""
    findings: list[dict] = []
    findings.extend(detect_denied_rate())
    findings.extend(detect_multi_ip())
    findings.extend(detect_out_of_scope())

    for finding in findings:
        _raise_alert(finding)

    summary = {"total": len(findings)}
    for finding in findings:
        key = finding["type"]
        summary[key] = summary.get(key, 0) + 1
    logger.info("Anomaly scan complete: %s", summary)
    return {"summary": summary, "findings": findings}
