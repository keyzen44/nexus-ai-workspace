'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, CheckCircle2, Circle, FileText, Flag, ListTodo, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ProjectForm } from './project-form'
import { completeProjectAction, createMilestoneAction, deleteMilestoneAction, toggleMilestoneAction } from '@/app/actions/projects'
import { toggleTaskCompleteAction } from '@/app/actions/tasks'
import { formatDate, formatDateTime } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'

type Detail = {
  id: string
  name: string
  description: string | null
  status: string
  color: string
  progress: number
  startDate: string | null
  dueDate: string | null
  tasks: { id: string; title: string; status: string; priority: string; dueDate: string | null }[]
  milestones: { id: string; title: string; dueDate: string | null; completed: boolean }[]
  notes: { id: string; title: string; updatedAt: string }[]
}

export function ProjectDetail({ project }: { project: Detail }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [editOpen, setEditOpen] = useState(false)
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [milestoneDate, setMilestoneDate] = useState('')

  const done = project.tasks.filter((task) => task.status === 'COMPLETED').length
  const overdue = project.tasks.filter((task) => task.status !== 'COMPLETED' && task.dueDate && new Date(task.dueDate).getTime() < Date.now())

  const addMilestone = () => {
    if (!milestoneTitle.trim()) return
    startTransition(async () => {
      const result = await createMilestoneAction({
        projectId: project.id,
        title: milestoneTitle,
        dueDate: milestoneDate ? new Date(`${milestoneDate}T17:00:00`).toISOString() : null,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setMilestoneTitle('')
      setMilestoneDate('')
      toast.success('Milestone added')
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-1 h-10 w-1.5 rounded-full" style={{ background: project.color }} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{project.name}</h1>
              <Badge variant={project.status === 'COMPLETED' ? 'success' : project.status === 'ON_HOLD' ? 'warning' : 'default'}>
                {project.status.replace('_', ' ').toLowerCase()}
              </Badge>
              {overdue.length > 0 && <Badge variant="danger">{overdue.length} overdue</Badge>}
            </div>
            {project.description && <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[rgb(var(--muted-foreground))]">{project.description}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-[rgb(var(--muted-foreground))]">
              {project.startDate && <span>Start {formatDate(project.startDate)}</span>}
              {project.dueDate && <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Due {formatDate(project.dueDate)}</span>}
              <span>{done}/{project.tasks.length} tasks complete</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
          {project.status !== 'COMPLETED' && (
            <Button
              size="sm"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await completeProjectAction(project.id)
                  if (!result.ok) toast.error(result.error)
                  else {
                    toast.success('Project completed')
                    router.refresh()
                  }
                })
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Complete project
            </Button>
          )}
        </div>
      </div>

      <Card className="p-4">
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-[rgb(var(--muted-foreground))]">Progress</span>
          <span className="tabular-nums">{project.progress}%</span>
        </div>
        <Progress value={project.progress} className="mt-2" />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ListTodo className="h-4 w-4 text-[rgb(var(--accent))]" /> Tasks</CardTitle>
            <CardDescription>{project.tasks.length} linked tasks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {project.tasks.length === 0 ? (
              <p className="py-4 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">No tasks linked yet.</p>
            ) : (
              project.tasks.map((task) => (
                <div key={task.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-[rgb(var(--muted)/0.4)]">
                  <Checkbox
                    checked={task.status === 'COMPLETED'}
                    onCheckedChange={() =>
                      startTransition(async () => {
                        const result = await toggleTaskCompleteAction(task.id, task.status !== 'COMPLETED')
                        if (!result.ok) toast.error(result.error)
                        else router.refresh()
                      })
                    }
                    className="mt-0.5"
                    aria-label={`Toggle ${task.title}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[12.5px] ${task.status === 'COMPLETED' ? 'line-through text-[rgb(var(--muted-foreground))]' : ''}`}>{task.title}</p>
                    <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
                      {task.priority.toLowerCase()} · {task.dueDate ? <TimeAgo date={task.dueDate} /> : 'no due date'}
                    </p>
                  </div>
                </div>
              ))
            )}
            <Link href="/tasks" className="inline-block pt-1 text-[11.5px] text-[rgb(var(--accent))] hover:underline">Manage tasks →</Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Flag className="h-4 w-4 text-[rgb(var(--warning))]" /> Milestones</CardTitle>
            <CardDescription>{project.milestones.filter((item) => item.completed).length}/{project.milestones.length} complete</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {project.milestones.map((milestone) => (
              <div key={milestone.id} className="group flex items-center gap-2 rounded-lg border border-[rgb(var(--border)/0.1)] px-2.5 py-1.5">
                <button
                  onClick={() =>
                    startTransition(async () => {
                      const result = await toggleMilestoneAction(milestone.id, !milestone.completed)
                      if (!result.ok) toast.error(result.error)
                      else router.refresh()
                    })
                  }
                  aria-label={milestone.completed ? 'Mark incomplete' : 'Mark complete'}
                  className="text-[rgb(var(--accent))]"
                >
                  {milestone.completed ? <CheckCircle2 className="h-4 w-4 text-[rgb(var(--success))]" /> : <Circle className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[12.5px] ${milestone.completed ? 'line-through text-[rgb(var(--muted-foreground))]' : ''}`}>{milestone.title}</p>
                  {milestone.dueDate && <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">{formatDate(milestone.dueDate)}</p>}
                </div>
                <button
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                  aria-label="Delete milestone"
                  onClick={() =>
                    startTransition(async () => {
                      const result = await deleteMilestoneAction(milestone.id)
                      if (!result.ok) toast.error(result.error)
                      else router.refresh()
                    })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5 text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--error))]" />
                </button>
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              <Input value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="New milestone" className="h-9 text-[12.5px]" />
              <Input type="date" value={milestoneDate} onChange={(event) => setMilestoneDate(event.target.value)} className="h-9 w-[140px] text-[12.5px]" />
              <Button size="icon" variant="secondary" onClick={addMilestone} aria-label="Add milestone"><Plus className="h-4 w-4" /></Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-[rgb(var(--accent-2))]" /> Project notes</CardTitle>
          <CardDescription>Notes linked to this project</CardDescription>
        </CardHeader>
        <CardContent>
          {project.notes.length === 0 ? (
            <p className="py-3 text-[12.5px] text-[rgb(var(--muted-foreground))]">No notes linked. Link a note to this project from the notes workspace.</p>
          ) : (
            <ul className="space-y-1.5">
              {project.notes.map((note) => (
                <li key={note.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <Link href={`/notes/${note.id}`} className="truncate hover:text-[rgb(var(--accent))]">{note.title}</Link>
                  <span className="shrink-0 text-[10.5px] text-[rgb(var(--muted-foreground))]">{formatDateTime(note.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
            <DialogDescription>Adjust scope, status and dates.</DialogDescription>
          </DialogHeader>
          <ProjectForm
            project={{
              id: project.id,
              name: project.name,
              description: project.description,
              status: project.status as 'ACTIVE',
              color: project.color,
              startDate: project.startDate,
              dueDate: project.dueDate,
            }}
            onSuccess={() => {
              setEditOpen(false)
              router.refresh()
            }}
            onCancel={() => setEditOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
