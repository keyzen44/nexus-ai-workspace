# NEXUS AI Workspace

A complete, self-hostable AI productivity workspace: tasks, projects, notes, goals, calendar, automations, analytics and a grounded AI assistant — in one opinionated dark-first interface.

> **No simulated intelligence.** If you configure an AI provider, NEXUS streams real model output grounded in your workspace. If you don't, it runs a deterministic rules engine and says so — it never invents tasks, deadlines or statistics. Any AI-proposed change to your data is shown as a proposal and only written after you approve it.

---

## Highlights

| Area | What actually works |
| --- | --- |
| **Auth** | Email + password registration/login, bcrypt hashing, 30-day httpOnly session cookies (SHA-256 hashed server-side), email verification and password reset flows, route middleware protection, per-user data isolation enforced in every query. |
| **Overview** | Greeting, 8 live widgets, weekly productivity chart, completion ring, activity timeline, AI/rules daily briefing generated from real rows. |
| **Tasks** | Full CRUD, subtasks, recurring rules, tags, categories, project links, filters (status, priority, project, category, due window), search, sort, bulk complete/delete/status/priority, list + Kanban (drag-and-drop across Backlog → Completed) + priority matrix + calendar views, priority scoring, AI breakdown, deadline risk, natural-language task creation with a review step. |
| **Projects** | CRUD, colour/status, milestones, progress recalculated from tasks, project notes, 30-day AI planner whose plan is only created after approval. |
| **Assistant** | Server-streamed SSE chat grounded in workspace context, conversation history with search, delete, regenerate, copy, markdown rendering, suggested prompts, explicit rules-engine mode. |
| **Calendar** | Month/week/day views, drag to move, handle resize, full CRUD, all-day events, recurrence field, reminders, conflict detection with a confirmation dialog, AI scheduling that proposes free slots you approve before events are created. |
| **Notes** | TipTap rich text (headings, lists, tables, task lists, code), autosave with unload flush, folders, tags, pinning, search, project linking, AI summarise / action items / rewrite / outline / title / convert-to-task (proposal-based). |
| **Goals** | CRUD, categories, target dates, progress from milestones, linked tasks, AI goal breakdown with milestone approval. |
| **Analytics** | 7/30/90-day ranges, completion trend, priority bars, category donut, weekly comparison, transparent 50/30/20 productivity score with a visible breakdown. |
| **Automations** | Trigger/action rules, enable/disable, run-now, seeded templates, execution history with errors, exactly-once execution via unique dedupe keys. |
| **Notifications** | Unread badge, notification centre page, mark one/all read, delete, per-type toggles in settings. |
| **Search** | ⌘K / Ctrl+K command palette across tasks, projects, notes, goals and events, plus recent searches, keyboard navigation and quick actions. |
| **Settings** | Profile, password change, session revocation, dark/light/system themes with four accent presets, week start, working hours, notification preferences, AI tone/verbosity/context/model, JSON export, workspace wipe, account deletion. |

Design: dark-by-default glassmorphism, gradient accents, Framer Motion transitions, skeleton loading states, error boundaries, toasts, tooltips, collapsible sidebar and an optional collapsible AI side panel. Light mode and mobile layouts are fully supported.

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 App Router, React 19, TypeScript |
| UI | Tailwind CSS 3, shadcn/ui primitives (Radix), Framer Motion, Lucide, Recharts |
| State/data | TanStack Query, Zustand, React Hook Form + Zod |
| Database | PostgreSQL + **Drizzle ORM** |
| Editor | TipTap 3 |
| Auth | Custom sessions (bcryptjs + httpOnly cookies) |
| Tests | Vitest integration suite against real PostgreSQL (PGlite in CI/local) |

### Why Drizzle instead of Prisma?

The original brief specified Prisma. This sandbox has no Docker/Postgres binaries and blocks `binaries.prisma.sh`, so Prisma's engine downloads cannot complete. Drizzle was chosen as a deliberate, documented substitution: it talks to the same PostgreSQL database through `pg`, ships typed SQL without a binary engine, and keeps migrations as plain SQL that run identically in development and production. Nothing else in the architecture changed; swapping back to Prisma would only touch `src/lib/db/*` and `drizzle/`.

### Development database without a Postgres install

Local development runs **PGlite** (real PostgreSQL compiled to WebAssembly) behind a TCP socket that speaks the Postgres wire protocol, so the app uses the standard `pg` driver and production SQL. The socket bridge serialises one connection, hence `DATABASE_POOL_MAX=1`. Production points `DATABASE_URL` at a real PostgreSQL server and raises the pool.

---

## Getting started

```bash
# 1. Install
npm install

# 2. Environment
cp .env.example .env
# set AUTH_SECRET to a long random string (see the comment in .env.example)

# 3. Create the embedded database, apply migrations, seed demo data
npm run db:setup

# 4. Run the app (PGlite + Next.js on http://localhost:3000)
npm run dev
```

Demo account (seeded, clearly marked `isDemo: true`):

```
demo@nexus.ai / nexus-demo-2026
```

The seed is isolated to the demo user; register your own account for a clean workspace.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | PGlite socket server + Next dev server on `0.0.0.0:3000` |
| `npm run db:setup` | Create the embedded database, run migrations, seed demo data |
| `npm run db:seed` | Re-run only the demo seed |
| `npm run db:start` | Run the PGlite TCP server on its own |
| `npm run db:generate` | Generate a new SQL migration from schema changes |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` (production flow) |
| `npm run db:studio` | Drizzle Studio |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` / `npm test` | Quality gates |

