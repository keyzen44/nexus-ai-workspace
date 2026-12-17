'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationsReadAction,
} from '@/app/actions/notifications'

type NotificationItem = {
  id: string
  type: string
  title: string
  body: string | null
  link: string | null
  readAt: string | null
  createdAt: string
}

async function fetchNotifications() {
  const response = await fetch('/api/notifications', { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load notifications')
  return (await response.json()) as { notifications: NotificationItem[]; unread: number }
}

const TYPE_STYLES: Record<string, string> = {
  DEADLINE: 'bg-[rgb(var(--warning)/0.16)] text-[rgb(var(--warning))]',
  OVERDUE: 'bg-[rgb(var(--error)/0.16)] text-[rgb(var(--error))]',
  REMINDER: 'bg-[rgb(var(--accent)/0.16)] text-[rgb(var(--accent))]',
  AUTOMATION: 'bg-[rgb(var(--accent-2)/0.16)] text-[rgb(var(--accent-2))]',
  SYSTEM: 'bg-[rgb(var(--muted))] text-[rgb(var(--muted-foreground))]',
}

export function NotificationsMenu() {
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['notifications'], queryFn: fetchNotifications, refetchInterval: 60_000 })
  const unread = data?.unread ?? 0

  const markAll = useMutation({
    mutationFn: () => markAllNotificationsReadAction(),
    onSuccess: () => {
      toast.success('All notifications marked as read')
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const markOne = useMutation({
    mutationFn: (id: string) => markNotificationsReadAction([id]),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteNotificationAction(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="relative">
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[rgb(var(--error))] px-1 text-[9px] font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-[rgb(var(--border)/0.1)] px-3 py-2.5">
          <div>
            <p className="text-[13px] font-medium">Notifications</p>
            <p className="text-[11px] text-[rgb(var(--muted-foreground))]">{unread} unread</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => markAll.mutate()} disabled={unread === 0 || markAll.isPending}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark all
          </Button>
        </div>
        <ScrollArea className="max-h-[380px]">
          {isLoading ? (
            <div className="space-y-2 p-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="shimmer h-14 rounded-lg" />
              ))}
            </div>
          ) : (data?.notifications.length ?? 0) === 0 ? (
            <p className="px-3 py-10 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">
              No notifications yet. Automations and deadline reminders will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[rgb(var(--border)/0.08)]">
              {data?.notifications.map((notification) => (
                <li key={notification.id} className={cn('group flex gap-2.5 px-3 py-2.5 transition-colors hover:bg-[rgb(var(--muted)/0.4)]', !notification.readAt && 'bg-[rgb(var(--accent)/0.05)]')}>
                  <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold', TYPE_STYLES[notification.type] ?? TYPE_STYLES.SYSTEM)}>
                    {notification.type.slice(0, 2)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium leading-tight">{notification.title}</p>
                    {notification.body && <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">{notification.body}</p>}
                    <div className="mt-1 flex items-center gap-2 text-[10.5px] text-[rgb(var(--muted-foreground))]">
                      <TimeAgo date={notification.createdAt} />
                      {notification.link && (
                        <Link href={notification.link} className="text-[rgb(var(--accent))] hover:underline" onClick={() => markOne.mutate(notification.id)}>
                          Open
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    {!notification.readAt && (
                      <button onClick={() => markOne.mutate(notification.id)} aria-label="Mark as read" className="text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]">
                        <CheckCheck className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button onClick={() => remove.mutate(notification.id)} aria-label="Delete notification" className="text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--error))]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
        <div className="border-t border-[rgb(var(--border)/0.1)] px-3 py-2">
          <Link href="/notifications" className="text-[11.5px] font-medium text-[rgb(var(--accent))] hover:underline">
            Open notification centre →
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
