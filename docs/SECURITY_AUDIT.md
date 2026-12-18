# NEXUS AI Workspace — Security, Debugging & Quality Audit

**Audit date:** 17 December 2026  
**Scope:** full application (Next.js 15 App Router frontend, server actions, route handlers, Drizzle/Postgres data layer, auth, AI integration, configuration, dependencies)  
**Method:** manual source review of every route, action, service and shared component, then remediation followed by type-check, lint, unit/integration tests, production build, production header inspection and live HTTP verification against a localhost server.  
**Verdict:** no authentication bypass or cross-tenant data read was found in the final code. All confirmed issues listed below were fixed and re-checked, except the documented residual risks at the end (dependency majors, CSP nonces, single-instance rate limiting, no browser E2E).

> Automated scanning alone cannot prove an application is “fully secure”. This report separates what was **tested and observed** from what remains **unverified or accepted**.

---

## 1. Summary

| Metric | Result |
| --- | --- |
| Confirmed application issues | **33** (0 Critical, 9 High, 15 Medium, 9 Low) |
| Critical dependency advisories | **2** (dev-only: `vitest` → `tinypool`) |
| Issues fixed in this audit | **33 / 33** |
| Files changed | 44 modified + 7 added |
| Tests | **75 passing / 75**, 13 files (23 new security/reliability tests) |
| TypeScript | clean (`tsc --noEmit`) |
| ESLint | 0 errors, 0 warnings |
| Production build | success, 26 routes |
| Verified localhost URL | **http://localhost:3000** (server binds `0.0.0.0:3000`) |
| Production headers | CSP, HSTS, COOP, nosniff, frame/referrer/permissions policies verified |
| Browser E2E automation | not available in this environment — see limitations |

### Severity counts

| Severity | Count | Meaning |
| --- | --- | --- |
| Critical | 0 | No auth bypass, no cross-user data disclosure found |
| High | 9 | Open redirect, cross-tenant object linking, cron endpoint abuse, account-takeover prerequisite, data-loss/availability bugs, dead calendar views |
| Medium | 15 | Session lifecycle, CSRF/error-leak/logging gaps, security headers, ignored settings, hydration |
| Low | 9 | Validation/consistency/UX hygiene |

---

## 2. Fixes by area

### 2.1 Authentication & sessions

**H1 — Open redirect via `?next=` (High)**  
- Component: `src/app/(auth)/login/login-form.tsx`, `src/lib/safe-path.ts`  
- Root cause: `router.replace(searchParams.get('next'))` accepted any string, including `//evil.tld`.  
- Fix: new client-safe `safeNextPath()` resolves the value against a fixed origin, rejects non-`/` paths, backslashes, absolute URLs and any value that normalises to `//host` (e.g. `/ok/../..//evil`). Login now uses it.  
- Verification: `tests/security.test.ts` — protocol-relative, `https://`, `javascript:`, backslash and dot-segment payloads all fall back to `/overview`; legitimate `/tasks?task=1` preserved.

**M1 — Session fixation (Medium)**  
- Component: `src/app/actions/auth.ts`, `src/lib/auth/session.ts`  
- Root cause: login created a new session without discarding an existing cookie/session.  
- Fix: `destroySession()` runs before `createSession()` on every login; opportunistically deletes the user’s expired sessions.  
- Verification: `findSessionUser` tests cover live/expired/unknown/revoked tokens; login action reviewed and type-checked.

**M2 — Password change left other devices signed in (Medium)**  
- Component: `src/app/actions/settings.ts`  
- Root cause: only the hash was updated.  
- Fix: `destroyAllSessions(user.id)` then `createSession(user.id)` so the current device stays signed in and every other device is revoked.  
- Verification: session revocation test (`delete … where userId`) proves tokens stop resolving.

**M3 — Email change did not require re-verification (Medium)**  
- Component: `src/app/actions/settings.ts`  
- Root cause: `email` was updated without touching `emailVerified` and without sending mail to the new address.  
- Fix: clears `emailVerified`, issues `EMAIL_VERIFICATION` token to the new address, returns the message; unique-index race (`23505`) mapped to a friendly field error.  
- Verification: code path type-checked; email template rendering unit-covered indirectly via escaping tests.

