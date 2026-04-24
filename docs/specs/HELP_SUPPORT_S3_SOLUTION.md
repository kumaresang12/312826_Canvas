<!--
Copyright © 2026 Accenture. All rights reserved.
Created by Chitresh.goyal
-->

# Help & Support Page: S3/boto3 Solution
## Technical Implementation Guide

---

## **Overview**

This solution implements a **Help & Support page** using **boto3** (AWS SDK) for S3/MinIO object storage. It provides:

- **List assets** from S3 buckets (videos, docs, images) organized by folder
- **Preview functionality** for documents, videos, and images
- **Stream videos** with support for seeking
- **Auto-generated thumbnails** for videos
- **Long-lived presigned URLs** (24+ hours) instead of short-lived tokens
- **Secure backend proxy** for fine-grained access control
- **IRSA-first authentication** for EKS pods (no static access keys in pods)
- **SSM-backed pipeline credentials** for MinIO when needed
- **Easy S3 migration** from MinIO to AWS S3 (just change endpoint URL)

---

## **Architecture**

```
┌─────────────────────────────────────────────────────────┐
│                   Frontend (React)                       │
│  HelpSupportPage + useHelpAssets hook                    │
└────────────────┬────────────────────────────────────────┘
                 │ HTTP API calls
┌────────────────▼────────────────────────────────────────┐
│              Backend (FastAPI)                          │
│  /v1/help/assets           - List all assets            │
│  /v1/help/assets/metadata  - Get file details           │
│  /v1/help/assets/preview-url - Get presigned URL        │
│  /v1/help/assets/stream    - Stream video/file          │
│  /v1/help/assets/thumbnail - Get video thumbnail        │
└────────────────┬────────────────────────────────────────┘
                 │ boto3
┌────────────────▼────────────────────────────────────────┐
│            S3 Storage (MinIO or AWS S3)                 │
│  canvas-help/                  - Help assets bucket     │
│  canvas-help-thumbnails/       - Video thumbnails       │
└─────────────────────────────────────────────────────────┘
```

---

## **Secure Architecture Diagram**

### **Pod-to-S3 Authentication Flow (IRSA)**

```mermaid
flowchart LR
  U[User / Browser] -->|Bearer token| FE[Web Frontend]
  FE -->|HTTPS| API[FastAPI in EKS Pod]
  API -->|OIDC token| STS[AWS STS<br/>AssumeRoleWithWebIdentity]
  STS -->|Temporary creds| API
  API -->|Least-privilege S3 calls| S3[(canvas-help<br/>canvas-help-thumbnails)]

  subgraph EKS
    SA[K8s ServiceAccount<br/>annotated with IAM Role ARN] --> API
  end

  subgraph AWSSecurityPlane["AWS Security Plane"]
    OIDC[EKS OIDC Provider] --> STS
    IAM[IAM Role + IAM Policy<br/>scoped buckets/actions] --> STS
  end

  subgraph CICD["CI/CD Path for MinIO mode only"]
    SSM[AWS SSM Parameter Store<br/>/minio/access_key<br/>/minio/secret_key] --> PIPE[Pipeline]
    PIPE --> K8SSEC[K8s Secret<br/>if required]
  end
```

**Key security properties:**
- ✅ No static credentials in pod environment
- ✅ Temporary STS credentials (auto-refreshed)
- ✅ OIDC trust binding to EKS + namespace + service account
- ✅ Least-privilege IAM policy scoped to Help buckets only
- ✅ MinIO credentials only for pipeline-time use (SSM)

---

## **Backend Implementation**

### **1. Service Layer** (`backend/src/app/services/help_support_service.py`)

Uses `boto3.client('s3')` to interact with S3/MinIO:

```python
class HelpSupportS3Service:
    def __init__(self):
  # For AWS S3 on EKS, prefer IRSA (default boto3 credential chain).
  # For MinIO, pass explicit credentials from env when required.
  self.s3_client = boto3.client("s3", endpoint_url=settings.s3_endpoint_url)
    
    # Methods:
    def list_help_assets(self, prefix: str = "") -> dict
    def get_presigned_url(self, object_key: str, expiration_hours: int = 24) -> str
    def stream_object(self, object_key: str) -> BinaryIO
    def get_object_metadata(self, object_key: str) -> dict
    def get_video_thumbnail_url(self, video_key: str) -> str | None
```

**Key Features:**
- ✅ Long-lived presigned URLs (default 24 hours, configurable up to 7 days)
- ✅ Folder-based organization (videos/, docs/, etc.)
- ✅ Thumbnail support for videos
- ✅ Streaming for large files with range request support
- ✅ Metadata tracking (size, type, modified time)

### **2. API Endpoints** (`backend/src/app/api/v1/help.py`)

