import { and, desc, eq, inArray, isNull, count } from 'drizzle-orm'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'

export type NotificationType = (typeof notifications.$inferSelect)['type']

export async function createNotification(input: {
  userId: string
  type: NotificationType
  title: string
  body?: string | null
  link?: string | null
}) {
  const [row] = await db.insert(notifications).values(input).returning()
  return row
}

export async function listNotifications(userId: string, limit = 30) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
}

export async function unreadCount(userId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
  return row?.value ?? 0
}

export async function markRead(userId: string, ids: string[]) {
  if (ids.length === 0) return
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), inArray(notifications.id, ids)))
}

export async function markAllRead(userId: string) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
}

export async function deleteNotification(userId: string, id: string) {
  const deleted = await db
    .delete(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.id, id)))
    .returning({ id: notifications.id })
  return deleted.length > 0
}