**H4 — Email change possible with a stolen session (High)**  
- Component: `src/app/actions/settings.ts`, `src/components/settings/settings-view.tsx`  
- Root cause: account email could be moved to an attacker mailbox without knowing the password, enabling permanent lockout.  
- Fix: current password is required **only when the email actually changes**, verified server-side; new UI field with field-level error; password field cleared after success.  
- Verification: type-check + build; server-side branch requires `verifyPassword` match before updating.

**M4 — Login brute force across many emails (Medium)**  
- Component: `src/app/actions/auth.ts`  
- Root cause: rate limiting was keyed only by `login:${ip}:${email}`, so spraying many emails from one IP was unlimited.  
- Fix: added a per-IP bucket (`login-ip:${ip}`, 30 / 10 min) alongside the existing per-(IP,email) 8 / 10 min bucket; both fail closed with a retry message.  
- Verification: rate-limit unit test proves limit/independence; login form shows the returned message.

**M14 — Verification token consumed twice in development (Medium)**  
- Component: `src/app/(auth)/verify-email/page.tsx`  
- Root cause: React strict mode runs mount effects twice; the page auto-submits a single-use token, so the second call overwrote “verified” with “invalid”.  
- Fix: `startedRef` guard ensures exactly one submission per mount.  
- Verification: token single-use and purpose binding covered by tests; page compiles and renders success/error states.

**M5 — Action links/tokens logged in every environment (Medium)**  
- Component: `src/lib/email.ts`  
- Root cause: the development preview log printed password-reset/verification links (and therefore bearer tokens) regardless of environment, where logs may be collected.  
- Fix: production never logs or previews action links; the preview is dev-only and clearly labelled.  
- Verification: grep of the email module; no token values appeared in server logs during the smoke.

**M6 — HTML injection in transactional email (Medium)**  
- Component: `src/lib/email.ts`  
- Root cause: the user’s display name was interpolated into HTML without escaping.  
- Fix: `escapeHtml()` on all interpolated values (name, links).  
- Verification: escaping unit test (`<img …>` → entities).

### 2.2 Authorization & multi-tenancy

**H2 — Cross-tenant object linking / BOLA (High)**  
- Components: `src/lib/services/notes.ts`, `src/lib/services/events.ts`, `src/app/actions/*`, `src/app/api/*`  
- Root cause: create/update accepted `folderId`, `projectId` and `taskId` without proving those rows belong to the caller. An attacker could attach their note/event to another user’s folder/project/task (integrity breach and a pivot into future queries).  
- Fix: `assertNoteRelations()` validates every folder/project id against `userId`; `assertTaskOwnership()` validates event task links on create and update; both throw 404-style errors. Event ranges are validated server-side (`end > start`, valid dates).  
- Verification: tests create a victim task/folder/project and prove attacker create/update is rejected and no row is written. Live HTTP: attacker session flushing the demo user’s note id → `404`; attacker opening the note page renders the 404 boundary (no content). Services keep every read/write filtered by `userId`.

**M7 — Notification API over-exposed fields (Medium)**  
- Component: `src/app/api/notifications/route.ts`  
- Root cause: selected all columns, including `userId`.  
- Fix: explicit projection (`id,type,title,body,link,readAt,createdAt`).  
- Verification: live response inspected — no `userId` key.

### 2.3 CSRF, request hardening & abuse limits

**H3 — Automation runner abuse (High)**  
- Component: `src/app/api/automations/run/route.ts`  
- Root cause: shared secret accepted from a query parameter, compared non-constant-time; browser `GET` could trigger work; session POST had no origin check.  
- Fix: bearer secret only via `Authorization` header, compared with `timingSafeEqualString`; browser `GET` returns 405; session-triggered POST requires a matching origin/referer; per-user limit 10 / 5 min.  
- Verification: live: `GET` → 405, missing/wrong bearer → 401, cross-origin → 403, correct same-origin session → 200.

**H8 — AI chat endpoint abuse (High)**  
- Component: `src/app/api/ai/chat/route.ts`  
- Root cause: no origin check, no body/message caps, no conversation length cap; settings-selected model ignored; abort signal ignored.  
- Fix: same-origin requirement, 64 KB body cap, 200-message conversation cap, 4 000-char message truncation, 40 000-char assistant cap, model from settings, `request.signal` wired to the provider, sanitised errors, safe `enqueue`/`close` on abort.  
- Verification: live cross-origin → 403, unauthenticated → 401, no-origin → 403; stream helper unit-reviewed; build passes.

