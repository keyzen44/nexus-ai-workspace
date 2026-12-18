'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarClock, Flame } from 'lucide-react'
import { toast } from 'sonner'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { toggleTaskCompleteAction } from '@/app/actions/tasks'
import { cn } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'

export type QuickTask = {
  id: string
  title: string
  priority: string
  dueDate: string | null
  projectName?: string | null
  score?: number
  status?: string
}

const PRIORITY_VARIANT: Record<string, 'danger' | 'warning' | 'secondary' | 'outline'> = {
  URGENT: 'danger',
  HIGH: 'warning',
  MEDIUM: 'secondary',
  LOW: 'outline',
}

export function TaskQuickList({ tasks, emptyLabel }: { tasks: QuickTask[]; emptyLabel: string }) {
  const router = useRouter()
  const [done, setDone] = useState<Record<string, boolean>>({})
  const [pending, startTransition] = useTransition()

  if (tasks.length === 0) {
    return <p className="py-6 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">{emptyLabel}</p>
  }

  return (
    <ul className="space-y-1">
      {tasks.map((task) => {
        const overdue = task.dueDate ? new Date(task.dueDate).getTime() < Date.now() : false
        return (
          <li
            key={task.id}
            className={cn(
              'group flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-[rgb(var(--muted)/0.5)]',
              (done[task.id] || pending) && 'opacity-60',
            )}
          >
            <Checkbox
              className="mt-0.5"
              checked={Boolean(done[task.id])}
              onCheckedChange={(checked) => {
                const value = Boolean(checked)
                setDone((prev) => ({ ...prev, [task.id]: value }))
                startTransition(async () => {
                  const result = await toggleTaskCompleteAction(task.id, value)
                  if (!result.ok) {
                    setDone((prev) => ({ ...prev, [task.id]: false }))
                    toast.error(result.error)
                    return
                  }
                  toast.success('Task completed')
                  router.refresh()
                })
              }}
              aria-label={`Complete ${task.title}`}
            />
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-[13px] leading-tight', done[task.id] && 'line-through')}>{task.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[rgb(var(--muted-foreground))]">
                <Badge variant={PRIORITY_VARIANT[task.priority] ?? 'secondary'} className="px-1.5 py-0 text-[10px]">
                  {task.priority.toLowerCase()}
                </Badge>
                {task.dueDate && (
                  <span className={cn('inline-flex items-center gap-1', overdue && 'text-[rgb(var(--error))]')}>
                    <CalendarClock className="h-3 w-3" />
                    {overdue ? 'overdue ' : ''}<TimeAgo date={task.dueDate} />
                  </span>
                )}
                {task.projectName && <span className="truncate">· {task.projectName}</span>}
                {typeof task.score === 'number' && task.score > 0 && (
                  <span className="inline-flex items-center gap-0.5" title="Deterministic priority score">
                    <Flame className="h-3 w-3 text-[rgb(var(--warning))]" />
                    {Math.round(task.score)}
                  </span>
                )}
              </div>
            </div>
          </li>
        )
      })}
      <li className="pt-1">
        <Link href="/tasks" className="text-[11.5px] text-[rgb(var(--accent))] hover:underline">
          View all tasks →
        </Link>
      </li>
    </ul>
  )
}
