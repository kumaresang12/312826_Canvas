# Canvas Backend Kubernetes Manifests

This directory contains Kubernetes manifests for deploying the Canvas Backend service.

## Files

| File | Description |
|------|-------------|
| `namespace.yaml` | Namespace definition for canvas |
| `serviceaccount.yaml` | ServiceAccount for the canvas-backend pods |
| `configmap.yaml` | Non-sensitive configuration values |
| `secret.yaml` | Sensitive configuration (credentials) - values substituted during deployment |
| `deployment.yaml` | Deployment specification with health probes and resource limits |
| `service.yaml` | ClusterIP service exposing the backend |
| `kustomization.yaml` | Kustomize configuration for managing manifests |

## Deployment

### Using Kustomize

```bash
# Preview the rendered manifests
kubectl kustomize k8s/

# Apply to cluster
kubectl apply -k k8s/
```

### Environment-specific Overlays

For environment-specific configurations, create overlays:

```
k8s/
├── base/           # Move current files here
│   └── kustomization.yaml
└── overlays/
    ├── dev/
    │   └── kustomization.yaml
    └── prod/
        └── kustomization.yaml
```

## Configuration

- **ConfigMap**: Contains non-sensitive environment variables. Values with `${...}` placeholders are substituted during CI/CD deployment from SSM Parameter Store.
- **Secret**: Contains sensitive credentials. These are also substituted from SSM during deployment.

## Health Endpoints

The deployment expects the following health endpoints for internal pod probes:
- `/health` - Liveness probe
- `/v1/health/ready` - Readiness probe
- `/metrics` - Prometheus metrics (optional)

These endpoints should remain cluster-internal and must not be exposed through
the public ingress.