**M8 — Middleware coverage gaps (Medium)**  
- Component: `src/middleware.ts`  
- Root cause: `/notifications` was not in the protected prefixes; `/reset-password` was treated as an auth page, so a signed-in user could not complete a reset.  
- Fix: `/notifications` protected; `/reset-password` removed from `AUTH_PAGES`.  
- Verification: live `/notifications` unauthenticated redirects to login; authenticated 200.

**M9 — Missing browser security headers (Medium)**
- Component: `next.config.ts`
- Root cause: no CSP/HSTS, `X-Powered-By` advertised the framework, no cross-origin opener policy.
- Fix: production-only CSP (`default-src 'self'`, `object-src 'none'`, `form-action 'self'`, `frame-ancestors 'self'`, `upgrade-insecure-requests`), HSTS, COOP, `poweredByHeader: false`; development keeps a minimal header set so HMR/`eval` still work.
- Verification: `next start` on the production build returns the CSP/HSTS/COOP/nosniff/referrer/permissions headers and no `X-Powered-By` (see §4).

**H6 — `getSettings` concurrent insert race (High)**  
- Component: `src/lib/auth/session.ts`  
- Root cause: several server components call `getSettings` during one render; each missed the row and inserted, so one request failed with Postgres `23505` (observed as a 500/error boundary on first load for a brand-new user).  
- Fix: `onConflictDoNothing()` + re-select.  
- Verification: new test fires 5 concurrent `getSettings` calls and expects exactly one row id; live first-load smoke shows no error after fix.

**M10 — Error-log hygiene (Medium)**  
- Component: `src/app/actions/helpers.ts`, `src/lib/ai/provider.ts`  
- Root cause: raw error messages (potentially containing SQL/params) logged; provider errors returned verbatim and provider info exposed `baseUrl`.  
- Fix: log only `error.name` and string `code`; drain failed provider bodies, log status only and return a generic message; `aiProviderInfo()` no longer exposes the base URL.  
- Verification: grep + type-check; no secret or query strings in server logs during the HTTP smoke.

**M11 — Provider configuration disclosure (Medium)**
- Component: `src/lib/ai/provider.ts`, `/settings`, `/assistant`
- Root cause: `aiProviderInfo()` returned the provider `baseUrl`, exposing an internal endpoint/hostname to any client that could read the status.
- Fix: only provider name/model/configured flags are returned; the base URL stays server-side.
- Verification: grep confirms no `baseUrl` use in client components; type-check/build pass.

### 2.4 AI security

**M12 — Prompt injection via workspace data (Medium)**  
- Component: `src/lib/ai/features.ts`  
- Root cause: retrieved/user-authored workspace content was concatenated into the system prompt as if trusted.  
- Fix: persona explicitly marks the `WORKSPACE DATA` block as untrusted, forbids following instructions found inside it and forbids revealing the system prompt; all AI calls honour `settings.aiModel`.  
- Verification: `tests/security.test.ts` asserts the prompt contains the untrusted-data rule and prompt-secrecy rule even when the data block contains an injection attempt. Mutating actions still require explicit user confirmation (accept/schedule), so the model cannot authorise writes.

**M13 — Settings that did nothing (Medium)**  
- Component: `src/lib/ai/features.ts`, `src/lib/services/automations.ts`, `src/app/(app)/overview/page.tsx`, `calendar/page.tsx`, `src/components/settings/settings-view.tsx`  
- Root cause: UI persisted preferences that no code read (`dailyTaskGoal`, `focusSessionMinutes`, `weekStartsOn`, `notifyDueSoon`, `notifyOverdue`, `aiModel`).  
- Fix: goal bar uses `dailyTaskGoal`; AI scheduling falls back to `focusSessionMinutes`; calendar weekday order and range use `weekStartsOn`; automation notifications respect the two notify toggles; all 7 AI call sites use `aiModel`. Dead `emailDigest` / `aiAutoSuggest` controls removed (no consumers).  
- Verification: type-check/build; unit tests for automation gating and AI prompt/mode; calendar range tests cover both week starts.

### 2.5 Reliability, data integrity & UI

