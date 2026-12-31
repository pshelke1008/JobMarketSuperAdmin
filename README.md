# SuperAdmin — GreatKaam Admin Control Panel

Standalone admin panel for the GreatKaam platform. Fully isolated — can be pushed to its own Git repository and deployed independently.

## Structure

```
SuperAdmin/
├── frontend/     # Vite + React 19 + TypeScript admin SPA
└── backend/      # Old admin API server, no longer used
```

---

## Frontend

**Tech:** Vite · React 19 · TypeScript · react-router-dom · lucide-react

### Setup

```bash
cd frontend
npm install
```

### Development

```bash
npm run dev
# Runs on http://localhost:5174
# Proxies /api/* → http://localhost:5000 (main backend)
```

### Production Build

```bash
npm run build
```

### Environment Variables

Create a `.env` file in `frontend/`:

```env
VITE_API_URL=https://your-backend-url.com
```

---

## Backend

The admin site uses the main backend (`JobMarketBackend`). Start that one on port
5000 for local work. The `backend/` folder here is the old separate admin server:
the site no longer uses it and nothing deploys it.

## AWS Deployment

The GitHub Actions workflow in `.github/workflows/deploy-aws.yml` publishes the
frontend to its private S3 bucket and CloudFront distribution. The API is deployed
from `JobMarketBackend`. Deploy that first, because the site needs its admin routes.

The workflow uses IAM access keys (not GitHub OIDC). Add these **repository
secrets to JobMarketSuperAdmin**:

| Secret | Value |
|---|---|
| `AWS_ACCESS_KEY_ID` | Access key for the dedicated deployment IAM user |
| `AWS_SECRET_ACCESS_KEY` | Secret key for that IAM user |
| `ADMIN_S3_BUCKET` | Admin frontend bucket name from Terraform output `s3_admin_bucket` |
| `ADMIN_CLOUDFRONT_DISTRIBUTION_ID` | Admin distribution ID from `cloudfront_admin_distribution_id` |

The IAM user needs bucket list, object write and delete permissions, plus
CloudFront invalidation on the admin distribution.

Before deploying, apply the `terraform-greatkaam` folder with
`enable_admin_backend = false`. It creates the IAM user
`greatkaam-prod-github-deploy-superadmin`, and its admin CloudFront distribution
sends `/api/*` to the main backend, so the site uses same-origin API URLs.

Deploys run only when you start the workflow by hand (Actions > this workflow >
Run workflow). The AWS resources and GitHub repository
secrets must exist before starting the workflow.

---

## Admin Routes

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Login (the site turns away accounts that are not admins) |
| `GET` | `/api/v1/admin/dashboard` | Dashboard statistics |
| `GET` | `/api/v1/admin/users` | List all users |
| `GET` | `/api/v1/admin/jobs` | List all jobs |
| `PATCH` | `/api/v1/admin/jobs/:id/approve` | Approve a job |
| `PATCH` | `/api/v1/admin/jobs/:id/reject` | Reject a job |
| `GET` | `/api/v1/admin/categories` | List categories |
| `GET` | `/api/v1/admin/reports` | List user reports |
| `GET` | `/api/v1/admin/audit` | Audit logs |
| `GET` | `/api/v1/admin/settings` | Platform settings |
| `PUT` | `/api/v1/admin/settings` | Update settings |
| `POST` | `/api/v1/admin/broadcast` | Send notifications |
| `GET` | `/api/v1/admin/advertisements` | Manage ads |
| `GET` | `/api/admin/support` | Support tickets |

---

## Pushing to a Separate Git Repo

```bash
cd SuperAdmin

# Initialize a new Git repo (do NOT use the parent repo)
git init
git add .
git commit -m "Initial SuperAdmin standalone setup"

# Add your remote
git remote add origin https://github.com/your-org/JobMarketSuperAdmin.git
git push -u origin main
```

> ⚠️ Push `frontend/` and `backend/` together inside the `SuperAdmin/` folder, or push them as separate repos if desired.
