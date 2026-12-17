import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { listNotifications, unreadCount } from '@/lib/services/notifications'

export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const [rows, unread] = await Promise.all([listNotifications(user.id, 20), unreadCount(user.id)])
  // Only the fields the UI needs — never echo internal columns such as userId.
  const notifications = rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt,
    createdAt: row.createdAt,
  }))
  return NextResponse.json({ notifications, unread })
}