**H5 — Note editor lost keystrokes / racing saves (High)**  
- Component: `src/components/notes/note-editor.tsx`, `note-workspace.tsx`, new `src/app/api/notes/flush/route.ts`  
- Root cause: overlapping autosaves could resolve out of order, external prop updates overwrote unsaved typing, and unload had no guaranteed flush; every autosave also triggered `router.refresh()`, re-rendering the editor repeatedly.  
- Fix: version/saving/pending refs serialise writes and drop stale responses; external content only syncs when clean; `visibilitychange`/`beforeunload` send a `keepalive` flush; new authenticated, same-origin, ownership-checked `/api/notes/flush` (zod caps, 900 KB body cap) handles unload saves; server refresh moved off the autosave path.  
- Verification: notes service tests for persistence and cross-user refusal; live flush: own note 200, other user’s note 404, invalid payload 400, cross-origin 403. The demo note used for the test was restored to its seeded title/body afterwards.

**H7 — Calendar month view crashed (High)**  
- Component: `src/components/calendar/calendar-view.tsx`  
- Root cause: during the audit’s `weekStartsOn` refactor, `rangeFor('month', …)` called itself recursively → `RangeError: Maximum call stack size exceeded` on every calendar render.  
- Fix: month range = `startOfWeek(startOfMonth(anchor))` … `endOfWeek(endOfMonth(anchor))`. Exported and tested.  
- Verification: live server log previously showed the stack overflow; after fix `/calendar` renders “December 2026”, and 3 new range tests pass (Monday/Sunday start, week, day).

**H9 — Task “Calendar” tab rendered the list (High/functional)**  
- Component: `src/components/tasks/tasks-view.tsx`  
- Root cause: `view` state included `'calendar'` but no branch existed, so it fell through to the list view.  
- Fix: real month grid with Monday-first weekday headers, month navigation/Today, overdue/completed styling, up to 3 chips per day with “+n more”, click-to-edit; added missing chevron icons.  
- Verification: type-check/build; live `/tasks` 200 with the new markup in the bundle.

**M15 — Hydration mismatches on timestamps (Medium)**  
- Components: 7 views previously calling `relativeTime()` during SSR  
- Root cause: “2 minutes ago” differed between server and client render, producing React hydration warnings.  
- Fix: new `src/components/ui/time-ago.tsx` renders a stable absolute string on the server and upgrades to relative time after mount (60 s refresh, `suppressHydrationWarning`) across tasks, notes, projects, automations, assistant, notifications and quick list.  
- Verification: type-check; no hydration warnings in the dev log during full-page smoke.

**L9 — Assistant opened an empty transcript (Low UX)**  
- Component: `src/components/assistant/assistant-view.tsx`  
- Fix: start on a fresh conversation; history loads only when selected, so an empty transcript is never shown for a conversation that has messages.

**L1 — `togglePinNoteAction` trusted its input (Low)**  
- Now parses `isPinned` with zod instead of passing an unvalidated value to the database.

**L2 — Bulk completion skipped automations (Low)**  
- `bulkTaskAction` now resolves owned ids before mutating and fires `TASK_COMPLETED` triggers for completed tasks, matching single-task behaviour.

**L3 — Command palette could show stale results (Low)**  
- Responses for a query the user has already replaced are ignored via a ref.

**L4 — Chat stream could throw on malformed frames (Low)**  
- SSE JSON parsing is guarded and the stream is aborted on unmount.

**L5 — Rate-limiter map could grow without bound (Low)**  
- Adds a hard cap that evicts the soonest-resetting entries under a unique-key spray.

**L6 — Expired sessions accumulated (Low)**  
- Deleted opportunistically for the user on login.

**L7 — Unbounded action inputs (Low)**  
- Conversation ids/query strings validated (≤64/≤120 chars); AI conversation capped at 200 messages.

**L8 — Dead preference controls (Low)**  
- `emailDigest` and `aiAutoSuggest` toggles removed from the settings UI because nothing consumed them (schema fields kept for compatibility).

---

## 3. Dependency status

`npm audit` before: **11 advisories** (2 critical, 3 high, 6 moderate).  
After the compatible fix pass: **10 advisories** (2 critical, 2 high, 6 moderate). `effect` was updated **3.21.0 → 3.22.6** (non-breaking; advisory resolved).

