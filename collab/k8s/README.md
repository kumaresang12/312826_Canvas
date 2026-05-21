# Canvas Collab Kubernetes Manifests

This folder contains standalone deployment resources for the websocket collab server.

## Resources

- `configmap.yaml` - non-secret collab configuration
- `deployment.yaml` - `canvas-collab` deployment
- `service.yaml` - ClusterIP service exposing websocket port 8002
- `kustomization.yaml` - manifest aggregation

## Notes

- The collab server verifies edit permission using backend API endpoint from
  `CANVAS_COLLAB_AUTHZ_URL_TEMPLATE`.
- Redis is shared infrastructure and is resolved through the `redis` service in the
  `canvas` namespace, provided by the notification stack manifests.
- In cluster, set `CANVAS_COLLAB_AUTHZ_URL_TEMPLATE` to backend service DNS,
  e.g. `http://canvas-backend.canvas.svc.cluster.local/v1/visualization/{step_id}/can-edit`.