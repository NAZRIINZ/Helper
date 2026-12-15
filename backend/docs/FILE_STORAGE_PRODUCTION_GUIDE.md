# THE HELPER — Persistent Cloud File Storage Production Guide

## 1. Current Upload Architecture
- **Upload Middleware**: `backend/src/middleware/upload.js` uses `multer.memoryStorage()` enforcing a 5 MB file size limit and MIME allowlist (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`).
- **Storage Abstraction**: `backend/src/utils/storage.js` (`createStorageService`) routes uploads to `LOCAL` disk (`LOCAL_UPLOAD_DIR/worker-documents/<uuid>.<ext>`) in development and supports `r2` / `s3` object storage in production.
- **Database References**: `WorkerDocument.fileUrl` stores `/uploads/worker-documents/<uuid>.<ext>` (local) or `storage://worker-documents/<uuid>.<ext>` (cloud).
- **Private Access**: `uploads/` is **never** exposed via `express.static`. Files are retrieved exclusively through the authenticated, role/territory-scoped endpoint `GET /api/v1/workers/:id/documents/:docId/file` (and deleted cleanly via `DELETE /api/v1/workers/:id/documents/:docId`).

---

## 2. Provider Comparison & Recommendation

| Criteria | Cloudflare R2 (Recommended) | AWS S3 |
| :--- | :--- | :--- |
| **Free Tier (Estimate)** | ~10 GB storage/mo, zero egress fees | 5 GB (12-mo free tier only) |
| **Egress Cost** | \$0 (Zero egress fees) | ~\$0.09/GB after free tier |
| **SDK Compatibility** | S3-compatible (`@aws-sdk/client-s3`) | Native (`@aws-sdk/client-s3`) |
| **Private Access & Signed URLs** | Private buckets + Presigned URLs | Private buckets + Presigned URLs |

**Recommendation:** **Cloudflare R2** — Zero egress fees for franchise/admin document reviews, S3-compatible Node.js SDK, and generous free tier for the Kerala pilot.

---

## 3. Required Environment Variables (Names Only)
- `STORAGE_PROVIDER` (`local` | `r2` | `s3`)
- `LOCAL_UPLOAD_DIR` (`./uploads` for local mode)
- `STORAGE_BUCKET` (required for `r2`/`s3`)
- `STORAGE_REGION` (`auto` for R2; AWS region e.g. `ap-south-1` for S3)
- `STORAGE_ENDPOINT` (required for R2: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`)
- `STORAGE_ACCESS_KEY_ID` (required for `r2`/`s3`)
- `STORAGE_SECRET_ACCESS_KEY` (required for `r2`/`s3`)

---

## 4. Bucket Privacy & Access Policy
- Disable all public bucket access / public `r2.dev` subdomains.
- Create an API token scoped strictly to **Object Read & Write** on the single `the-helper-kyc` bucket.
- Serve documents only after `authenticate` + `getAuthorizedWorkerOrThrow` checks pass.

---

## 5. Local-to-Cloud Migration Plan
1. Keep `STORAGE_PROVIDER=local` while uploading existing files to R2 under the exact `worker-documents/<uuid>.<ext>` key prefix.
2. Update `WorkerDocument.fileUrl` prefixes from `/uploads/` to `storage://` inside a verified transaction once objects are confirmed in R2.
3. Switch `STORAGE_PROVIDER=r2` in production environment variables.

---

## 6. Backup & Deployment Checklist
- Enable bucket versioning and lifecycle rules on the production R2/S3 bucket.
- Verify `parseEnv` passes with all `STORAGE_*` variables set before deploying.
- Verify `POST /api/v1/workers/:id/documents`, `GET .../file`, and `DELETE .../:docId` with a test worker account.
