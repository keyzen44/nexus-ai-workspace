import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/session'
import { listNotifications, unreadCount } from '@/lib/services/notifications'
import { PageHeader } from '@/components/page-header'
import { NotificationsView } from '@/components/notifications/notifications-view'

export const metadata: Metadata = { title: 'Notifications' }
export const dynamic = 'force-dynamic'

export default async function NotificationsPage() {
  const user = await requireUser()
  const [rows, unread] = await Promise.all([listNotifications(user.id, 100), unreadCount(user.id)])

  return (
    <div>
      <PageHeader eyebrow="Inbox" title="Notifications" description="Deadline reminders, automation activity and system messages." />
      <NotificationsView
        notifications={rows.map((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
          type: row.type,
          link: row.link,
          readAt: row.readAt ? row.readAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
        }))}
        unread={unread}
      />
    </div>
  )
}