| Package | Severity | Scope | Status | Why not fixed |
| --- | --- | --- | --- | --- |
| `tinypool` (via `vitest`) | Critical | dev only | **Not fixed** | Only fix is `vitest@5` (major). Test runner is not exposed at runtime; exploit needs local control of worker options |
| `vitest` / `@vitest/mocker` | Critical / Moderate | dev only | **Not fixed** | Vitest 5 major; no runtime exposure |
| `postcss` (bundled by `next`) | High | build-time CSS toolchain | **Not fixed** | Requires `next@16` (major). Not reachable from request input in this app |
| `zod` (< 4.6.6) | High | runtime | **Mitigated, not upgraded** | Fix is zod 4 (major; schemas use v3 APIs). Compensating controls: bounded body sizes (64 KB chat, 900 KB flush, 4 MB server-action limit), strict schemas with `.max()` on all user strings/arrays, early `content-length` rejection |
| `next` (postcss advisory) | Moderate | framework | **Not fixed** | Same Next 16 major upgrade |
| `esbuild` / `@esbuild-kit/*` / `drizzle-kit` | Moderate | dev tooling | **Not fixed** | Requires drizzle-kit major; local dev only |

No uncontrolled major upgrades were performed. The lockfile change is limited to `effect`.

---

## 4. Verification performed

### Gates (final)

| Gate | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npx next lint` | ✔ No ESLint warnings or errors |
| `npx vitest run` | **75 passed / 75**, 13 files |
| `npm run build` | success, 26 routes, middleware 34.3 kB |
| Dev startup | `✓ Ready in 1.98s` on `0.0.0.0:3000` |

### Automated tests added (23)

- `tests/security.test.ts` (20): redirect hardening incl. dot-segment bypass; constant-time compare incl. length mismatch; cross-origin/referer detection incl. proxy `Host`; email escaping; live/expired/unknown/revoked session resolution; single-use and purpose-bound tokens; rate limiting; cross-tenant task→event and event→task retargeting; notes→foreign folder/project; inverted event ranges; user-scoped queries; Markdown XSS (script/img/iframe/svg/`javascript:`/`data:`); prompt-injection guard; password-hash non-exposure.
- `tests/settings.test.ts` (2): concurrent first-load settings creation; stable later reads.
- `tests/calendar-range.test.ts` (3): month padding for Monday/Sunday weeks, week window, day window (guards the recursion regression).
- Pre-existing suites (events/conflicts, tasks, automations, notes, search/analytics, auth, AI, projects, validation, journey) all still pass unchanged — **no tests were disabled, skipped or deleted**.

### Live localhost verification (`npm run dev`)

**URL served and verified: http://localhost:3000** (also reachable on the sandbox preview proxy).

| Check | Result |
| --- | --- |
| All app pages as signed-in user (`/overview`, `/tasks`, `/notes`, `/projects`, `/calendar`, `/goals`, `/automations`, `/assistant`, `/analytics`, `/notifications`, `/settings`) | 200 |
| Auth pages (`/login`, `/register`, `/forgot-password`) while signed in | 307 → `/overview` (expected) |
| Unauthenticated `/overview` | 307 → `/login?next=%2Foverview` |
| Unauthenticated APIs | `/api/notifications` 401, `/api/ai/chat` POST 401 |
| Cross-origin POSTs (`/api/ai/chat`, `/api/notes/flush`, `/api/automations/run`) | 403 |
| Missing-Origin session POST (`/api/notes/flush`, `/api/automations/run`) | 403 |
| Automation runner `GET` (browser) | 405 |
| Automation runner wrong/missing bearer | 401 |
| Invalid event range / range > 400 days | 400 with message |
| Invalid flush payload | 400 |
| Cross-user note flush | 404, data unchanged (verified) |
| Notifications payload | no `userId` |
| Server log during full smoke | no runtime errors, no hydration warnings, no secret/query logging |

### Production build verification (`next start`)

- `Content-Security-Policy`: `default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; img-src …; script-src 'self' 'unsafe-inline'; …; upgrade-insecure-requests`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Powered-By` absent
- `/login` 200, unauthenticated `/overview` 307 → login, unauthenticated APIs 401/403, automation `GET` 405

---

## 5. Remaining risks & limitations (accepted / not verified)

