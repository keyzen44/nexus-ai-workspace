'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Columns3,
  Grid2x2,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { TaskForm } from './task-form'
import { bulkTaskAction, deleteTaskAction, reorderTaskAction, toggleTaskCompleteAction } from '@/app/actions/tasks'
import { cn, formatDate, formatDateTime } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'

export type ClientTask = {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  category: string | null
  tags: string[]
  dueDate: string | null
  projectId: string | null
  projectName: string | null
  estimatedMinutes: number | null
  recurrenceRule: string | null
  completedAt: string | null
  subtasks: { id: string; title: string; completed: boolean }[]
}

const COLUMNS = [
  { key: 'BACKLOG', label: 'Backlog' },
  { key: 'TODO', label: 'To do' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'REVIEW', label: 'Review' },
  { key: 'COMPLETED', label: 'Completed' },
]

const PRIORITY_VARIANT: Record<string, 'danger' | 'warning' | 'secondary' | 'outline'> = {
  URGENT: 'danger',
  HIGH: 'warning',
  MEDIUM: 'secondary',
  LOW: 'outline',
}

const PRIORITY_RANK: Record<string, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }

function isOverdue(task: ClientTask) {
  return Boolean(task.dueDate && task.status !== 'COMPLETED' && new Date(task.dueDate).getTime() < Date.now())
}

