# Canvas Web Kubernetes Manifests

This directory contains Kubernetes manifests for deploying the Canvas Web frontend.

## Files

| File | Description |
|------|-------------|
| `serviceaccount.yaml` | ServiceAccount for the construct-ui pods |
| `configmap.yaml` | Configuration values (substituted during deployment) |
| `deployment.yaml` | Deployment specification with health probes and resource limits |
| `service.yaml` | ClusterIP service exposing the frontend |
| `ingress.yaml` | Ingress routing at `/canvas` path |
| `kustomization.yaml` | Kustomize configuration for managing manifests |

## Deployment

### Using Kustomize

```bash
# Preview the rendered manifests
kubectl kustomize k8s/

# Apply to cluster
kubectl apply -k k8s/
```

## Notes

- The web app shares the `canvas` namespace with the backend
- Nginx serves the SPA on port 80
- The ingress exposes the app at `/canvas`
- Environment variables are baked in at build time (Vite)
- The ConfigMap values are used for documentation/reference; actual env vars are injected during CI/CD build

## Health Endpoint

The nginx configuration provides a health endpoint at `/health`.
