'use client'

import { useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Loader2, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EventForm, type CalendarEventInput } from './event-form'
import { deleteEventAction, moveEventAction } from '@/app/actions/events'
import { acceptScheduleAction, proposeScheduleAction } from '@/app/actions/ai'
import { cn, formatTime } from '@/lib/utils'

type ViewMode = 'month' | 'week' | 'day'

const HOURS = Array.from({ length: 15 }, (_, index) => index + 7) // 07:00 → 21:00

async function fetchEvents(start: Date, end: Date) {
  const response = await fetch(`/api/events?start=${start.toISOString()}&end=${end.toISOString()}`, { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load events')
  return (await response.json()) as { events: CalendarEventInput[] }
}

export function rangeFor(view: ViewMode, anchor: Date, weekStartsOn: 0 | 1) {
  if (view === 'month') {
    // Full grid for the month, padded out to whole weeks for the visible cells.
    return {
      start: startOfWeek(startOfMonth(anchor), { weekStartsOn }),
      end: endOfWeek(endOfMonth(anchor), { weekStartsOn }),
    }
  }
  if (view === 'week') {
    return { start: startOfWeek(anchor, { weekStartsOn }), end: endOfWeek(anchor, { weekStartsOn }) }
  }
  return { start: startOfDay(anchor), end: addDays(startOfDay(anchor), 1) }
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function CalendarView({
  tasks,
  weekStartsOn = 1,
}: {
  tasks: { id: string; title: string }[]
  weekStartsOn?: 0 | 1
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [view, setView] = useState<ViewMode>('month')
  const [anchor, setAnchor] = useState(new Date())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<CalendarEventInput | null>(null)
  const [defaultRange, setDefaultRange] = useState<{ start: string; end: string } | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [resizing, setResizing] = useState<{ id: string; end: string } | null>(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleRequest, setScheduleRequest] = useState('Schedule 3 hours for studying this week')
  const [scheduleTask, setScheduleTask] = useState('none')
  const [proposal, setProposal] = useState<{
    blocks: { title: string; start: string; end: string; reason: string; taskId: string | null }[]
    conflicts: { title: string; start: string; end: string }[]
    note: string
    source: 'ai' | 'rules'
    requestedMinutes: number
    availableMinutes: number
  } | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [accepting, startAccept] = useTransition()
  const resizeRef = useRef<{ id: string; startMinutes: number; top: number } | null>(null)

  const range = useMemo(() => rangeFor(view, anchor, weekStartsOn), [view, anchor, weekStartsOn])
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['events', range.start.toISOString(), range.end.toISOString()],
    queryFn: () => fetchEvents(range.start, range.end),
  })
  const events = data?.events ?? []

  const days = useMemo(() => {
    if (view === 'month') return eachDayOfInterval({ start: range.start, end: range.end })
    if (view === 'week') return eachDayOfInterval({ start: range.start, end: range.end })
    return [startOfDay(anchor)]
  }, [view, range, anchor])

  const navigate = (direction: -1 | 1) => {
    if (view === 'month') setAnchor(addMonths(anchor, direction))
    else if (view === 'week') setAnchor(addWeeks(anchor, direction))
    else setAnchor(addDays(anchor, direction))
  }

  const openCreate = (day: Date, hour = 9) => {
    const start = new Date(day)
    start.setHours(hour, 0, 0, 0)
    const end = new Date(start.getTime() + 60 * 60_000)
    setEditing(null)
    setDefaultRange({ start: start.toISOString(), end: end.toISOString() })
    setDialogOpen(true)
  }

  const eventsForDay = (day: Date) =>
    events
      .filter((event) => isSameDay(new Date(event.startAt), day))
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())

  const moveToDay = (eventId: string, day: Date) => {
    const event = events.find((item) => item.id === eventId)
    if (!event || isSameDay(new Date(event.startAt), day)) return
    const originalStart = new Date(event.startAt)
    const duration = new Date(event.endAt).getTime() - originalStart.getTime()
    const nextStart = new Date(day)
    nextStart.setHours(originalStart.getHours(), originalStart.getMinutes(), 0, 0)
    startTransition(async () => {
      const result = await moveEventAction(eventId, nextStart.toISOString(), new Date(nextStart.getTime() + duration).toISOString())
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('Event moved')
        void refetch()
        router.refresh()
      }
    })
  }

  const commitResize = () => {
    if (!resizing) {
      resizeRef.current = null
      return
    }
    const event = events.find((item) => item.id === resizing.id)
    resizeRef.current = null
    if (!event) {
      setResizing(null)
      return
    }
    startTransition(async () => {
      const result = await moveEventAction(resizing.id, event.startAt, resizing.end)
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('Event duration updated')
        void refetch()
      }
      setResizing(null)
    })
  }

  const startResize = (event: CalendarEventInput, pointerEvent: React.PointerEvent) => {
    pointerEvent.stopPropagation()
    pointerEvent.preventDefault()
    const startMinutes = new Date(event.startAt).getHours() * 60 + new Date(event.startAt).getMinutes()
    const container = (pointerEvent.currentTarget as HTMLElement).closest('[data-week-grid]') as HTMLElement | null
    if (!container) return
    const rect = container.getBoundingClientRect()
    resizeRef.current = { id: event.id!, startMinutes, top: rect.top }
    setResizing({ id: event.id!, end: event.endAt })

    const move = (moveEvent: PointerEvent) => {
      const offsetY = moveEvent.clientY - rect.top
      const minutes = Math.max(15, Math.round((offsetY / rect.height) * (HOURS.length * 60) / 15) * 15)
      const day = startOfDay(new Date(event.startAt))
      const end = new Date(day.getTime() + (HOURS[0] * 60 + minutes) * 60_000)
      if (end.getTime() > new Date(event.startAt).getTime()) {
        setResizing({ id: event.id!, end: end.toISOString() })
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      commitResize()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const runSchedule = async () => {
    setScheduleLoading(true)
    const result = await proposeScheduleAction(scheduleRequest, scheduleTask === 'none' ? null : scheduleTask)
    setScheduleLoading(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setProposal(result.data)
  }

  const eventPill = (event: CalendarEventInput, compact = true) => (
    <button
      key={event.id}
      draggable
      onDragStart={(dragEvent) => {
        dragEvent.stopPropagation()
        setDragging(event.id!)
      }}
      onClick={() => {
        setEditing(event)
        setDefaultRange(null)
        setDialogOpen(true)
      }}
      className={cn(
        'w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10.5px] font-medium transition-opacity hover:opacity-80',
        compact ? 'text-white' : 'text-white',
      )}
      style={{ background: event.color }}
      title={`${event.title} · ${formatTime(event.startAt)}`}
    >
      {!event.allDay && <span className="opacity-80">{formatTime(event.startAt)} </span>}
      {event.title}
    </button>
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Tabs value={view} onValueChange={(value) => setView(value as ViewMode)}>
            <TabsList>
              <TabsTrigger value="day">Day</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" onClick={() => navigate(-1)} aria-label="Previous"><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="secondary" size="sm" onClick={() => setAnchor(new Date())}>Today</Button>
            <Button variant="ghost" size="icon-sm" onClick={() => navigate(1)} aria-label="Next"><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <p className="text-[13px] font-medium">
            {view === 'month'
              ? format(anchor, 'MMMM yyyy')
              : view === 'week'
                ? `${format(range.start, 'MMM d')} – ${format(range.end, 'MMM d, yyyy')}`
                : format(anchor, 'EEEE, MMMM d, yyyy')}
          </p>
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[rgb(var(--muted-foreground))]" />}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setScheduleOpen(true)}>
            <Wand2 className="h-3.5 w-3.5" /> AI schedule
          </Button>
          <Button size="sm" onClick={() => openCreate(anchor)}>
            <Plus className="h-3.5 w-3.5" /> New event
          </Button>
        </div>
      </div>

      {view === 'month' && (
        <Card className="overflow-hidden p-0">
          <div className="grid grid-cols-7 border-b border-[rgb(var(--border)/0.1)] bg-[rgb(var(--surface)/0.5)]">
            {Array.from({ length: 7 }, (_, index) => WEEKDAY_LABELS[(index + weekStartsOn) % 7]).map((day) => (
              <div key={day} className="px-2 py-1.5 text-center text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const dayEvents = eventsForDay(day)
              const isToday = isSameDay(day, new Date())
              return (
                <div
                  key={day.toISOString()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => dragging && moveToDay(dragging, day)}
                  onDoubleClick={() => openCreate(day)}
                  className={cn(
                    'min-h-[104px] border-b border-r border-[rgb(var(--border)/0.08)] p-1.5 transition-colors hover:bg-[rgb(var(--muted)/0.25)]',
                    !isSameMonth(day, anchor) && 'opacity-45',
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <button
                      onClick={() => openCreate(day)}
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums transition-colors hover:bg-[rgb(var(--muted))]',
                        isToday && 'bg-[rgb(var(--accent))] font-semibold text-white hover:bg-[rgb(var(--accent))]',
                      )}
                    >
                      {format(day, 'd')}
                    </button>
                    {dayEvents.length > 2 && <span className="text-[9.5px] text-[rgb(var(--muted-foreground))]">+{dayEvents.length - 2}</span>}
                  </div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 2).map((event) => eventPill(event))}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {view === 'week' && (
        <Card className="overflow-hidden p-0">
          <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-[rgb(var(--border)/0.1)] bg-[rgb(var(--surface)/0.5)]">
            <div />
            {days.map((day) => (
              <div key={day.toISOString()} className={cn('px-1 py-1.5 text-center', isSameDay(day, new Date()) && 'bg-[rgb(var(--accent)/0.08)]')}>
                <p className="text-[10.5px] uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{format(day, 'EEE')}</p>
                <p className={cn('text-[12.5px] font-medium tabular-nums', isSameDay(day, new Date()) && 'text-[rgb(var(--accent))]')}>{format(day, 'd')}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[56px_repeat(7,1fr)]" data-week-grid style={{ height: HOURS.length * 52 }}>
            <div className="relative border-r border-[rgb(var(--border)/0.08)]">
              {HOURS.map((hour) => (
                <div key={hour} className="absolute left-0 right-0 border-t border-[rgb(var(--border)/0.06)] pr-1 text-right text-[9.5px] text-[rgb(var(--muted-foreground))]" style={{ top: (hour - HOURS[0]) * 52 }}>
                  <span className="-mt-1.5 inline-block">{String(hour).padStart(2, '0')}:00</span>
                </div>
              ))}
            </div>
            {days.map((day) => {
              const dayEvents = eventsForDay(day).filter((event) => !event.allDay)
              return (
                <div
                  key={day.toISOString()}
                  className="relative border-r border-[rgb(var(--border)/0.08)]"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => dragging && moveToDay(dragging, day)}
                  onDoubleClick={() => openCreate(day)}
                >
                  {HOURS.map((hour) => (
                    <div key={hour} className="border-t border-[rgb(var(--border)/0.06)]" style={{ height: 52 }} />
                  ))}
                  {dayEvents.map((event) => {
                    const start = new Date(event.startAt)
                    const previewEnd = resizing && resizing.id === event.id ? resizing.end : null
                    const end = previewEnd ? new Date(previewEnd) : new Date(event.endAt)
                    const startMinutes = start.getHours() * 60 + start.getMinutes()
                    const endMinutes = end.getHours() * 60 + end.getMinutes()
                    const top = ((startMinutes - HOURS[0] * 60) / 60) * 52
                    const height = Math.max(20, ((endMinutes - startMinutes) / 60) * 52)
                    if (startMinutes < HOURS[0] * 60) return null
                    return (
                      <div
                        key={event.id}
                        draggable
                        onDragStart={() => setDragging(event.id!)}
                        onClick={() => {
                          setEditing(event)
                          setDefaultRange(null)
                          setDialogOpen(true)
                        }}
                        className="absolute left-1 right-1 cursor-pointer overflow-hidden rounded-md px-1.5 py-1 text-[10.5px] text-white shadow-sm"
                        style={{ top, height, background: event.color }}
                        title={`${event.title} · ${formatTime(event.startAt)} – ${formatTime(event.endAt)}`}
                      >
                        <p className="truncate font-medium leading-tight">{event.title}</p>
                        <p className="truncate text-[9.5px] opacity-85">{formatTime(event.startAt)}</p>
                        <span
                          role="separator"
                          aria-label="Resize event"
                          onPointerDown={(pointerEvent) => startResize(event, pointerEvent)}
                          className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize bg-white/25 hover:bg-white/50"
                        />
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {view === 'day' && (
        <Card className="p-3">
          <div className="space-y-1">
            {HOURS.map((hour) => {
              const hourEvents = eventsForDay(anchor).filter((event) => {
                const start = new Date(event.startAt)
                return start.getHours() === hour
              })
              return (
                <div key={hour} className="flex min-h-[46px] items-start gap-3 border-t border-[rgb(var(--border)/0.07)] pt-1">
                  <span className="w-12 shrink-0 text-[10.5px] tabular-nums text-[rgb(var(--muted-foreground))]">{String(hour).padStart(2, '0')}:00</span>
                  <div className="flex-1 space-y-1">
                    {hourEvents.map((event) => (
                      <div key={event.id} className="flex items-center gap-2">
                        {eventPill(event, false)}
                        <span className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
                          {formatTime(event.startAt)} – {formatTime(event.endAt)}
                          {event.location ? ` · ${event.location}` : ''}
                        </span>
                      </div>
                    ))}
                    {hourEvents.length === 0 && (
                      <button onClick={() => openCreate(anchor, hour)} className="h-6 w-full rounded text-left text-[10.5px] text-transparent hover:bg-[rgb(var(--muted)/0.4)] hover:text-[rgb(var(--muted-foreground))]">
                        + add event
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <p className="text-[11px] text-[rgb(var(--muted-foreground))]">
        Drag events between days to reschedule · drag the bottom edge of a week event to resize · double-click a day to add an event.
      </p>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit event' : 'New event'}</DialogTitle>
            <DialogDescription>Conflicts are detected before saving using your real calendar.</DialogDescription>
          </DialogHeader>
          <EventForm
            event={editing}
            defaultStart={defaultRange?.start}
            defaultEnd={defaultRange?.end}
            tasks={tasks}
            onSuccess={() => {
              setDialogOpen(false)
              setEditing(null)
              void refetch()
              router.refresh()
            }}
            onCancel={() => setDialogOpen(false)}
          />
          {editing && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-[rgb(var(--error))] hover:text-[rgb(var(--error))]"
              onClick={() =>
                startTransition(async () => {
                  const result = await deleteEventAction(editing.id!)
                  if (!result.ok) toast.error(result.error)
                  else {
                    toast.success('Event deleted')
                    setDialogOpen(false)
                    setEditing(null)
                    void refetch()
                    router.refresh()
                  }
                })
              }
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete event
            </Button>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" /> AI smart scheduling</DialogTitle>
            <DialogDescription>
              NEXUS reads your calendar availability and working hours, then proposes focus blocks. Nothing is saved until you approve.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium" htmlFor="schedule-request">What do you want to schedule?</label>
              <Input id="schedule-request" value={scheduleRequest} onChange={(event) => setScheduleRequest(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium">Link to task (optional)</label>
              <Select value={scheduleTask} onValueChange={setScheduleTask}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No task</SelectItem>
                  {tasks.map((task) => <SelectItem key={task.id} value={task.id}>{task.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={runSchedule} loading={scheduleLoading} className="w-full">Find available time</Button>

            {proposal && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant={proposal.source === 'ai' ? 'violet' : 'secondary'}>{proposal.source === 'ai' ? 'AI reasoning' : 'Deterministic scheduler'}</Badge>
                  <span className="text-[11px] text-[rgb(var(--muted-foreground))]">
                    {proposal.blocks.length} blocks · {proposal.requestedMinutes} min requested
                  </span>
                </div>
                <p className="text-[12px] leading-relaxed text-[rgb(var(--muted-foreground))]">{proposal.note}</p>
                <ul className="space-y-1.5">
                  {proposal.blocks.map((block) => (
                    <li key={`${block.title}-${block.start}`} className="flex items-center gap-2 rounded-lg border border-[rgb(var(--border)/0.12)] px-2.5 py-1.5 text-[12px]">
                      <Clock className="h-3.5 w-3.5 text-[rgb(var(--accent))]" />
                      <span className="flex-1">{block.title}</span>
                      <span className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
                        {format(new Date(block.start), 'EEE HH:mm')} – {format(new Date(block.end), 'HH:mm')}
                      </span>
                    </li>
                  ))}
                  {proposal.blocks.length === 0 && <li className="text-[12px] text-[rgb(var(--warning))]">No free slots found in working hours this week.</li>}
                </ul>
                {proposal.blocks.length > 0 && (
                  <Button
                    className="w-full"
                    loading={accepting}
                    onClick={() =>
                      startAccept(async () => {
                        const result = await acceptScheduleAction(
                          proposal.blocks.map((block) => ({ title: block.title, start: block.start, end: block.end, taskId: block.taskId })),
                        )
                        if (!result.ok) {
                          toast.error(result.error)
                          return
                        }
                        toast.success(`${result.data.count} focus blocks added to your calendar`)
                        setScheduleOpen(false)
                        setProposal(null)
                        void refetch()
                        router.refresh()
                      })
                    }
                  >
                    <CalendarDays className="h-3.5 w-3.5" /> Approve & add {proposal.blocks.length} blocks
                  </Button>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