Five endpoints for complete asset management:

#### **List All Assets**
```bash
GET /v1/help/assets?folder=videos
Response:
{
  "status": "success",
  "folder": "videos",
  "assets": {
    "videos": [
      {
        "key": "videos/tutorial.mp4",
        "name": "tutorial.mp4",
        "size": 5242880,
        "size_mb": 5.0,
        "modified": "2026-04-24T10:00:00Z",
        "content_type": "video/mp4"
      }
    ],
    "docs": [...]
  }
}
```

#### **Get Presigned URL for Preview/Download**
```bash
GET /v1/help/assets/preview-url?object_key=videos/tutorial.mp4&expiration_hours=24&inline=true
Response:
{
  "status": "success",
  "url": "http://minio:9000/canvas-help/videos/tutorial.mp4?X-Amz-...",
  "expires_in_hours": 24
}
```

#### **Stream Asset Directly**
```bash
GET /v1/help/assets/stream?object_key=videos/tutorial.mp4
Response: Video stream (supports HTTP range requests for seeking)
```

#### **Get Asset Metadata**
```bash
GET /v1/help/assets/metadata?object_key=videos/tutorial.mp4
Response:
{
  "key": "videos/tutorial.mp4",
  "size": 5242880,
  "content_type": "video/mp4",
  "modified": "2026-04-24T10:00:00Z",
  "thumbnail_url": "http://minio:9000/canvas-help-thumbnails/videos/tutorial.mp4.jpg?X-Amz-..."
}
```

#### **Get Video Thumbnail**
```bash
GET /v1/help/assets/thumbnail?video_key=videos/tutorial.mp4
Response:
{
  "thumbnail_url": "http://minio:9000/canvas-help-thumbnails/videos/tutorial.mp4.jpg?X-Amz-..."
}
```

---

## **Configuration**

### **1. Runtime Authentication Strategy (EKS)**

#### **Preferred: IRSA for pod runtime access (AWS best practice)**

Use IAM Roles for Service Accounts so pods access S3 without static keys.

- No long-lived access keys in pods
- Least-privilege policy scoped to Help buckets
- Role trust bound to EKS OIDC + namespace/service account

