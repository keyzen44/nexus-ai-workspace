import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { automations } from '@/lib/db/schema'
import { getCurrentUser } from '@/lib/auth/session'
import { serverEnv } from '@/lib/env'
import { rateLimit } from '@/lib/rate-limit'
import { runAutomationsForUser } from '@/lib/services/automations'
import { isSameOriginRequest, timingSafeEqualString } from '@/lib/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Automation runner.
 *
 * - `Authorization: Bearer <AUTOMATION_RUN_SECRET>` → runs every user's
 *   automations (intended for a cron job / scheduler). Accepted on GET or POST
 *   but **only** via the header: never via a query string, where the secret
 *   would leak into logs, proxies and referrers. Duplicate runs are harmless
 *   thanks to the per-automation dedupe keys.
 * - Otherwise an authenticated browser session runs only that user's rules, on
 *   POST with a same-origin check (defence-in-depth on top of SameSite=Lax).
 */
function readBearer(request: Request) {
  const header = request.headers.get('authorization') ?? ''
  return /^Bearer\s+/i.test(header) ? header.replace(/^Bearer\s+/i, '').trim() : ''
}

async function runScheduled(request: Request) {
  const secret = serverEnv.automationSecret
  const provided = readBearer(request)
  if (!secret || !provided || !timingSafeEqualString(provided, secret)) return null

  const userIds = await db
    .selectDistinct({ userId: automations.userId })
    .from(automations)
    .where(eq(automations.enabled, true))
  let executed = 0
  let failed = 0
  for (const { userId } of userIds) {
    const summary = await runAutomationsForUser(userId)
    executed += summary.executed
    failed += summary.failed
  }
  return NextResponse.json({ mode: 'scheduled', users: userIds.length, executed, failed })
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request, true)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.', code: 'CSRF' }, { status: 403 })
  }
  const scheduled = await runScheduled(request)
  if (scheduled) return scheduled

  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 })
  }
  try {
    rateLimit(`automations:api:${user.id}`, 10, 5 * 60_000)
  } catch {
    return NextResponse.json({ error: 'Too many runs. Try again shortly.' }, { status: 429 })
  }
  const summary = await runAutomationsForUser(user.id)
  return NextResponse.json({ mode: 'user', ...summary })
}

/** GET is reserved for the scheduler (header secret) — it must not mutate state for a browser session. */
export async function GET(request: Request) {
  const scheduled = await runScheduled(request)
  if (scheduled) return scheduled
  return NextResponse.json({ error: 'Use POST to run your automations.', code: 'METHOD_NOT_ALLOWED' }, { status: 405 })
}
