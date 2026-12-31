# GreatKaam Admin Control Panel

Standalone admin panel for the GreatKaam platform. Fully isolated — can be pushed to its own Git repository and deployed independently.

## Structure

```
SuperAdmin/
└── frontend/     # Vite + React 19 + TypeScript admin SPA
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

### Settings

None. The site calls `/api` on its own address: the dev server and CloudFront both send
that to the main backend. `npm run typecheck` checks the types; the build does not.

### Sign-in

The short-lived access token is kept in memory, and the 7-day sign-in lives in an
HttpOnly cookie that page scripts cannot read. CloudFront also sends a strict
Content-Security-Policy, so a new outside script, frame or API address has to be added
to `terraform-greatkaam/cloudfront.tf` before it works on the live site.

---

## Backend

The admin site uses the main backend (`JobMarketBackend`). Start that one on port
5000 for local work.

## AWS Deployment

The GitHub Actions workflow in `.github/workflows/deploy-aws.yml` publishes the
frontend to its private S3 bucket and CloudFront distribution. The API is deployed
from `JobMarketBackend`. Deploy that first, because the site needs its admin routes.

Add these under **Settings > Secrets and variables > Actions > Variables** in
JobMarketSuperAdmin:

| Variable | Value |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | `terraform output -json github_deploy_role_arns`, the `superadmin` line |
| `ADMIN_S3_BUCKET` | `terraform output -raw s3_admin_bucket` |
| `ADMIN_CLOUDFRONT_DISTRIBUTION_ID` | `terraform output -raw cloudfront_admin_distribution_id` |

No AWS keys are stored. GitHub signs in with a token that lasts for one run, and only
from `main`. The `terraform-greatkaam` folder creates the role, the bucket and the
distribution, which sends `/api/*` to the main backend.

Deploys run only when you start the workflow by hand (Actions > this workflow >
Run workflow).

---

## Who can do what

Every admin can do everything here: settings, broadcasts, and blocking, deleting or
resetting other accounts, admins included. Accounts that were super admins are now
ordinary admins with the same access. Nobody can block or delete their own account here,
and the last active admin cannot be removed. Changes are recorded in the activity log.

There is no sign-up for admins. Make one with `./setup.sh make-admin EMAIL` in
`terraform-greatkaam`, or `npm run make-admin` in the backend.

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

