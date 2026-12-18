'use client'

import { useState, useTransition } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createEventAction, checkConflictsAction, updateEventAction } from '@/app/actions/events'

export type CalendarEventInput = {
  id?: string
  title: string
  description?: string | null
  location?: string | null
  startAt: string
  endAt: string
  allDay?: boolean
  color?: string
  category?: string
  recurrenceRule?: string | null
  reminderMinutes?: number | null
  taskId?: string | null
}

const COLORS = [
  { value: '#6366F1', label: 'Work' },
  { value: '#8B5CF6', label: 'Meeting' },
  { value: '#10B981', label: 'Focus' },
  { value: '#F59E0B', label: 'Personal' },
  { value: '#EF4444', label: 'Urgent' },
]

function toInput(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function EventForm({
  event,
  defaultStart,
  defaultEnd,
  tasks,
  onSuccess,
  onCancel,
}: {
  event?: CalendarEventInput | null
  defaultStart?: string
  defaultEnd?: string
  tasks: { id: string; title: string }[]
  onSuccess: () => void
  onCancel: () => void
}) {
  const [form, setForm] = useState({
    title: event?.title ?? '',
    description: event?.description ?? '',
    location: event?.location ?? '',
    startAt: toInput(event?.startAt ?? defaultStart ?? new Date().toISOString()),
    endAt: toInput(event?.endAt ?? defaultEnd ?? new Date(Date.now() + 3_600_000).toISOString()),
    allDay: event?.allDay ?? false,
    color: event?.color ?? '#6366F1',
    recurrenceRule: event?.recurrenceRule ?? '',
    reminderMinutes: event?.reminderMinutes ? String(event.reminderMinutes) : '10',
    taskId: event?.taskId ?? 'none',
  })
  const [conflicts, setConflicts] = useState<{ id: string; title: string; startAt: string | Date; endAt: string | Date }[]>([])
  const [checked, setChecked] = useState(false)
  const [pending, startTransition] = useTransition()

  const submit = async (force = false) => {
    if (!form.title.trim() || !form.startAt || !form.endAt) {
      toast.error('Title, start and end are required.')
      return
    }
    if (new Date(form.endAt) <= new Date(form.startAt)) {
      toast.error('The end time must be after the start time.')
      return
    }

    if (!force) {
      const check = await checkConflictsAction(new Date(form.startAt).toISOString(), new Date(form.endAt).toISOString(), event?.id)
      if (check.ok && check.data.conflicts.length > 0) {
        setConflicts(check.data.conflicts)
        setChecked(true)
        return
      }
    }

    startTransition(async () => {
      const payload = {
        title: form.title,
        description: form.description || null,
        location: form.location || null,
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
        allDay: form.allDay,
        color: form.color,
        category: form.color === '#8B5CF6' ? 'meeting' : form.color === '#10B981' ? 'focus' : 'work',
        recurrenceRule: form.recurrenceRule || null,
        reminderMinutes: form.reminderMinutes ? Number(form.reminderMinutes) : null,
        taskId: form.taskId === 'none' ? null : form.taskId,
      }
      const result = event ? await updateEventAction(event.id!, payload) : await createEventAction(payload)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(event ? 'Event updated' : 'Event scheduled')
      onSuccess()
    })
  }

  return (
    <div className="space-y-4">
      {checked && conflicts.length > 0 && (
        <div className="space-y-2 rounded-lg border border-[rgb(var(--warning)/0.35)] bg-[rgb(var(--warning)/0.08)] p-3 text-[12.5px] text-[rgb(var(--warning))]">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-4 w-4" /> Scheduling conflict detected
          </p>
          <ul className="space-y-0.5 pl-5">
            {conflicts.map((conflict) => (
              <li key={conflict.id} className="list-disc">
                {conflict.title} —{' '}
                {new Date(conflict.startAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} to{' '}
                {new Date(conflict.endAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
              </li>
            ))}
          </ul>
          <p className="text-[11.5px]">You can still save if the overlap is intentional.</p>
        </div>
      )}

      <div className="space-y-1.5">
        <Label>Title</Label>
        <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Design review" autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Starts</Label>
          <Input type="datetime-local" value={form.startAt} onChange={(event) => setForm({ ...form, startAt: event.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Ends</Label>
          <Input type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Calendar</Label>
          <Select value={form.color} onValueChange={(value) => setForm({ ...form, color: value })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {COLORS.map((color) => (
                <SelectItem key={color.value} value={color.value}>{color.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Repeat</Label>
          <Select value={form.recurrenceRule || 'none'} onValueChange={(value) => setForm({ ...form, recurrenceRule: value === 'none' ? '' : value })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Does not repeat</SelectItem>
              <SelectItem value="DAILY">Daily</SelectItem>
              <SelectItem value="WEEKLY">Weekly</SelectItem>
              <SelectItem value="MONTHLY">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Reminder (minutes before)</Label>
          <Input type="number" min={0} value={form.reminderMinutes} onChange={(event) => setForm({ ...form, reminderMinutes: event.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Linked task</Label>
          <Select value={form.taskId} onValueChange={(value) => setForm({ ...form, taskId: value })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No task</SelectItem>
              {tasks.map((task) => (
                <SelectItem key={task.id} value={task.id}>{task.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Location</Label>
        <Input value={form.location ?? ''} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Optional" />
      </div>
      <div className="space-y-1.5">
        <Label>Description</Label>
        <Textarea value={form.description ?? ''} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Agenda, links, context…" />
      </div>
      <div className="flex items-center justify-between rounded-lg border border-[rgb(var(--border)/0.12)] px-3 py-2">
        <div>
          <Label htmlFor="all-day">All day</Label>
          <p className="text-[11px] text-[rgb(var(--muted-foreground))]">Blocks the whole day instead of a time range.</p>
        </div>
        <Switch id="all-day" checked={form.allDay} onCheckedChange={(checked) => setForm({ ...form, allDay: checked })} />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={pending}>Cancel</Button>
        {checked && conflicts.length > 0 ? (
          <Button variant="destructive" onClick={() => submit(true)} loading={pending}>Save anyway</Button>
        ) : (
          <Button onClick={() => submit()} loading={pending}>{event ? 'Save event' : 'Create event'}</Button>
        )}
      </div>
    </div>
  )
}
