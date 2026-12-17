import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { listNotifications, unreadCount } from '@/lib/services/notifications'

export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const [notifications, unread] = await Promise.all([listNotifications(user.id, 20), unreadCount(user.id)])
  return NextResponse.json({ notifications, unread })
}
