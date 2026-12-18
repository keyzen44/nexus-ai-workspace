'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import {
  createAutomationAction,
  deleteAutomationAction,
  restoreDefaultAutomationsAction,
  runAutomationsAction,
  toggleAutomationAction,
} from '@/app/actions/automations'
import { cn, formatDateTime } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'

export type AutomationItem = {
  id: string
  name: string
  description: string | null
  trigger: string
  triggerConfig: Record<string, unknown>
  action: string
  actionConfig: Record<string, unknown>
  enabled: boolean
  lastRunAt: string | null
  runCount: number
  failureCount: number
}

export type ExecutionItem = {
  id: string
  automationName: string
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED'
  message: string | null
  startedAt: string
}

const TRIGGER_LABELS: Record<string, string> = {
  TASK_OVERDUE: 'When a task becomes overdue',
  TASK_DUE_SOON: 'When a task is due soon',
  TASK_COMPLETED: 'When a task is completed',
  PROJECT_COMPLETED: 'When a project completes',
  RECURRING_TASK_DUE: 'When a recurring task is due',
  GOAL_DEADLINE_SOON: 'When a goal deadline is near',
  EVENT_STARTING_SOON: 'When an event starts soon',
}

const ACTION_LABELS: Record<string, string> = {
  CREATE_NOTIFICATION: 'Create a notification',
  UPDATE_TASK_STATUS: 'Update the task status',
  CREATE_TASK: 'Create a follow-up task',
  COMPLETE_PROJECT: 'Complete the project',
  CREATE_NEXT_RECURRENCE: 'Create the next occurrence',
}