**Least-privilege IAM policy example:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "HelpBucketsList",
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": [
        "arn:aws:s3:::canvas-help",
        "arn:aws:s3:::canvas-help-thumbnails"
      ]
    },
    {
      "Sid": "HelpBucketsReadWriteObjects",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::canvas-help/*",
        "arn:aws:s3:::canvas-help-thumbnails/*"
      ]
    }
  ]
}
```

**IAM role trust policy example (IRSA):**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<account-id>:oidc-provider/<eks-oidc-provider>"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "<eks-oidc-provider>:sub": "system:serviceaccount:canvas:canvas-backend-sa",
          "<eks-oidc-provider>:aud": "sts.amazonaws.com"
        }
      }
    }
  ]
}
```

**Kubernetes ServiceAccount annotation example:**
```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: canvas-backend-sa
  namespace: canvas
  annotations:
    eks.amazonaws.com/role-arn: arn:aws:iam::<account-id>:role/canvas-help-s3-irsa-role
```

### **2. Pipeline Credentials for MinIO (SSM Parameter Store)**

DevOps confirmed MinIO credentials are stored in AWS SSM and should be consumed by CI/CD pipelines.

Use these parameters:
- `/<environment>/riai/minio/access_key`
- `/<environment>/riai/minio/secret_key`

Recommended usage:
- Pipeline reads SSM parameters at deploy time
- Pipeline creates/updates K8s secret for MinIO deployments
- Application does not hardcode credentials

### **3. Environment Variables** (Set via K8s configmap/secrets)

**ConfigMap** (`backend/k8s/help-s3-configmap.yaml`):
```yaml
S3_ENDPOINT_URL: "http://minio:9000"    # For MinIO locally, AWS S3 for prod
S3_REGION: "us-east-1"
S3_VERIFY_SSL: "false"                   # true for production AWS S3
HELP_BUCKET_NAME: "canvas-help"
HELP_THUMBNAILS_BUCKET_NAME: "canvas-help-thumbnails"
```

**Secret** (`backend/k8s/help-s3-secret.yaml`, only when explicit credentials are required):
```yaml
S3_ACCESS_KEY: "${S3_ACCESS_KEY}"        # Populate from SSM in pipeline for MinIO mode
S3_SECRET_KEY: "${S3_SECRET_KEY}"
```

For IRSA + AWS S3 mode, do not set static S3 keys in pod env.

### **4. Update Deployment** 

Add environment variables to your K8s deployment (see `backend/k8s/deployment-help-s3-env-snippet.yaml`):

```yaml
containers:
  - name: canvas-backend
    env:
      # From ConfigMap
      - name: S3_ENDPOINT_URL
        valueFrom:
          configMapKeyRef:
            name: canvas-help-s3-config
            key: S3_ENDPOINT_URL
      # In IRSA mode, omit S3_ACCESS_KEY/S3_SECRET_KEY
      # In MinIO mode, populate from pipeline-managed secret
```

### **5. S3 Bucket Setup**

**Create buckets** (MinIO or AWS):

```bash
# Using MinIO CLI (mc)
mc mb minio/canvas-help
mc mb minio/canvas-help-thumbnails

# Using AWS CLI
aws s3 mb s3://canvas-help
aws s3 mb s3://canvas-help-thumbnails
```

**Upload sample files:**
```bash
# Local structure:
# help-assets/
#   ├── videos/
#   │   ├── tutorial.mp4
#   │   └── getting-started.mp4
#   ├── docs/
#   │   ├── guide.pdf
#   │   └── faq.pdf
#   └── images/
#       └── banner.png

# Upload to MinIO
mc cp -r help-assets/ minio/canvas-help/
```

---

## **Frontend Implementation**

### **1. React Hook** (`web/src/hooks/useHelpAssets.ts`)

```typescript
const { assets, loading, error, getPreviewUrl, getStreamUrl, getThumbnailUrl } = 
  useHelpAssets();

// assets: Organized list of all help files
// loading: Boolean indicating fetch state
// error: String if fetch failed
// getPreviewUrl(): Generate presigned URL for inline viewing
// getStreamUrl(): Get streaming URL for videos
// getThumbnailUrl(): Get thumbnail for video
```

### **2. Component Example** (`web/src/pages/HelpSupportPage.tsx`)

Complete React component showing:
- ✅ Organized folder view of assets
- ✅ Click-to-preview functionality
- ✅ Video player with thumbnail
- ✅ PDF viewer iframe
- ✅ Image gallery support
- ✅ Download button for each asset

---

## **Features Breakdown**

### **1. List Assets (No Expiration)**
- API lists all assets from S3 buckets
- Returns metadata (size, type, modified time)
- No expiration on listing data (only URLs expire)

### **2. Preview Assets (24-Hour Presigned URLs)**
- Uses `s3_client.generate_presigned_url()` with `expires_in` parameter
- Default: 24 hours
- Can be extended up to 7 days
- Browser can cache and reuse URL during validity period

### **3. Stream Videos (Direct + Range Support)**
- Backend endpoint `/v1/help/assets/stream` streams S3 object directly
- Supports HTTP range requests for video seeking
- No URL expiration (user authenticated via bearer token)

### **4. Thumbnails (Separate Bucket)**
- Video thumbnails stored in separate `canvas-help-thumbnails` bucket
- Naming: `{video_key}.jpg` (e.g., `videos/tutorial.mp4.jpg`)
- 7-day presigned URLs for performance
- Can be generated via background job (e.g., ffmpeg)

---

## **Comparison: Presigned URLs vs. Backend Proxy**

| Feature | Presigned URLs | Backend Proxy |
|---------|---|---|
| **Setup Complexity** | Simple | Moderate |
| **URL Expiration** | Yes (configurable, default 1hr) | No (user authenticated) |
| **Backend Load** | Low | Higher (streams through backend) |
| **Cache-ability** | Fair (URL expires) | Better (user authenticated) |
| **Security** | URL-based (time-limited) | Role-based (bearer token) |
| **Best For** | Public/semi-public content | Restricted content |

**For Help & Support:** Use **presigned URLs with long expiration (24h+)** because:
- Help content is essentially public
- Reduces backend load
- Better browser caching
- Simple implementation

---

## **DevOps Checklist**

- [ ] Create S3 buckets: `canvas-help`, `canvas-help-thumbnails`
- [ ] Create IAM policy with least-privilege S3 actions on help buckets only
- [ ] Create IAM role for IRSA and bind trust policy to EKS OIDC provider
- [ ] Annotate ServiceAccount with `eks.amazonaws.com/role-arn`
- [ ] Validate pod-level S3 access without static keys
- [ ] Keep MinIO credentials in SSM for pipeline use (`/<environment>/riai/minio/access_key`, `/<environment>/riai/minio/secret_key`)
- [ ] If running MinIO mode, pipeline injects keys into K8s secret at deploy time
- [ ] Create ConfigMap with S3 endpoint and bucket names
- [ ] Update deployment manifests with new env vars
- [ ] Test S3 connectivity from backend pod
- [ ] Upload sample help assets to S3
- [ ] Generate video thumbnails (manual or via job)
- [ ] Configure S3 bucket lifecycle policies (optional, for cost)
- [ ] Set up monitoring/alerts for S3 access

---

## **Migration Path: MinIO → AWS S3**

To migrate from MinIO to AWS S3:

1. **Update ConfigMap:**
   ```yaml
   S3_ENDPOINT_URL: "https://s3.us-east-1.amazonaws.com"
   S3_VERIFY_SSL: "true"
   ```

2. **Update Secret:**
  - Preferred: remove static keys and use IRSA role binding
  - Alternative (temporary): use scoped AWS IAM access keys via pipeline-managed secret

3. **Migrate data:**
   ```bash
   # Using AWS CLI or s3cmd
   aws s3 cp s3://minio-bucket/canvas-help/ s3://canvas-help/ --recursive
   ```

4. **No code changes needed!** 🎉

---

## **Troubleshooting**

### **Issue: "Failed to list help assets"**
- In IRSA mode, verify pod service account annotation and IAM role trust policy
- In MinIO mode, check S3 credentials in K8s secrets (populated from SSM)
- Verify S3 endpoint URL is accessible
- Check bucket exists: `mc ls minio/canvas-help`

### **Issue: Presigned URL returns 403**
- Confirm bucket is accessible to credentials
- Check URL hasn't expired (default 24 hours)
- Verify object exists: `mc ls minio/canvas-help/videos/`

### **Issue: Video doesn't play**
- Ensure codec is browser-compatible (H.264 for .mp4)
- Check video is valid: `ffprobe video.mp4`
- Verify content-type is correct (`video/mp4`)

### **Issue: Thumbnail not found**
- Ensure thumbnail exists: `mc ls minio/canvas-help-thumbnails/`
- Check naming: `{video_path}.jpg`
- Verify credentials can read thumbnails bucket

---

## **Performance Considerations**

1. **Asset Listing Cache:**
   - Backend can cache folder structure (5-15 min TTL)
   - Frontend can cache with service worker

2. **Presigned URL Generation:**
   - Takes ~50ms per URL (acceptable for batch)
   - Cache URLs for same asset duration

3. **Video Streaming:**
   - Use backend proxy for better control
   - Or use presigned URLs with CDN for scale

4. **Thumbnails:**
   - Generate during upload or batch job
   - Cache thumbnail URLs aggressively

---

## **Security Notes**

1. **Credentials:**
  - Prefer IRSA for EKS runtime authentication (no static pod credentials)
  - Keep MinIO access keys in SSM Parameter Store for pipeline-time use only
  - Rotate MinIO/AWS credentials quarterly where applicable
  - Use K8s secrets only when explicit credentials are required

2. **Access Control:**
   - Require bearer token auth on all help endpoints
   - Help bucket should not be publicly readable (access via API only)
   - Consider rate limiting on presigned URL generation

3. **Data Sensitivity:**
   - Help content is generally public, but consider:
     - Private release notes → use TTL secrets
     - Internal-only docs → encrypt at rest

---

## **Next Steps**

1. **Approve IRSA implementation** for EKS pod-level S3 access
2. **Coordinate with DevOps** to set up IAM policy, IAM role trust, and ServiceAccount annotation
3. **Confirm pipeline integration** reads MinIO keys from SSM (`/<environment>/riai/minio/access_key`, `/<environment>/riai/minio/secret_key`) when MinIO mode is used
4. **Deploy backend changes** (service + API routes)
5. **Update K8s deployment** with new environment variables
6. **Upload help content** to S3 buckets
7. **Test endpoints** with Postman or curl
8. **Deploy frontend** component
9. **Monitor** S3 access patterns and costs

---

## **Files Changed**

**Backend:**
- ✅ `backend/src/app/services/help_support_service.py` (NEW)
- ✅ `backend/src/app/api/v1/help.py` (NEW)
- ✅ `backend/src/app/core/config.py` (UPDATED - added S3 settings)
- ✅ `backend/src/app/api/router.py` (UPDATED - added help router)

**K8s:**
- ✅ `backend/k8s/help-s3-configmap.yaml` (NEW)
- ✅ `backend/k8s/help-s3-secret.yaml` (NEW)
- ✅ `backend/k8s/deployment-help-s3-env-snippet.yaml` (REFERENCE)

**Frontend:**
- ✅ `web/src/hooks/useHelpAssets.ts` (NEW)
- ✅ `web/src/pages/HelpSupportPage.tsx` (NEW)

---

## **Questions?**

- **boto3 docs:** https://boto3.amazonaws.com/v1/documentation/api/latest/reference/services/s3.html
- **MinIO docs:** https://min.io/docs/minio/kubernetes/
- **AWS S3 docs:** https://docs.aws.amazon.com/s3/

---

*Generated: April 24, 2026*
*Ready to share with team! 🚀*