export function TasksView({
  tasks,
  projects,
  categories,
  initialTaskId,
}: {
  tasks: ClientTask[]
  projects: { id: string; name: string; color: string }[]
  categories: string[]
  initialTaskId?: string
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const initialTask = tasks.find((task) => task.id === initialTaskId) ?? null
  const [view, setView] = useState<'list' | 'board' | 'matrix' | 'calendar'>('list')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [priority, setPriority] = useState('ALL')
  const [project, setProject] = useState('ALL')
  const [category, setCategory] = useState('ALL')
  const [sort, setSort] = useState('due')
  const [due, setDue] = useState('ALL')
  const [selected, setSelected] = useState<string[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ClientTask | null>(initialTask)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [calendarAnchor, setCalendarAnchor] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const list = tasks.filter((task) => {
      if (status !== 'ALL' && task.status !== status) return false
      if (priority !== 'ALL' && task.priority !== priority) return false
      if (project !== 'ALL' && (task.projectId ?? 'none') !== project) return false
      if (category !== 'ALL' && (task.category ?? 'Uncategorised') !== category) return false
      if (term && !`${task.title} ${task.description ?? ''} ${task.category ?? ''} ${task.tags.join(' ')}`.toLowerCase().includes(term)) return false
      if (due === 'overdue' && !isOverdue(task)) return false
      if (due === 'today') {
        if (!task.dueDate) return false
        const date = new Date(task.dueDate)
        const today = new Date()
        if (date.toDateString() !== today.toDateString()) return false
      }
      if (due === 'week' && task.dueDate) {
        const diff = new Date(task.dueDate).getTime() - Date.now()
        if (diff < 0 || diff > 7 * 86_400_000) return false
      }
      return true
    })

    return list.sort((a, b) => {
      if (sort === 'priority') return (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0)
      if (sort === 'title') return a.title.localeCompare(b.title)
      if (sort === 'created') return (b.dueDate ?? '').localeCompare(a.dueDate ?? '')
      if (!a.dueDate) return 1
      if (!b.dueDate) return -1
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    })
  }, [tasks, search, status, priority, project, category, due, sort])

  const counts = useMemo(
    () => ({
      total: tasks.length,
      open: tasks.filter((task) => task.status !== 'COMPLETED').length,
      overdue: tasks.filter(isOverdue).length,
      completed: tasks.filter((task) => task.status === 'COMPLETED').length,
    }),
    [tasks],
  )

  const toggleComplete = (task: ClientTask) => {
    startTransition(async () => {
      const result = await toggleTaskCompleteAction(task.id, task.status !== 'COMPLETED')
      if (!result.ok) toast.error(result.error)
      else {
        toast.success(task.status === 'COMPLETED' ? 'Task reopened' : 'Task completed')
        router.refresh()
      }
    })
  }

  const moveTask = (taskId: string, newStatus: string) => {
    const task = tasks.find((item) => item.id === taskId)
    if (!task || task.status === newStatus) return
    startTransition(async () => {
      const result = await reorderTaskAction(taskId, newStatus, Date.now())
      if (!result.ok) toast.error(result.error)
      else {
        toast.success(`Moved to ${newStatus.replace('_', ' ').toLowerCase()}`)
        router.refresh()
      }
    })
  }

  const bulk = (action: 'complete' | 'delete' | 'priority' | 'status', value?: string) => {
    if (selected.length === 0) return
    startTransition(async () => {
      const result = await bulkTaskAction({
        ids: selected,
        action,
        ...(action === 'priority' ? { priority: value } : {}),
        ...(action === 'status' ? { status: value } : {}),
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`${result.data.count} task${result.data.count === 1 ? '' : 's'} updated`)
      setSelected([])
      router.refresh()
    })
  }

  const removeTask = () => {
    if (!deletingId) return
    startTransition(async () => {
      const result = await deleteTaskAction(deletingId)
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('Task deleted')
        router.refresh()
      }
      setDeletingId(null)
    })
  }

  const taskCard = (task: ClientTask, compact = false) => (
    <div
      key={task.id}
      draggable
      onDragStart={() => setDragging(task.id)}
      onDragEnd={() => setDragging(null)}
      className={cn(
        'group relative rounded-xl border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--card)/0.7)] p-3 transition-colors hover:border-[rgb(var(--accent)/0.35)]',
        compact && 'p-2.5',
        dragging === task.id && 'opacity-50',
      )}
    >
      <div className="flex items-start gap-2.5">
        <Checkbox checked={task.status === 'COMPLETED'} onCheckedChange={() => toggleComplete(task)} className="mt-0.5" aria-label={`Toggle ${task.title}`} />
        <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(task)}>
          <p className={cn('text-[13px] font-medium leading-snug', task.status === 'COMPLETED' && 'line-through text-[rgb(var(--muted-foreground))]')}>
            {task.title}
          </p>
          {!compact && task.description && (
            <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">{task.description}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[rgb(var(--muted-foreground))]">
            <Badge variant={PRIORITY_VARIANT[task.priority] ?? 'secondary'} className="px-1.5 py-0 text-[9.5px]">
              {task.priority.toLowerCase()}
            </Badge>
            {task.dueDate && (
              <span className={cn('inline-flex items-center gap-1', isOverdue(task) && 'text-[rgb(var(--error))]')}>
                <CalendarDays className="h-3 w-3" />
                <TimeAgo date={task.dueDate} />
              </span>
            )}
            {task.projectName && <span className="truncate">· {task.projectName}</span>}
            {task.subtasks.length > 0 && (
              <span>
                · {task.subtasks.filter((sub) => sub.completed).length}/{task.subtasks.length} subtasks
              </span>
            )}
            {task.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="rounded bg-[rgb(var(--muted)/0.8)] px-1.5 py-0.5">#{tag}</span>
            ))}
          </div>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="opacity-0 transition-opacity group-hover:opacity-100" aria-label="Task actions">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditing(task)}>
              <Pencil /> Edit task
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => toggleComplete(task)}>
              <CheckCircle2 /> {task.status === 'COMPLETED' ? 'Reopen' : 'Mark complete'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => setDeletingId(task.id)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={view} onValueChange={(value) => setView(value as typeof view)}>
            <TabsList>
              <TabsTrigger value="list"><List className="h-3.5 w-3.5" /> List</TabsTrigger>
              <TabsTrigger value="board"><Columns3 className="h-3.5 w-3.5" /> Board</TabsTrigger>
              <TabsTrigger value="matrix"><Grid2x2 className="h-3.5 w-3.5" /> Matrix</TabsTrigger>
              <TabsTrigger value="calendar"><CalendarDays className="h-3.5 w-3.5" /> Calendar</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-1.5 text-[11px] text-[rgb(var(--muted-foreground))]">
            <Badge variant="secondary">{counts.open} open</Badge>
            {counts.overdue > 0 && <Badge variant="danger">{counts.overdue} overdue</Badge>}
            <Badge variant="success">{counts.completed} done</Badge>
          </div>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> New task
        </Button>
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tasks…" className="h-9 pl-8 text-[13px]" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-[132px] text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {COLUMNS.map((column) => <SelectItem key={column.key} value={column.key}>{column.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className="h-9 w-[124px] text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All priorities</SelectItem>
              {Object.keys(PRIORITY_RANK).map((value) => <SelectItem key={value} value={value}>{value.toLowerCase()}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={project} onValueChange={setProject}>
            <SelectTrigger className="h-9 w-[150px] text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All projects</SelectItem>
              <SelectItem value="none">No project</SelectItem>
              {projects.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-9 w-[140px] text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All categories</SelectItem>
              {categories.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={due} onValueChange={setDue}>
            <SelectTrigger className="h-9 w-[132px] text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Any date</SelectItem>
              <SelectItem value="today">Due today</SelectItem>
              <SelectItem value="week">Next 7 days</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="h-9 w-[136px] text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="due">Sort: due date</SelectItem>
              <SelectItem value="priority">Sort: priority</SelectItem>
              <SelectItem value="title">Sort: title</SelectItem>
            </SelectContent>
          </Select>
          {(search || status !== 'ALL' || priority !== 'ALL' || project !== 'ALL' || category !== 'ALL' || due !== 'ALL') && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatus('ALL')
                setPriority('ALL')
                setProject('ALL')
                setCategory('ALL')
                setDue('ALL')
              }}
            >
              <X className="h-3.5 w-3.5" /> Clear
            </Button>
          )}
        </div>

        {selected.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-[rgb(var(--accent)/0.3)] bg-[rgb(var(--accent)/0.08)] px-2.5 py-1.5">
            <span className="text-[12px] font-medium">{selected.length} selected</span>
            <Button size="sm" variant="secondary" onClick={() => bulk('complete')}>Complete</Button>
            <Select onValueChange={(value) => bulk('status', value)}>
              <SelectTrigger className="h-8 w-[130px] text-[12px]"><SelectValue placeholder="Set status" /></SelectTrigger>
              <SelectContent>
                {COLUMNS.map((column) => <SelectItem key={column.key} value={column.key}>{column.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select onValueChange={(value) => bulk('priority', value)}>
              <SelectTrigger className="h-8 w-[130px] text-[12px]"><SelectValue placeholder="Set priority" /></SelectTrigger>
              <SelectContent>
                {Object.keys(PRIORITY_RANK).map((value) => <SelectItem key={value} value={value}>{value.toLowerCase()}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="sm" variant="destructive" onClick={() => bulk('delete')}>Delete</Button>
            <button onClick={() => setSelected([])} className="ml-auto text-[11.5px] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]">Clear selection</button>
          </div>
        )}
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks match these filters"
          description="Adjust the filters or create a new task to get started."
          action={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> New task</Button>}
        />
      ) : view === 'list' ? (
        <div className="space-y-2">
          {filtered.map((task) => (
            <div key={task.id} className="flex items-start gap-2">
              <div className="pt-3">
                <Checkbox
                  checked={selected.includes(task.id)}
                  onCheckedChange={(checked) =>
                    setSelected((prev) => (checked ? [...prev, task.id] : prev.filter((id) => id !== task.id)))
                  }
                  aria-label={`Select ${task.title}`}
                />
              </div>
              <div className="flex-1">{taskCard(task)}</div>
            </div>
          ))}
        </div>
      ) : view === 'board' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {COLUMNS.map((column) => {
            const columnTasks = filtered.filter((task) => task.status === column.key)
            return (
              <div
                key={column.key}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => dragging && moveTask(dragging, column.key)}
                className="rounded-xl border border-[rgb(var(--border)/0.1)] bg-[rgb(var(--surface)/0.35)] p-2"
              >
                <div className="flex items-center justify-between px-1 pb-2">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{column.label}</p>
                  <span className="rounded-full bg-[rgb(var(--muted)/0.8)] px-1.5 text-[10px] tabular-nums">{columnTasks.length}</span>
                </div>
                <div className="min-h-[80px] space-y-2">
                  {columnTasks.map((task) => taskCard(task, true))}
                  {columnTasks.length === 0 && (
                    <p className="px-2 py-6 text-center text-[11px] text-[rgb(var(--muted-foreground))]">Drop tasks here</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : view === 'matrix' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[
            { key: 'do', label: 'Do first', hint: 'High priority · due soon', test: (task: ClientTask) => PRIORITY_RANK[task.priority] >= 3 && task.dueDate && new Date(task.dueDate).getTime() < Date.now() + 3 * 86_400_000 },
            { key: 'schedule', label: 'Schedule', hint: 'High priority · due later', test: (task: ClientTask) => PRIORITY_RANK[task.priority] >= 3 && (!task.dueDate || new Date(task.dueDate).getTime() >= Date.now() + 3 * 86_400_000) },
            { key: 'delegate', label: 'Quick wins', hint: 'Lower priority · due soon', test: (task: ClientTask) => PRIORITY_RANK[task.priority] < 3 && task.dueDate && new Date(task.dueDate).getTime() < Date.now() + 3 * 86_400_000 },
            { key: 'later', label: 'Later', hint: 'Lower priority · no near deadline', test: (task: ClientTask) => PRIORITY_RANK[task.priority] < 3 && (!task.dueDate || new Date(task.dueDate).getTime() >= Date.now() + 3 * 86_400_000) },
          ].map((quadrant) => {
            const items = filtered.filter((task) => task.status !== 'COMPLETED' && quadrant.test(task))
            return (
              <Card key={quadrant.key} className="p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <p className="text-[12.5px] font-semibold">{quadrant.label}</p>
                    <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">{quadrant.hint}</p>
                  </div>
                  <Badge variant="secondary">{items.length}</Badge>
                </div>
                <div className="space-y-2">
                  {items.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-[rgb(var(--muted-foreground))]">Nothing here</p>
                  ) : (
                    items.map((task) => taskCard(task, true))
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      ) : view === 'calendar' ? (
        <Card className="p-3">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[13px] font-semibold">
                {calendarAnchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </p>
              <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
                {filtered.filter((task) => task.dueDate).length} task(s) with due dates in this list
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setCalendarAnchor(new Date(calendarAnchor.getFullYear(), calendarAnchor.getMonth() - 1, 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setCalendarAnchor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</Button>
              <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setCalendarAnchor(new Date(calendarAnchor.getFullYear(), calendarAnchor.getMonth() + 1, 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-[rgb(var(--border)/0.1)] bg-[rgb(var(--border)/0.08)]">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <div key={day} className="bg-[rgb(var(--surface)/0.7)] px-2 py-1.5 text-center text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                {day}
              </div>
            ))}
            {(() => {
              const first = new Date(calendarAnchor.getFullYear(), calendarAnchor.getMonth(), 1)
              const offset = (first.getDay() + 6) % 7 // Monday-first
              const start = new Date(first)
              start.setDate(first.getDate() - offset)
              const today = new Date().toDateString()
              return Array.from({ length: 42 }, (_, index) => {
                const day = new Date(start)
                day.setDate(start.getDate() + index)
                const dayTasks = filtered.filter((task) => task.dueDate && new Date(task.dueDate).toDateString() === day.toDateString())
                const isCurrentMonth = day.getMonth() === calendarAnchor.getMonth()
                return (
                  <div
                    key={day.toISOString()}
                    className={cn('min-h-[84px] bg-[rgb(var(--card))] p-1.5', !isCurrentMonth && 'opacity-45', day.toDateString() === today && 'ring-1 ring-inset ring-[rgb(var(--accent)/0.4)]')}
                  >
                    <p className="mb-1 text-[10.5px] tabular-nums text-[rgb(var(--muted-foreground))]">{day.getDate()}</p>
                    <div className="space-y-1">
                      {dayTasks.slice(0, 3).map((task) => (
                        <button
                          key={task.id}
                          onClick={() => setEditing(task)}
                          className={cn(
                            'block w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] transition-colors hover:bg-[rgb(var(--accent)/0.2)]',
                            task.status === 'COMPLETED'
                              ? 'bg-[rgb(var(--success)/0.12)] text-[rgb(var(--success))] line-through'
                              : task.priority === 'URGENT' || task.priority === 'HIGH'
                                ? 'bg-[rgb(var(--error)/0.12)] text-[rgb(var(--error))]'
                                : 'bg-[rgb(var(--muted)/0.8)]',
                          )}
                          title={task.title}
                        >
                          {task.title}
                        </button>
                      ))}
                      {dayTasks.length > 3 && <p className="px-1 text-[9.5px] text-[rgb(var(--muted-foreground))]">+{dayTasks.length - 3} more</p>}
                    </div>
                  </div>
                )
              })
            })()}
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {Object.entries(
            filtered.reduce<Record<string, ClientTask[]>>((groups, task) => {
              const key = task.dueDate ? new Date(task.dueDate).toDateString() : 'No due date'
              groups[key] = [...(groups[key] ?? []), task]
              return groups
            }, {}),
          )
            .sort(([a], [b]) => (a === 'No due date' ? 1 : b === 'No due date' ? -1 : new Date(a).getTime() - new Date(b).getTime()))
            .map(([day, items]) => (
              <Card key={day} className="p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[12.5px] font-semibold">
                    {day === 'No due date' ? day : formatDate(day, 'EEEE, MMM d')}
                  </p>
                  <Badge variant="secondary">{items.length}</Badge>
                </div>
                <div className="space-y-2">{items.map((task) => taskCard(task, true))}</div>
              </Card>
            ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Create a task</DialogTitle>
            <DialogDescription>Capture the work, then refine priority and timing.</DialogDescription>
          </DialogHeader>
          <TaskForm
            projects={projects}
            onSuccess={() => {
              setCreateOpen(false)
              router.refresh()
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit task</DialogTitle>
            <DialogDescription>
              {editing?.dueDate ? `Currently due ${formatDateTime(editing.dueDate)}` : 'No due date set'}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <TaskForm
              projects={projects}
              allowNaturalLanguage={false}
              task={{
                id: editing.id,
                title: editing.title,
                description: editing.description,
                status: editing.status,
                priority: editing.priority,
                projectId: editing.projectId,
                category: editing.category,
                tags: editing.tags,
                dueDate: editing.dueDate,
                estimatedMinutes: editing.estimatedMinutes,
                recurrenceRule: editing.recurrenceRule,
                subtasks: editing.subtasks,
              }}
              onSuccess={() => {
                setEditing(null)
                router.refresh()
              }}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deletingId)} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>This permanently removes the task and its subtasks. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={removeTask}>Delete task</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