Reset a corrupted local database with `rm -rf .pgdata && npm run db:setup`.

---

## Architecture

```
src/
├─ app/
│  ├─ (auth)/            login, register, forgot-password, reset-password, verify-email
│  ├─ (app)/             authenticated shell: overview, tasks, projects, assistant,
│  │                     calendar, notes, goals, analytics, automations, settings,
│  │                     notifications + loading/error boundaries
│  ├─ actions/           server actions (Zod-validated, auth-scoped)
│  ├─ api/               SSE chat, notifications, search, calendar range, unload flush,
│  │                     automation runner
│  └─ layout.tsx         fonts, providers, theme
├─ components/           feature views (client) + 23 shadcn/ui primitives
├─ lib/
│  ├─ auth/              password, sessions, tokens, OAuth placeholder docs
│  ├─ ai/                provider (OpenAI-compatible), context builder, rules engine, features
│  ├─ db/                Drizzle schema + lazy pool
│  ├─ services/          all data access, always filtered by userId
│  ├─ validation/        Zod schemas shared by actions and forms
│  └─ hooks/ stores/     chat streaming, UI state
├─ middleware.ts         session gate for protected routes
drizzle/                 SQL migrations + journal
scripts/                 db-server, db-setup, migrate-prod, seed, dev, start
tests/                   Vitest integration suite + fixtures
```

**Data flow.** UI → server action or route handler → Zod validation → `requireUser()` → service function (`where userId = …`) → Drizzle → PostgreSQL → `revalidatePath`/Router refresh. Client components never receive database clients or secrets.

**AI contract.** `POST /api/ai/chat` streams `meta` / `delta` / `done` / `error` events. Without `AI_API_KEY` every AI surface returns a labeled rules-engine result (`source: 'rules'`); with a key it calls any OpenAI-compatible endpoint (`AI_BASE_URL`, `AI_MODEL`). Mutating features (task breakdown, project plans, goal steps, note→task, scheduling) return proposals that are only persisted after explicit approval. Model output is treated as untrusted text.

---

## Security

- bcrypt password hashing; sessions stored as SHA-256 token hashes, `httpOnly`, `sameSite=lax`, `secure` in production.
- Middleware redirects unauthenticated page requests; API routes and server actions call `requireUser()` independently.
- Every service query filters by the session user id. Cross-user reads/writes throw `NotFoundError` (covered by tests).
- All mutations validated with Zod; AI output never executed as code or written without approval.
- Rate limiting on auth (per IP and per IP+email), AI chat and automation runs; in-memory and per process.
- Cookie-authenticated mutation endpoints require a matching browser `Origin`/`Referer`; `?next=` redirects are normalised to same-origin paths only.
- Production builds send CSP, HSTS and COOP; `X-Powered-By` is disabled. No secrets in client bundles; errors surface a digest instead of stack traces; account deletion and email changes require the current password.
- Email change requires re-verification; password change revokes every other session.
- `.env` is git-ignored; `.env.example` documents every variable.

The full audit (33 confirmed issues, fixes, tests, residual risks) is in [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md).

## Testing

```bash
npm test
```

The suite (75 tests across 13 files) boots a disposable PGlite instance on port 5433, applies the real migrations, and runs the real service layer — no mocking of the database. Coverage includes auth/password/session hashing, token single-use/purpose binding, redirect and origin hardening, task CRUD and filters, ownership isolation (including cross-tenant note/event links), projects/milestones, notes persistence and flush, calendar ranges and conflict detection, automations exactly-once behaviour, analytics scoring, global search, AI-without-provider handling and prompt-injection guards, Markdown sanitisation, validation and rate limiting, plus a full critical-journey test. See `docs/BUILD_REPORT.md` for the per-phase breakdown.

## Deployment

1. Provision PostgreSQL (Neon, Supabase, RDS, Cloud SQL…). Set `DATABASE_URL` (use a pooled URL for serverless) and `DATABASE_POOL_MAX` appropriately.
2. Set `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`, and optionally `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `RESEND_API_KEY`, `EMAIL_FROM`, `AUTOMATION_RUN_SECRET`.
3. `npm ci && npm run db:migrate && npm run build && npm start` (or deploy to Vercel with the same env vars; the build is standard Next.js).
4. Schedule `POST /api/automations/run` with `Authorization: Bearer $AUTOMATION_RUN_SECRET` (cron of your choice) so rules run without a user opening the page.

## Known limitations (deliberate, not hidden)

- **Google OAuth is not implemented.** No provider button is shown; email/password auth is the supported path.
- **No external calendar sync.** NEXUS manages its own events; there is no Google/Outlook sync and the UI never claims one.
- **Email delivery** requires `RESEND_API_KEY`. Without it, verification/reset links are logged and shown in the UI only in development.
- **Automations are not real-time.** They run on page load, manual "Run now", and (in production) the cron endpoint.
- **Attachments/file uploads and realtime multi-user collaboration** are out of scope for this build.
- The seeded demo workspace exists to demonstrate populated states; every number you see elsewhere is computed from your own rows.
