"""Kubernetes client helpers for dispatching ephemeral worker Jobs.

Used by `WorkspaceImportService` to create a Git worker pod in EKS that
clones the target GitHub repository, applies the imported workspace
contents, and pushes a new branch.

Authentication to EKS is handled via **boto3**:
    1. ``boto3.client('eks')`` discovers the cluster endpoint and CA.
    2. ``boto3.client('sts')`` generates a short-lived bearer token
       (presigned ``GetCallerIdentity`` URL, base64-encoded).
    3. The ``kubernetes`` Python client is configured with the endpoint,
       CA, and token — no kubeconfig or in-cluster config required.

If ``eks_cluster_name`` is not set, falls back to in-cluster / kubeconfig
(local dev).
"""

from __future__ import annotations

import base64
import logging
import re
import tempfile
import uuid
from typing import Any

import boto3
from botocore.signers import RequestSigner

from app.core.config import settings

logger = logging.getLogger(__name__)


class K8sJobDispatchError(RuntimeError):
    """Raised when we cannot create the Kubernetes Job."""


def _get_eks_token(cluster_name: str, region: str) -> str:
    """Generate a short-lived EKS bearer token using STS presigned URL."""
    session = boto3.Session(region_name=region)
    sts = session.client("sts")
    service_id = sts.meta.service_model.service_id

    signer = RequestSigner(
        service_id,
        region,
        "sts",
        "v4",
        session.get_credentials(),
        session.events,
    )

    params = {
        "method": "GET",
        "url": f"https://sts.{region}.amazonaws.com/"
               "?Action=GetCallerIdentity&Version=2011-06-15",
        "body": {},
        "headers": {"x-k8s-aws-id": cluster_name},
        "context": {},
    }

    signed_url = signer.generate_presigned_url(
        params,
        region_name=region,
        expires_in=60,
        operation_name="",
    )

    # EKS expects the token prefixed with "k8s-aws-v1." and base64url-encoded
    # (no padding).
    encoded = base64.urlsafe_b64encode(signed_url.encode("utf-8")).decode("utf-8")
    return "k8s-aws-v1." + encoded.rstrip("=")


def _load_kube_client() -> Any:
    """Load and configure the Kubernetes Python client.

    When ``settings.eks_cluster_name`` is set, uses boto3 to authenticate
    to EKS.  Otherwise falls back to in-cluster / kubeconfig (local dev).
    """
    try:
        from kubernetes import client, config  # type: ignore
    except ImportError as exc:  # pragma: no cover - optional dep
        raise K8sJobDispatchError(
            "kubernetes package is not installed; cannot dispatch worker Job"
        ) from exc

    cluster_name = (settings.eks_cluster_name or "").strip()

    if cluster_name:
        # ---- boto3-based EKS auth ----------------------------------------
        region = (settings.aws_region or "us-east-1").strip()
        try:
            eks = boto3.client("eks", region_name=region)
            cluster_info = eks.describe_cluster(name=cluster_name)["cluster"]
        except Exception as exc:
            raise K8sJobDispatchError(
                f"Failed to describe EKS cluster {cluster_name!r}: {exc}"
            ) from exc

        endpoint = cluster_info["endpoint"]
        ca_data = cluster_info["certificateAuthority"]["data"]
        token = _get_eks_token(cluster_name, region)

        # Write CA cert to a temp file for the kubernetes client.
        ca_file = tempfile.NamedTemporaryFile(delete=False, suffix=".crt")
        ca_file.write(base64.b64decode(ca_data))
        ca_file.close()

        configuration = client.Configuration()
        configuration.host = endpoint
        configuration.ssl_ca_cert = ca_file.name
        configuration.api_key = {"BearerToken": token}
        configuration.api_key_prefix = {"BearerToken": "Bearer"}
        client.Configuration.set_default(configuration)

        logger.info("Configured K8s client via boto3 EKS auth for cluster %s", cluster_name)
    else:
        # ---- Fallback: in-cluster / kubeconfig (local dev) ----------------
        try:
            config.load_incluster_config()
            logger.debug("Loaded in-cluster Kubernetes config")
        except config.ConfigException:
            try:
                config.load_kube_config()
                logger.debug("Loaded local kubeconfig")
            except Exception as exc:
                raise K8sJobDispatchError(
                    f"Unable to load Kubernetes configuration: {exc}"
                ) from exc

    return client


def _safe_label(value: str, max_len: int = 63) -> str:
    """Return a DNS-1123 / label-safe fragment derived from `value`."""
    cleaned = re.sub(r"[^a-z0-9-]", "-", value.lower()).strip("-")
    return (cleaned or "x")[:max_len].rstrip("-") or "x"


def _build_pod_security_context(client: Any) -> Any:
    return client.V1PodSecurityContext(
        run_as_non_root=True,
        run_as_user=1001,
        run_as_group=1001,
        fs_group=1001,
        seccomp_profile=client.V1SeccompProfile(type="RuntimeDefault"),
    )


def _build_container_security_context(client: Any) -> Any:
    return client.V1SecurityContext(
        allow_privilege_escalation=False,
        read_only_root_filesystem=True,
        run_as_non_root=True,
        run_as_user=1001,
        capabilities=client.V1Capabilities(drop=["ALL"]),
    )