export function AutomationsView({
  automations,
  executions,
}: {
  automations: AutomationItem[]
  executions: ExecutionItem[]
}) {
  const router = useRouter()
  const [running, setRunning] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    name: '',
    description: '',
    trigger: 'TASK_OVERDUE',
    hoursBefore: '24',
    action: 'CREATE_NOTIFICATION',
    notificationTitle: '',
    notificationBody: '',
    taskTitle: '',
    dueInDays: '2',
  })

  const enabledCount = automations.filter((automation) => automation.enabled).length
  const failedCount = executions.filter((execution) => execution.status === 'FAILED').length

  const runNow = async () => {
    setRunning(true)
    const result = await runAutomationsAction()
    setRunning(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    const summary = result.data
    if (summary.executed === 0 && summary.failed === 0) {
      toast.success(`Checked ${summary.automations} automations — nothing to do right now.`)
    } else {
      toast.success(`${summary.executed} action(s) executed${summary.failed ? `, ${summary.failed} failed` : ''}.`)
    }
    router.refresh()
  }

  const toggle = async (automation: AutomationItem, enabled: boolean) => {
    setBusyId(automation.id)
    const result = await toggleAutomationAction(automation.id, enabled)
    setBusyId(null)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`${automation.name} ${enabled ? 'enabled' : 'paused'}`)
    router.refresh()
  }

  const remove = async (automation: AutomationItem) => {
    setBusyId(automation.id)
    const result = await deleteAutomationAction(automation.id)
    setBusyId(null)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Automation deleted')
    router.refresh()
  }

  const restore = async () => {
    const result = await restoreDefaultAutomationsAction()
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Default automation templates restored')
    router.refresh()
  }

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error('Give your automation a name.')
      return
    }
    const triggerConfig: Record<string, unknown> =
      form.trigger === 'TASK_DUE_SOON' || form.trigger === 'EVENT_STARTING_SOON' || form.trigger === 'GOAL_DEADLINE_SOON'
        ? { hoursBefore: Number(form.hoursBefore) || 24 }
        : {}
    const actionConfig: Record<string, unknown> =
      form.action === 'CREATE_TASK'
        ? { title: form.taskTitle || 'Follow-up task', dueInDays: Number(form.dueInDays) || 2 }
        : { title: form.notificationTitle || form.name, body: form.notificationBody || form.name }

    const result = await createAutomationAction({
      name: form.name,
      description: form.description || null,
      trigger: form.trigger,
      triggerConfig,
      action: form.action,
      actionConfig,
      enabled: true,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Automation created')
    setOpen(false)
    setForm((current) => ({ ...current, name: '', description: '', notificationTitle: '', notificationBody: '' }))
    router.refresh()
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Active rules" value={`${enabledCount}/${automations.length}`} icon={<Zap className="h-4 w-4" />} />
        <Stat label="Actions executed" value={String(automations.reduce((total, automation) => total + automation.runCount, 0))} icon={<CheckCircle2 className="h-4 w-4" />} />
        <Stat label="Recent failures" value={String(failedCount)} icon={<AlertTriangle className="h-4 w-4" />} tone={failedCount > 0 ? 'error' : 'default'} />
      </div>

      <Card className="flex flex-wrap items-center gap-2 p-3">
        <div className="flex-1">
          <p className="text-[12.5px] text-[rgb(var(--muted-foreground))]">
            Automations run when you open this page and can be triggered manually. Every action is recorded and deduplicated — the same event never runs twice.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={restore}><RotateCcw className="h-3.5 w-3.5" /> Restore templates</Button>
        <Button size="sm" onClick={runNow} disabled={running}>
          <Play className="h-3.5 w-3.5" /> {running ? 'Running…' : 'Run now'}
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="secondary"><Plus className="h-3.5 w-3.5" /> New rule</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>New automation</DialogTitle>
              <DialogDescription>Combine a trigger with an action. Changes only affect your own workspace.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="automation-name">Name</Label>
                <Input id="automation-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Notify me about overdue tasks" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="automation-description">Description (optional)</Label>
                <Textarea id="automation-description" rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Trigger</Label>
                  <Select value={form.trigger} onValueChange={(value) => setForm({ ...form, trigger: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(TRIGGER_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Action</Label>
                  <Select value={form.action} onValueChange={(value) => setForm({ ...form, action: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(ACTION_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {['TASK_DUE_SOON', 'EVENT_STARTING_SOON', 'GOAL_DEADLINE_SOON'].includes(form.trigger) && (
                <div className="space-y-1.5">
                  <Label htmlFor="automation-hours">Hours before</Label>
                  <Input id="automation-hours" type="number" min={1} max={720} value={form.hoursBefore} onChange={(event) => setForm({ ...form, hoursBefore: event.target.value })} />
                </div>
              )}
              {form.action === 'CREATE_TASK' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="automation-task-title">Task title</Label>
                    <Input id="automation-task-title" value={form.taskTitle} onChange={(event) => setForm({ ...form, taskTitle: event.target.value })} placeholder="Review overdue work" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="automation-due">Due in (days)</Label>
                    <Input id="automation-due" type="number" min={0} max={365} value={form.dueInDays} onChange={(event) => setForm({ ...form, dueInDays: event.target.value })} />
                  </div>
                </div>
              ) : form.action === 'CREATE_NOTIFICATION' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="automation-body">Notification text</Label>
                  <Textarea id="automation-body" rows={2} value={form.notificationBody} onChange={(event) => setForm({ ...form, notificationBody: event.target.value })} placeholder="Something in your workspace needs attention." />
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={submit}>Create automation</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Card>

      <div className="grid gap-3 xl:grid-cols-2">
        {automations.map((automation) => (
          <Card key={automation.id} className={cn('p-4', !automation.enabled && 'opacity-70')}>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[13.5px] font-semibold">{automation.name}</p>
                  <Badge variant={automation.enabled ? 'success' : 'secondary'}>{automation.enabled ? 'Active' : 'Paused'}</Badge>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[rgb(var(--muted-foreground))]">
                  {automation.description ?? `${TRIGGER_LABELS[automation.trigger]} → ${ACTION_LABELS[automation.action]}`}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-[rgb(var(--muted-foreground))]">
                  <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {TRIGGER_LABELS[automation.trigger]}</span>
                  <span>→ {ACTION_LABELS[automation.action]}</span>
                </div>
                <div className="mt-2 flex items-center gap-3 text-[10.5px] text-[rgb(var(--muted-foreground))]">
                  <span>{automation.runCount} run{automation.runCount === 1 ? '' : 's'}</span>
                  {automation.failureCount > 0 && <span className="text-[rgb(var(--error))]">{automation.failureCount} failed</span>}
                  <span>{automation.lastRunAt ? <>last <TimeAgo date={automation.lastRunAt} /></> : 'never run'}</span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Switch checked={automation.enabled} onCheckedChange={(checked) => toggle(automation, checked)} disabled={busyId === automation.id} />
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(automation)} disabled={busyId === automation.id} aria-label="Delete automation">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {automations.length === 0 && (
        <EmptyState icon={Zap} title="No automations yet" description="Create a rule or restore the default templates to get started." />
      )}

      <Card className="overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b border-[rgb(var(--border)/0.1)] px-4 py-2.5">
          <History className="h-4 w-4 text-[rgb(var(--muted-foreground))]" />
          <p className="text-[13px] font-semibold">Execution history</p>
          <Badge variant="secondary" className="ml-auto">{executions.length}</Badge>
        </div>
        {executions.length === 0 ? (
          <p className="px-4 py-6 text-[12px] text-[rgb(var(--muted-foreground))]">No executions recorded yet. Run your automations to see history here.</p>
        ) : (
          <ul className="divide-y divide-[rgb(var(--border)/0.08)]">
            {executions.map((execution) => (
              <li key={execution.id} className="flex items-start gap-3 px-4 py-2.5">
                <span
                  className={cn(
                    'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                    execution.status === 'SUCCESS' && 'bg-[rgb(var(--success))]',
                    execution.status === 'FAILED' && 'bg-[rgb(var(--error))]',
                    execution.status === 'SKIPPED' && 'bg-[rgb(var(--muted-foreground))]',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-medium">{execution.automationName}</p>
                  <p className="truncate text-[11px] text-[rgb(var(--muted-foreground))]">{execution.message}</p>
                </div>
                <div className="text-right">
                  <Badge variant={execution.status === 'SUCCESS' ? 'success' : execution.status === 'FAILED' ? 'danger' : 'secondary'} className="text-[9.5px]">
                    {execution.status.toLowerCase()}
                  </Badge>
                  <p className="mt-1 text-[10px] text-[rgb(var(--muted-foreground))]">{formatDateTime(execution.startedAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Stat({ label, value, icon, tone = 'default' }: { label: string; value: string; icon: React.ReactNode; tone?: 'default' | 'error' }) {
  return (
    <Card className="flex items-center gap-3 p-3">
      <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', tone === 'error' ? 'bg-[rgb(var(--error)/0.12)] text-[rgb(var(--error))]' : 'bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]')}>
        {icon}
      </span>
      <div>
        <p className="text-[10.5px] uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{label}</p>
        <p className="text-[16px] font-semibold tabular-nums">{value}</p>
      </div>
    </Card>
  )
}
