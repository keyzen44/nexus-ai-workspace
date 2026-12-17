import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { automations } from '@/lib/db/schema'
import { getCurrentUser } from '@/lib/auth/session'
import { serverEnv } from '@/lib/env'
import { runAutomationsForUser } from '@/lib/services/automations'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Automation runner.
 *
 * - `Authorization: Bearer <AUTOMATION_RUN_SECRET>` → runs every user's
 *   automations (intended for a cron job / scheduler). Duplicate runs are
 *   harmless thanks to the per-automation dedupe keys.
 * - Otherwise an authenticated browser session runs only that user's rules.
 */
async function handle(request: Request) {
  const secret = serverEnv.automationSecret
  const authHeader = request.headers.get('authorization') ?? ''
  const provided = authHeader.replace(/^Bearer\s+/i, '') || new URL(request.url).searchParams.get('secret') || ''

  if (secret && provided && provided === secret) {
    const userIds = await db.selectDistinct({ userId: automations.userId }).from(automations).where(eq(automations.enabled, true))
    let executed = 0
    let failed = 0
    const results = []
    for (const { userId } of userIds) {
      const summary = await runAutomationsForUser(userId)
      executed += summary.executed
      failed += summary.failed
      results.push({ userId, ...summary })
    }
    return NextResponse.json({ mode: 'scheduled', users: userIds.length, executed, failed, results })
  }

  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 })
  }
  const summary = await runAutomationsForUser(user.id)
  return NextResponse.json({ mode: 'user', ...summary })
}

export async function POST(request: Request) {
  return handle(request)
}

export async function GET(request: Request) {
  return handle(request)
}
