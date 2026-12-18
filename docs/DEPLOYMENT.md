# Deploying NEXUS AI Workspace

The app is a full-stack Next.js 15 application. It needs **Node.js 22+** and a **managed PostgreSQL** database. The embedded PGlite database used by `npm run dev` is local-only (single connection, data stored under `.pgdata`) and cannot back a serverless deployment.

## 1. Requirements

| Item | Value |
| --- | --- |
| Runtime | Node.js 22.x |
| Database | PostgreSQL 14+ (Supabase, Neon, RDS, Railway, …) with TLS |
| Build command | `npm run build` |
| Start command | `npm run start` (`next start`) |
| Output | standard Next.js server (Vercel auto-detects) |

## 2. Environment variables

Set these in the hosting provider (never commit them):

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | **yes** | `postgresql://user:pass@host:5432/db?sslmode=require` |
| `AUTH_SECRET` | **yes** | 32+ random bytes; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_APP_URL` | **yes** | public origin, e.g. `https://nexus.example.com` (used in email links) |
| `DATABASE_POOL_MAX` | recommended | `3`–`5` on serverless with a pooled connection string; default is `1` |
| `AI_API_KEY` | optional | without it the app runs the labelled rules engine |
| `AI_BASE_URL`, `AI_MODEL` | optional | any OpenAI-compatible endpoint |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | without it verification/reset links are not emailed in production |
| `AUTOMATION_RUN_SECRET` | optional | bearer secret for `POST /api/automations/run` |

`DATABASE_URL`, `AUTH_SECRET` and every other secret must be set as encrypted provider env vars, not in the repository.

## 3. Database setup (one time)

From a machine that can reach the managed database (or a one-off CI job):

```bash
export DATABASE_URL="postgresql://…"
npx tsx scripts/migrate-prod.ts     # apply drizzle migrations
# optional demo data (NEVER run against production data you care about):
# npx tsx scripts/run-seed.ts
```

Do **not** run the seed against an existing production database: it deletes and recreates the `demo@nexus.ai` account.

## 4. Vercel

1. Import the GitHub repository in Vercel.
2. Framework preset: **Next.js**; build `npm run build`; install `npm install`.
3. Add the environment variables for Production (and Preview if desired).
4. Deploy. Then set `NEXT_PUBLIC_APP_URL` to the final domain and redeploy once so email links match.
5. Optional: schedule a cron (`*/15 * * * *`) to `POST https://<domain>/api/automations/run` with `Authorization: Bearer $AUTOMATION_RUN_SECRET`.

Vercel runs the app as serverless functions; the in-memory rate limiter is per instance, so use a gateway/Redis limiter if you need global limits.

## 5. Docker / any Node host

```bash
npm ci
npm run build
DATABASE_URL=… AUTH_SECRET=… NEXT_PUBLIC_APP_URL=… npm run start
```

Bind to `0.0.0.0` and put a TLS-terminating proxy in front. Health check: `GET /login` → 200.

## 6. Post-deploy verification

- `/login` returns 200 and the page renders the NEXUS UI.
- `/overview` without a session redirects to `/login?next=%2Foverview`.
- Register an account, sign in, create a task/note, reload: data persists.
- `/api/notifications` without a cookie returns 401.
- If AI is unconfigured, the assistant clearly reports rules mode instead of inventing output.
- Response headers include CSP/HSTS and no `X-Powered-By` (production build).

## 7. Known deployment constraints

- A managed Postgres is mandatory; PGlite cannot be used on Vercel/Netlify functions.
- Email verification/reset needs `RESEND_API_KEY` in production; otherwise users can register but cannot receive links.
- Rate limiting is in-memory per instance until a shared store is added.
- The app targets Next.js 15; do not jump to Next 16 without re-running the audit and test suite.
