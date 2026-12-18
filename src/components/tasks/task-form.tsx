'use client'

import { useState, useTransition } from 'react'
import { Sparkles, Loader2, Plus, X, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { createTaskAction, updateTaskAction } from '@/app/actions/tasks'
import { extractTaskDraftAction } from '@/app/actions/ai'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDateTime } from '@/lib/utils'

export type TaskFormValue = {
  id?: string
  title: string
  description?: string | null
  status?: string
  priority?: string
  projectId?: string | null
  category?: string | null
  tags?: string[]
  dueDate?: string | null
  estimatedMinutes?: number | null
  recurrenceRule?: string | null
  subtasks?: { id?: string; title: string; completed?: boolean }[]
}

type Draft = {
  title: string
  description: string | null
  dueDate: string | null
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  category: string | null
  estimatedMinutes: number | null
  subtasks: string[]
  source: 'ai' | 'rules'
}

const STATUS_OPTIONS = [
  { value: 'BACKLOG', label: 'Backlog' },
  { value: 'TODO', label: 'To do' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'REVIEW', label: 'Review' },
  { value: 'COMPLETED', label: 'Completed' },
]

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
]

function toLocalInput(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function TaskForm({
  projects,
  task,
  defaultStatus = 'TODO',
  onSuccess,
  onCancel,
  allowNaturalLanguage = true,
}: {
  projects: { id: string; name: string; color: string }[]
  task?: TaskFormValue | null
  defaultStatus?: string
  onSuccess?: (taskId?: string) => void
  onCancel?: () => void
  allowNaturalLanguage?: boolean
}) {
  const editing = Boolean(task?.id)
  const [nlText, setNlText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [pending, startTransition] = useTransition()

  const [form, setForm] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    status: task?.status ?? defaultStatus,
    priority: task?.priority ?? 'MEDIUM',
    projectId: task?.projectId ?? 'none',
    category: task?.category ?? '',
    dueDate: toLocalInput(task?.dueDate),
    estimatedMinutes: task?.estimatedMinutes ? String(task.estimatedMinutes) : '',
    tags: (task?.tags ?? []).join(', '),
    recurrenceRule: task?.recurrenceRule ?? '',
  })
  const [subtasks, setSubtasks] = useState<{ id?: string; title: string }[]>(
    (task?.subtasks ?? []).map((subtask) => ({ id: subtask.id, title: subtask.title })),
  )
  const [newSubtask, setNewSubtask] = useState('')
  const [error, setError] = useState<string | null>(null)

  const applyDraft = (value: Draft) => {
    setDraft(value)
    setForm((prev) => ({
      ...prev,
      title: value.title,
      description: value.description ?? prev.description,
      priority: value.priority,
      category: value.category ?? prev.category,
      dueDate: toLocalInput(value.dueDate),
      estimatedMinutes: value.estimatedMinutes ? String(value.estimatedMinutes) : prev.estimatedMinutes,
    }))
    if (value.subtasks.length > 0) setSubtasks(value.subtasks.map((title) => ({ title })))
  }

  const parseNaturalLanguage = async () => {
    if (!nlText.trim()) return
    setParsing(true)
    setError(null)
    const result = await extractTaskDraftAction(nlText)
    setParsing(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    applyDraft(result.data as Draft)
    toast.success(
      result.data.source === 'ai'
        ? 'AI extracted the task — review before saving.'
        : 'Rules-based extraction complete — review before saving.',
    )
  }

  const submit = () => {
    setError(null)
    if (!form.title.trim()) {
      setError('Give your task a title.')
      return
    }
    const payload = {
      title: form.title,
      description: form.description || null,
      status: form.status,
      priority: form.priority,
      projectId: form.projectId === 'none' ? null : form.projectId,
      category: form.category || null,
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 12),
      dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
      estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : null,
      recurrenceRule: (form.recurrenceRule || null) as 'DAILY' | 'WEEKLY' | 'MONTHLY' | null,
      ...(editing ? {} : { subtasks: subtasks.filter((s) => s.title.trim()).map((s) => ({ title: s.title }) ) }),
    }

    startTransition(async () => {
      const result = editing && task?.id ? await updateTaskAction({ ...payload, id: task.id }) : await createTaskAction(payload)
      if (!result.ok) {
        setError(result.error)
        toast.error(result.error)
        return
      }
      toast.success(editing ? 'Task updated' : 'Task created')
      if (!editing) {
        setForm({ ...form, title: '', description: '', dueDate: '', estimatedMinutes: '', tags: '', category: '' })
        setSubtasks([])
        setDraft(null)
        setNlText('')
      }
      onSuccess?.(result.data?.id)
    })
  }

  return (
    <div className="space-y-4">
      {!editing && allowNaturalLanguage && (
        <div className="space-y-2 rounded-xl border border-[rgb(var(--accent)/0.22)] bg-[rgb(var(--accent)/0.06)] p-3">
          <div className="flex items-center gap-2 text-[12px] font-medium text-[rgb(var(--foreground))]">
            <Wand2 className="h-3.5 w-3.5 text-[rgb(var(--accent))]" /> Natural-language capture
          </div>
          <Textarea
            value={nlText}
            onChange={(event) => setNlText(event.target.value)}
            placeholder='e.g. "Finish my portfolio website by Friday"'
            className="min-h-[62px] bg-[rgb(var(--background)/0.5)] text-[13px]"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) parseNaturalLanguage()
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[rgb(var(--muted-foreground))]">
              Dates, priority and category are extracted, then shown for your review. Nothing is saved until you confirm.
            </p>
            <Button type="button" size="sm" variant="secondary" onClick={parseNaturalLanguage} disabled={parsing || !nlText.trim()}>
              {parsing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Extract
            </Button>
          </div>
          {draft && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--card)/0.7)] px-2.5 py-2 text-[11.5px]">
              <Badge variant={draft.source === 'ai' ? 'violet' : 'secondary'}>
                {draft.source === 'ai' ? 'AI extraction' : 'Rules-based extraction'}
              </Badge>
              {draft.dueDate && <span>Due {formatDateTime(draft.dueDate)}</span>}
              <span className="capitalize">{draft.priority.toLowerCase()} priority</span>
              {draft.category && <span>· {draft.category}</span>}
              <button type="button" className="ml-auto text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]" onClick={() => setDraft(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--error))]" role="alert">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="task-title">Title</Label>
        <Input
          id="task-title"
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          placeholder="What needs to happen?"
          autoFocus
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="task-description">Description</Label>
        <Textarea
          id="task-description"
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
          placeholder="Add context, links or acceptance criteria…"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Status</Label>
          <Select value={form.status} onValueChange={(value) => setForm({ ...form, status: value })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Priority</Label>
          <Select value={form.priority} onValueChange={(value) => setForm({ ...form, priority: value })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Due date</Label>
          <Input type="datetime-local" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Estimate (minutes)</Label>
          <Input
            type="number"
            min={0}
            max={1440}
            value={form.estimatedMinutes}
            onChange={(event) => setForm({ ...form, estimatedMinutes: event.target.value })}
            placeholder="45"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Project</Label>
          <Select value={form.projectId ?? 'none'} onValueChange={(value) => setForm({ ...form, projectId: value })}>
            <SelectTrigger><SelectValue placeholder="No project" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No project</SelectItem>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Input
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value })}
            placeholder="Development"
            list="task-categories"
          />
          <datalist id="task-categories">
            {['Development', 'Design', 'Marketing', 'Writing', 'Study', 'Admin', 'Health', 'Finance', 'Meetings'].map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1.5">
          <Label>Tags</Label>
          <Input value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} placeholder="design, launch" />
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
      </div>

      {!editing && (
        <div className="space-y-2">
          <Label>Subtasks</Label>
          <div className="space-y-1.5">
            {subtasks.map((subtask, index) => (
              <div key={`${subtask.title}-${index}`} className="flex items-center gap-2 rounded-lg border border-[rgb(var(--border)/0.12)] px-2.5 py-1.5 text-[13px]">
                <span className="flex-1 truncate">{subtask.title}</span>
                <button type="button" onClick={() => setSubtasks(subtasks.filter((_, i) => i !== index))} className="text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--error))]">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={newSubtask}
              onChange={(event) => setNewSubtask(event.target.value)}
              placeholder="Add a subtask"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (newSubtask.trim()) {
                    setSubtasks([...subtasks, { title: newSubtask.trim() }])
                    setNewSubtask('')
                  }
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => {
                if (newSubtask.trim()) {
                  setSubtasks([...subtasks, { title: newSubtask.trim() }])
                  setNewSubtask('')
                }
              }}
              aria-label="Add subtask"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        )}
        <Button type="button" onClick={submit} loading={pending}>
          {editing ? 'Save changes' : 'Create task'}
        </Button>
      </div>
    </div>
  )
}