def _build_resources(client: Any) -> Any:
    return client.V1ResourceRequirements(
        requests={
            "cpu": settings.git_worker_cpu_request,
            "memory": settings.git_worker_memory_request,
            "ephemeral-storage": settings.git_worker_ephemeral_storage_request,
        },
        limits={
            "cpu": settings.git_worker_cpu_limit,
            "memory": settings.git_worker_memory_limit,
            "ephemeral-storage": settings.git_worker_ephemeral_storage_limit,
        },
    )


def _build_image_pull_secrets(client: Any) -> list[Any] | None:
    raw = (settings.git_worker_image_pull_secrets or "").strip()
    if not raw:
        return None
    return [client.V1LocalObjectReference(name=name.strip()) for name in raw.split(",") if name.strip()]


def dispatch_git_worker_job(
    *,
    job_id: str,
    tenant_id: str,
    bucket: str,
    object_path: str,
    repo_url: str,
    target_branch: str,
    commit_message: str,
) -> str:
    """Create a one-shot Kubernetes Job that runs the Git worker pod.

    Returns the K8s Job name.  Raises `K8sJobDispatchError` if the API
    call fails or the cluster cannot be reached.
    """
    client = _load_kube_client()

    image = (settings.git_worker_image or "").strip()
    if not image:
        raise K8sJobDispatchError("GIT_WORKER_IMAGE is not configured")
    namespace = (settings.k8s_namespace or "canvas").strip()
    service_account = (settings.git_worker_service_account or "canvas-git-worker").strip()

    job_name = f"canvas-git-worker-{_safe_label(job_id, 24)}-{uuid.uuid4().hex[:6]}"

    env = [
        client.V1EnvVar(name="WORKSPACE_JOB_ID", value=job_id),
        client.V1EnvVar(name="WORKSPACE_TENANT_ID", value=tenant_id),
        client.V1EnvVar(name="WORKSPACE_BUCKET", value=bucket),
        client.V1EnvVar(name="WORKSPACE_OBJECT_PATH", value=object_path),
        client.V1EnvVar(name="WORKSPACE_REPO_URL", value=repo_url),
        client.V1EnvVar(name="WORKSPACE_TARGET_BRANCH", value=target_branch),
        client.V1EnvVar(name="WORKSPACE_COMMIT_MESSAGE", value=commit_message),
        # Force HOME to a writable location since the rootfs is read-only.
        client.V1EnvVar(name="HOME", value="/tmp"),
    ]
    env_from = [
        client.V1EnvFromSource(
            config_map_ref=client.V1ConfigMapEnvSource(
                name=settings.git_worker_configmap or "canvas-backend-config",
                optional=True,
            )
        ),
        client.V1EnvFromSource(
            secret_ref=client.V1SecretEnvSource(
                name=settings.git_worker_secret or "canvas-backend-secrets",
                optional=True,
            )
        ),
    ]

    container = client.V1Container(
        name="git-worker",
        image=image,
        image_pull_policy=settings.git_worker_image_pull_policy or "IfNotPresent",
        command=["python", "-m", "app.workers.workspace_git_worker"],
        env=env,
        env_from=env_from,
        resources=_build_resources(client),
        security_context=_build_container_security_context(client),
        volume_mounts=[
            client.V1VolumeMount(name="tmp", mount_path="/tmp"),
            client.V1VolumeMount(name="work", mount_path="/work"),
        ],
    )

    pod_spec = client.V1PodSpec(
        restart_policy="Never",
        service_account_name=service_account,
        automount_service_account_token=True,
        security_context=_build_pod_security_context(client),
        image_pull_secrets=_build_image_pull_secrets(client),
        active_deadline_seconds=settings.git_worker_active_deadline_seconds,
        containers=[container],
        volumes=[
            client.V1Volume(name="tmp", empty_dir=client.V1EmptyDirVolumeSource()),
            client.V1Volume(name="work", empty_dir=client.V1EmptyDirVolumeSource()),
        ],
    )

    labels = {
        "app.kubernetes.io/name": "canvas-git-worker",
        "app.kubernetes.io/component": "worker",
        "app.kubernetes.io/part-of": "canvas",
        "canvas.workspace-job-id": _safe_label(job_id),
        "canvas.tenant-id": _safe_label(tenant_id),
    }

    job_spec = client.V1JobSpec(
        backoff_limit=settings.git_worker_backoff_limit,
        ttl_seconds_after_finished=settings.git_worker_ttl_seconds,
        active_deadline_seconds=settings.git_worker_active_deadline_seconds,
        template=client.V1PodTemplateSpec(
            metadata=client.V1ObjectMeta(labels=labels),
            spec=pod_spec,
        ),
    )

    body = client.V1Job(
        api_version="batch/v1",
        kind="Job",
        metadata=client.V1ObjectMeta(
            name=job_name,
            namespace=namespace,
            labels=labels,
            annotations={"canvas.workspace-job-id": job_id},
        ),
        spec=job_spec,
    )

    try:
        client.BatchV1Api().create_namespaced_job(
            namespace=namespace, body=body, _request_timeout=30,
        )
    except Exception as exc:
        raise K8sJobDispatchError(
            f"Failed to create K8s Job {job_name!r} in namespace {namespace!r}: {exc}"
        ) from exc

    logger.info(
        "Dispatched K8s Git worker job=%s ns=%s workspace_job_id=%s",
        job_name, namespace, job_id,
    )
    return job_name
