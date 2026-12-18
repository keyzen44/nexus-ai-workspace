import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { activityLog } from '@/lib/db/schema'

export type ActivityEntity = 'task' | 'project' | 'note' | 'goal' | 'event' | 'automation' | 'settings'

export async function logActivity(input: {
  userId: string
  entityType: ActivityEntity
  entityId?: string | null
  action: string
  summary: string
  metadata?: Record<string, unknown>
}) {
  await db.insert(activityLog).values({
    userId: input.userId,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    action: input.action,
    summary: input.summary,
    metadata: input.metadata ?? null,
  })
}

export async function listActivity(userId: string, limit = 12) {
  return db
    .select()
    .from(activityLog)
    .where(eq(activityLog.userId, userId))
    .orderBy(desc(activityLog.createdAt))
    .limit(limit)
}
