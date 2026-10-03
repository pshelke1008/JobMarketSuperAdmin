# SuperAdmin — JobMarket Admin Control Panel

Standalone admin panel for the JobMarket platform. Fully isolated — can be pushed to its own Git repository and deployed independently.

## Structure

```
SuperAdmin/
├── frontend/     # Vite + React 19 + TypeScript admin SPA
└── backend/      # Express + TypeScript admin API server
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
# Proxies /api/* → http://localhost:5000 (main backend) or point VITE_API_URL to SuperAdmin backend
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

**Tech:** Express · TypeScript · PostgreSQL (pg) · Redis · Firebase Admin · AWS S3

### Setup

```bash
cd backend
npm install
cp .env.example .env
# Fill in all values in .env
```

### Development

```bash
npm run dev
# Runs on http://localhost:5010
```

### Production

```bash
npm start
```

### Environment Variables

See `.env.example` for all required variables. Key ones:

| Variable | Description |
|---|---|
| `PORT` | Server port (default: 5010) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | JWT signing secret |
| `AWS_*` | S3 bucket credentials for logo uploads |
| `BREVO_API_KEY` | Email service for notifications |

---

## Admin Routes

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Admin login (role=admin required) |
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