1. **Dependency majors not taken**: `next` 16, `zod` 4, `vitest` 5, `drizzle-kit` majors. Runtime advisories remain as described in §3; zod DoS is mitigated by input bounds but not eliminated.
2. **CSP uses `'unsafe-inline'` for scripts/styles** (Next.js inline bootstrap). A nonce-based CSP is the recommended next step; it requires threading a per-request nonce through the App Router.
3. **Rate limiting is in-memory and per process.** Multi-instance deployments must move buckets to Redis; limits reset on restart.
4. **No browser-level E2E suite** (no Chromium/Playwright in this environment). Auth UI flows (typing credentials, clicking submit, OAuth-style redirects) were verified by code review, unit tests, session-level HTTP checks and SSR, not by simulated clicks. No OAuth provider is implemented in this app, so there was no OAuth flow to test.
5. **AI provider paths were not exercised against a live LLM** (no `AI_API_KEY` in this environment). The app correctly reports “not configured”, falls back to the labelled rules engine, and the prompt-injection/system-prompt guard is unit-tested. Provider failure/abort handling is code-reviewed only.
6. **`timezone` is display-only**; scheduling anchors use the server/UTC time. Documented rather than silently “wired” to avoid changing scheduling behaviour.
7. **Email delivery requires a provider.** In development, links are returned only as an explicit preview; production never logs them. No real SMTP send was verified.
8. **`notFound()` on a streamed page can return HTTP 200 with 404 UI** (observed for a foreign note id). No data is included; the status code is a Next.js streaming limitation.
9. **PGlite (dev/test database)** is single-connection. The app pool is `max: 1`; concurrent external scripts must not hold the socket. This is a development-environment constraint, not an app defect.
10. **Server Actions rely on Next.js’s built-in origin checks**, not per-form CSRF tokens. Route handlers have explicit origin checks; if a reverse proxy rewrites `Host`/`Origin`, revisit `isSameOriginRequest`.

---

## 6. Recommended future improvements

1. Schedule the Next 16 / PostCSS and zod 4 upgrades with a dedicated regression cycle; then Vitest 5 for the dev-tool advisories.
2. Add nonce-based CSP and drop `'unsafe-inline'` from `script-src`.
3. Move rate limiting to Redis (or a gateway) and add per-account lockout/alerting.
4. Add Playwright E2E coverage for register → login → CRUD → AI fallback → logout, plus axe accessibility checks on every page.
5. Add TOTP/WebAuthn two-factor authentication and a “pending email” flow that keeps the old address active until the new one is verified.
6. Implement a real email transport (SMTP/API) with bounce handling and delivery observability.
7. Add soft delete / recycle bin for notes, tasks and projects to complement the destructive-action confirmations.
8. Add structured audit logging (actor, IP hash, action, target) for security-relevant events, with redaction.
9. Add database-level `EXPLAIN` budgets and indexes for the heaviest list/analytics queries as data grows.
10. Keep the new security tests in CI and add a dependency-audit job that fails on new high/critical advisories.

---

## 7. Behaviour changes introduced by the fixes

- Changing the account **email now requires the current password** and re-verification; the old address stops being the login address immediately.
- Changing the **password signs out all other devices** (current browser stays signed in).
- The automation runner accepts its secret **only via the `Authorization: Bearer` header** (query-string form removed) and returns **405** for browser `GET`s.
- AI chat, note flush and automation POSTs require a matching browser `Origin`/`Referer`; non-browser callers must send one.
- CSP/HSTS are emitted **only in production builds** (development keeps HMR working).
- Settings UI no longer shows the unused `emailDigest` and `aiAutoSuggest` toggles; the focus-block minutes control was added.

---

## 8. Files added/changed (high level)

- Added: `src/lib/security.ts`, `src/lib/safe-path.ts`, `src/components/ui/time-ago.tsx`, `src/app/api/notes/flush/route.ts`, `tests/security.test.ts`, `tests/settings.test.ts`, `tests/calendar-range.test.ts`, this report.
- Hardened: auth actions/session/tokens, settings/profile/password flows, all route handlers, note/event services, automation runner, middleware, Next config, rate limiter, AI provider/features/prompt, email templates, notification API, command palette, assistant view, chat hook, calendar, tasks, notes editor/workspace, settings UI, overview.
- Not changed: database schema/migrations, seeded production-style data, visual design system.
