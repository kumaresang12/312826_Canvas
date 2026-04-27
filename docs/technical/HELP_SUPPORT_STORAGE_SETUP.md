# Help & Support Storage Setup (Manual)

This runbook documents Option 1 (manual/DevOps) setup for Help & Support asset storage.

## Buckets

Create and maintain these buckets:

- `canvas-help` (primary assets: videos, pdfs, images)
- `canvas-help-thumbnails` (video thumbnails)

Recommended object layout in `canvas-help`:

- `videos/...`
- `docs/...`
- `images/...`

Recommended thumbnail naming in `canvas-help-thumbnails`:

- `<video-object-key>.jpg`
- Example: `videos/tutorial.mp4.jpg`

## MinIO Commands

Create buckets:

```bash
mc mb minio/canvas-help
mc mb minio/canvas-help-thumbnails
```

Upload assets:

```bash
mc cp -r help-assets/ minio/canvas-help/
```

Example local folder:

```text
help-assets/
  videos/
    tutorial.mp4
  docs/
    user-guide.pdf
  images/
    banner.png
```

## AWS S3 Commands

Create buckets:

```bash
aws s3 mb s3://canvas-help
aws s3 mb s3://canvas-help-thumbnails
```

Upload assets:

```bash
aws s3 cp help-assets/ s3://canvas-help/ --recursive
```

## Backend Configuration

Current backend supports fallback to existing MinIO configuration.

If `HELP_*` values are not set, the service reuses `MINIO_*` values.

### Minimum existing MinIO config (already present in backend `.env`)

```dotenv
MINIO_ACCESS_KEY=<value>
MINIO_SECRET_KEY=<value>
MINIO_ENDPOINT=<value>
MINIO_BUCKET_NAME=<value>
MINIO_SECURE=false
```

### Optional help-specific overrides

```dotenv
HELP_S3_ENDPOINT_URL=
HELP_S3_REGION=us-east-1
HELP_S3_ACCESS_KEY=
HELP_S3_SECRET_KEY=
HELP_S3_VERIFY_SSL=true

HELP_BUCKET_NAME=canvas-help
HELP_THUMBNAILS_BUCKET_NAME=canvas-help-thumbnails
HELP_PRESIGNED_DEFAULT_HOURS=24
HELP_PRESIGNED_MAX_HOURS=168
```

## Validation Checklist

1. Verify buckets exist.
2. Upload one PDF and one MP4.
3. Upload matching thumbnail (`<video-key>.jpg`) to thumbnail bucket.
4. Verify Help APIs:
   - `GET /v1/help/assets`
   - `GET /v1/help/assets/metadata?object_key=videos/tutorial.mp4`
   - `GET /v1/help/assets/preview-url?object_key=docs/user-guide.pdf&expiration_hours=24&inline=true`
   - `GET /v1/help/assets/stream?object_key=videos/tutorial.mp4`
   - `GET /v1/help/assets/thumbnail?video_key=videos/tutorial.mp4`

## Security Notes

- Do not commit access keys to source control.
- Keep buckets private; access through backend APIs.
- Rotate credentials regularly.
- Prefer IAM role/IRSA for EKS in AWS instead of static keys.
