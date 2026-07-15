"""GitHub Actions ECS deploy/activate workflow integration."""

import json
import logging
import time
from dataclasses import dataclass
from datetime import datetime

import requests

logger = logging.getLogger(__name__)


class GithubPushError(RuntimeError):
    """Raised when a GitHub workflow dispatch or polling operation fails."""


@dataclass
class GithubDeployResult:
    run_id: int
    run_url: str
    conclusion: str
    deployed_url: str


class GithubDeployer:
    """Triggers and monitors GitHub Actions ECS deploy/activate workflows.

    Uses the same PAT as GithubPusher but operates against the CI/CD repo,
    not the assets repo.

    Workflow sequence (mirrors Bruno collection 11-Deploy-Real → 20/21 poll → 12-Activate):
      1. POST dispatch  ecs-deploy.yml  (returns 204, no run ID)
      2. GET  recent runs filtered to the workflow → find the just-created run ID
      3. Poll GET /runs/{run_id} until status == "completed"
      4. POST dispatch  ecs-activate.yml  (optional, auto_activate=True)
      5. Return GithubDeployResult with the live URL
    """

    _DEPLOY_WORKFLOW = "ecs-deploy.yml"
    _ACTIVATE_WORKFLOW = "ecs-activate.yml"

    def __init__(
        self,
        token: str,
        owner: str,
        cicd_repo: str,
        cicd_ref: str = "dev",
        api_url: str = "https://api.github.com",
        ssl_verify: bool = True,
    ) -> None:
        if not token:
            raise ValueError("GIT_PAT_TOKEN must not be empty.")
        if not owner:
            raise ValueError("GITHUB_OWNER must not be empty.")
        if not cicd_repo:
            raise ValueError("GITHUB_CICD_REPO must not be empty.")

        self._api_url = api_url.rstrip("/")
        self._token = token
        self._owner = owner
        self._cicd_repo = cicd_repo
        self._cicd_ref = cicd_ref
        self._ssl_verify = ssl_verify
        self._headers = {
            "Authorization": f"token {token}",
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        }

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def deploy_and_wait(
        self,
        assets_ref: str,
        environment: str,
        application: str,
        user: str,
        config_json: str,
        auto_activate: bool = True,
        base_domain: str = "",
        timeout_s: int = 1800,
        progress_callback: "callable | None" = None,
    ) -> GithubDeployResult:
        """Full deploy flow: dispatch → find run → poll → activate → return URL.

        Args:
            assets_ref:   Branch/SHA in the assets repo pushed by GithubPusher.
            environment:  Target environment name (e.g. "devops18").
            application:  App slug used for ECS service naming.
            user:         User identifier used in ECS path / listener rule.
            config_json:  JSON string for the deploy workflow `config` input.
            auto_activate: Dispatch ecs-activate.yml after a successful deploy.
            base_domain:  Domain suffix for the live URL (e.g. "codegen.example.com").
            timeout_s:    Max seconds to wait for the deploy run to complete.
            progress_callback: Optional callable(step: str, message: str) invoked at
                key milestones so callers can stream progress to the frontend.

        Returns:
            GithubDeployResult with run_id, run_url, conclusion, deployed_url.
        """
        def _progress(step: str, message: str) -> None:
            if progress_callback:
                try:
                    progress_callback(step, message)
                except Exception as cb_exc:
                    logger.warning("[ECS deploy] progress_callback error: %s", cb_exc)

        dispatched_at = time.time()
        logger.info(
            "[ECS deploy] Dispatching %s — app=%s user=%s env=%s ref=%s",
            self._DEPLOY_WORKFLOW, application, user, environment, assets_ref,
        )
        config_json_dict = json.loads(config_json)
        service_cfg = config_json_dict.setdefault("service", {})
        base_hc = service_cfg.get("health_check_path", "/health")
        if not base_hc.startswith("/"):
            base_hc = "/" + base_hc
        # ALB target group health checks hit the container directly (not via listener
        # rule path rewriting), so the path must match the container's actual route.
        service_cfg["health_check_path"] = base_hc

        # Inject ROOT_PATH so the container strips the ALB prefix from incoming requests.
        env_cfg = config_json_dict.setdefault("env", {})
        env_cfg["ROOT_PATH"] = f"/{user}/{application}"
        logger.info("[ECS deploy] ROOT_PATH injected: %s", env_cfg["ROOT_PATH"])

        self._dispatch_workflow(
            self._DEPLOY_WORKFLOW,
            {
                "assets_ref": assets_ref,
                "environment": environment,
                "application": application,
                "user": user,
                "config": json.dumps(config_json_dict),
                "dry_run": "false",
            },
        )

        logger.info("[ECS deploy] Locating workflow run ID (max_wait=90s)...")
        run_id, run_url = self._find_run_id(self._DEPLOY_WORKFLOW, dispatched_at, max_wait=90)
        logger.info("[ECS deploy] Run ID: %s — %s", run_id, run_url)
        _progress("2/5", f"ECS deployment running (run #{run_id})…")

        logger.info("[ECS deploy] Polling run %s (timeout=%ss)...", run_id, timeout_s)
        conclusion, run_url = self._poll_run(run_id, timeout_s=timeout_s)
        logger.info("[ECS deploy] Run %s finished: conclusion=%s", run_id, conclusion)

        deployed_url = ""
        if conclusion == "success":
            if auto_activate:
                _progress("3/5", "Deployment complete, configuring routing…")
                activate_dispatched_at = time.time()
                logger.info("[ECS deploy] Activating %s/%s in %s...", application, user, environment)
                self._dispatch_workflow(
                    self._ACTIVATE_WORKFLOW,
                    {
                        "environment": environment,
                        "application": application,
                        "user": user,
                    },
                )
                logger.info("[ECS deploy] Locating activate run ID (max_wait=90s)...")
                activate_run_id, activate_run_url = self._find_run_id(
                    self._ACTIVATE_WORKFLOW, activate_dispatched_at, max_wait=90
                )
                logger.info("[ECS deploy] Activate run ID: %s — %s", activate_run_id, activate_run_url)
                _progress("4/5", f"Routing configuration in progress (run #{activate_run_id})…")
                activate_conclusion, _ = self._poll_run(activate_run_id, timeout_s=300)
                logger.info("[ECS deploy] Activate run %s finished: conclusion=%s", activate_run_id, activate_conclusion)
                if activate_conclusion != "success":
                    raise GithubPushError(
                        f"ECS activate workflow concluded '{activate_conclusion}' — see: {activate_run_url}"
                    )
            if base_domain:
                deployed_url = f"https://{base_domain}/{user}/{application}"
                logger.info("[ECS deploy] App URL: %s", deployed_url)

        return GithubDeployResult(
            run_id=run_id,
            run_url=run_url,
            conclusion=conclusion,
            deployed_url=deployed_url,
        )

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _dispatch_workflow(self, workflow_file: str, inputs: dict) -> None:
        """POST a workflow_dispatch event. GitHub returns 204 — no run ID."""
        url = (
            f"{self._api_url}/repos/{self._owner}/{self._cicd_repo}"
            f"/actions/workflows/{workflow_file}/dispatches"
        )
        resp = requests.post(
            url,
            headers=self._headers,
            json={"ref": self._cicd_ref, "inputs": inputs},
            timeout=30,
            verify=self._ssl_verify,
        )
        if resp.status_code not in (200, 204):
            raise GithubPushError(
                f"GitHub Actions dispatch failed ({resp.status_code}): {resp.text[:300]}"
            )

    def _find_run_id(
        self,
        workflow_file: str,
        dispatched_after: float,
        max_wait: int = 90,
        poll_interval: int = 5,
    ) -> tuple[int, str]:
        """Poll the workflow's recent runs until we find the one created after dispatch.

        GitHub has a small delay between dispatch and the run appearing in the API.
        We poll for up to `max_wait` seconds before giving up.
        """
        url = (
            f"{self._api_url}/repos/{self._owner}/{self._cicd_repo}"
            f"/actions/workflows/{workflow_file}/runs"
        )
        deadline = time.time() + max_wait
        # Allow runs created up to 10 s before dispatch to handle clock skew
        created_threshold = dispatched_after - 10

        while time.time() < deadline:
            resp = requests.get(
                url,
                headers=self._headers,
                params={"per_page": 10, "event": "workflow_dispatch"},
                timeout=30,
                verify=self._ssl_verify,
            )
            if resp.ok:
                for run in resp.json().get("workflow_runs", []):
                    created_at_str = run.get("created_at", "")
                    try:
                        created_ts = datetime.fromisoformat(
                            created_at_str.replace("Z", "+00:00")
                        ).timestamp()
                    except ValueError:
                        continue
                    if created_ts >= created_threshold:
                        return int(run["id"]), run.get("html_url", "")
            time.sleep(poll_interval)

        raise GithubPushError(
            f"Could not find workflow run for {workflow_file} within {max_wait}s"
        )

    def _poll_run(
        self,
        run_id: int,
        timeout_s: int = 1800,
        poll_interval_s: int = 30,
    ) -> tuple[str, str]:
        """Poll GET /actions/runs/{run_id} until status == 'completed'.

        Returns (conclusion, html_url).
        """
        url = (
            f"{self._api_url}/repos/{self._owner}/{self._cicd_repo}"
            f"/actions/runs/{run_id}"
        )
        deadline = time.time() + timeout_s

        while time.time() < deadline:
            resp = requests.get(url, headers=self._headers, timeout=30, verify=self._ssl_verify)
            if not resp.ok:
                logger.warning("[ECS deploy] Poll failed (%s) — retrying...", resp.status_code)
                time.sleep(poll_interval_s)
                continue

            data = resp.json()
            status: str = data.get("status", "")
            conclusion: str = data.get("conclusion") or ""
            html_url: str = data.get("html_url", "")

            if status == "completed":
                return conclusion or "unknown", html_url

            logger.info("[ECS deploy] Run %s: status=%s — next check in %ss", run_id, status, poll_interval_s)
            time.sleep(poll_interval_s)

        raise GithubPushError(
            f"Deploy run {run_id} did not complete within {timeout_s}s"
        )