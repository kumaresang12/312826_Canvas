"""ServiceNow Table API client utility."""

import logging

import requests

logger = logging.getLogger(__name__)


class ServiceNowClient:
    """Thin wrapper around the ServiceNow Table REST API using Basic auth."""

    def __init__(
        self,
        instance_url: str,
        username: str,
        password: str,
        timeout_seconds: int = 30,
    ):
        self.instance_url = (instance_url or "").rstrip("/")
        self.username = username
        self.password = password
        self.timeout_seconds = timeout_seconds

    def _headers(self) -> dict[str, str]:
        return {"Accept": "application/json"}

    def _get(self, path: str, params: dict | None = None) -> dict:
        if not self.instance_url:
            raise ValueError("ServiceNow instance URL is not configured")

        url = f"{self.instance_url}{path}"
        response = requests.get(
            url,
            headers=self._headers(),
            params=params or {},
            auth=(self.username, self.password),
            timeout=self.timeout_seconds,
        )

        if response.status_code == 401:
            raise PermissionError("ServiceNow authentication failed (401)")
        if response.status_code == 403:
            raise PermissionError("ServiceNow user lacks permission (403)")
        if response.status_code == 404:
            raise FileNotFoundError(f"ServiceNow resource not found: {path}")

        response.raise_for_status()
        return response.json()

    def aggregate(
        self,
        table: str,
        query: str | None = None,
        group_by: str | None = None,
        count: bool = True,
    ) -> list[dict]:
        """Call the Aggregate API for grouped counts.

        Returns the raw ``result`` list. Each entry has the form
        ``{"stats": {"count": "N"}, "groupby_fields": [{"field": ..., "value": ...}]}``.
        """
        params: dict = {}
        if count:
            params["sysparm_count"] = "true"
        if group_by:
            params["sysparm_group_by"] = group_by
        if query:
            params["sysparm_query"] = query

        data = self._get(f"/api/now/stats/{table}", params=params)
        result = data.get("result", [])
        if isinstance(result, dict):
            return [result]
        return result

    def list_tickets(
        self,
        table: str = "incident",
        query: str | None = None,
        limit: int = 50,
        offset: int = 0,
        fields: str | None = None,
        display_value: str = "false",
    ) -> list[dict]:
        """List records from a ServiceNow table (defaults to ``incident``)."""
        params: dict = {
            "sysparm_limit": limit,
            "sysparm_offset": offset,
            "sysparm_display_value": display_value,
        }
        if query:
            params["sysparm_query"] = query
        if fields:
            params["sysparm_fields"] = fields

        data = self._get(f"/api/now/table/{table}", params=params)
        return data.get("result", [])

    def count_tickets(
        self,
        table: str = "incident",
        query: str | None = None,
    ) -> int:
        """Return total count of records matching the query via the Aggregate API."""
        result = self.aggregate(table=table, query=query, count=True)
        if result:
            return int(result[0].get("stats", {}).get("count", 0))
        return 0

    def get_ticket(
        self,
        sys_id: str,
        table: str = "incident",
        display_value: str = "false",
    ) -> dict:
        """Fetch a single record by ``sys_id`` from a ServiceNow table."""
        params = {"sysparm_display_value": display_value}
        data = self._get(f"/api/now/table/{table}/{sys_id}", params=params)
        result = data.get("result")
        if not result:
            raise FileNotFoundError(f"ServiceNow {table} record '{sys_id}' not found")
        return result

    def get_ticket_by_number(
        self,
        number: str,
        table: str = "incident",
        display_value: str = "false",
    ) -> dict:
        """Fetch a record by its human-readable ``number`` (e.g. INC0010001)."""
        params = {
            "sysparm_query": f"number={number}",
            "sysparm_limit": 1,
            "sysparm_display_value": display_value,
        }
        data = self._get(f"/api/now/table/{table}", params=params)
        results = data.get("result") or []
        if not results:
            raise FileNotFoundError(f"ServiceNow {table} '{number}' not found")
        return results[0]
