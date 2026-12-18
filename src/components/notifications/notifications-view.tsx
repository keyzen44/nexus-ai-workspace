'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, Filter, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationsReadAction,
} from '@/app/actions/notifications'
import { cn, formatDateTime } from '@/lib/utils'

export type NotificationRow = {
  id: string
  title: string
  body: string | null
  type: string
  link: string | null
  readAt: string | null
  createdAt: string
}

const TYPE_TONES: Record<string, string> = {
  DEADLINE: 'bg-[rgb(var(--warning)/0.14)] text-[rgb(var(--warning))]',
  OVERDUE: 'bg-[rgb(var(--error)/0.14)] text-[rgb(var(--error))]',
  REMINDER: 'bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]',
  AUTOMATION: 'bg-[rgb(var(--accent-2)/0.14)] text-[rgb(var(--accent-2))]',
  SYSTEM: 'bg-[rgb(var(--muted))] text-[rgb(var(--muted-foreground))]',
}

export function NotificationsView({ notifications, unread }: { notifications: NotificationRow[]; unread: number }) {
  const router = useRouter()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [, startTransition] = useTransition()
  const visible = filter === 'unread' ? notifications.filter((item) => !item.readAt) : notifications

  const markAll = () =>
    startTransition(async () => {
      const result = await markAllNotificationsReadAction()
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('All notifications marked as read')
        router.refresh()
      }
    })

  const markOne = (id: string) =>
    startTransition(async () => {
      const result = await markNotificationsReadAction([id])
      if (!result.ok) toast.error(result.error)
      else router.refresh()
    })

  const remove = (id: string) =>
    startTransition(async () => {
      const result = await deleteNotificationAction(id)
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('Notification deleted')
        router.refresh()
      }
    })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={filter === 'all' ? 'default' : 'secondary'} size="sm" onClick={() => setFilter('all')}>
          All <Badge variant="secondary" className="ml-1.5">{notifications.length}</Badge>
        </Button>
        <Button variant={filter === 'unread' ? 'default' : 'secondary'} size="sm" onClick={() => setFilter('unread')}>
          <Filter className="h-3.5 w-3.5" /> Unread <Badge variant="secondary" className="ml-1.5">{unread}</Badge>
        </Button>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={markAll} disabled={unread === 0}>
          <CheckCheck className="h-3.5 w-3.5" /> Mark all read
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/settings">Preferences</Link>
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={Bell} title="Nothing here" description="Automations, deadline reminders and system messages will appear in this centre." />
      ) : (
        <Card className="divide-y divide-[rgb(var(--border)/0.08)] overflow-hidden p-0">
          {visible.map((notification) => (
            <div key={notification.id} className={cn('group flex items-start gap-3 px-4 py-3', !notification.readAt && 'bg-[rgb(var(--accent)/0.04)]')}>
              <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold', TYPE_TONES[notification.type] ?? TYPE_TONES.SYSTEM)}>
                {notification.type.slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-[13px] font-medium">{notification.title}</p>
                  {!notification.readAt && <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--accent))]" />}
                </div>
                {notification.body && <p className="mt-0.5 text-[12px] text-[rgb(var(--muted-foreground))]">{notification.body}</p>}
                <div className="mt-1 flex items-center gap-3 text-[10.5px] text-[rgb(var(--muted-foreground))]">
                  <span>{formatDateTime(notification.createdAt)}</span>
                  {notification.link && <Link href={notification.link} className="text-[rgb(var(--accent))] hover:underline">Open</Link>}
                </div>
              </div>
              <div className="flex items-center gap-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                {!notification.readAt && (
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => markOne(notification.id)} aria-label="Mark as read">
                    <CheckCheck className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(notification.id)} aria-label="Delete notification">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
