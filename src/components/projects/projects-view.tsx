'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { CalendarDays, CheckCircle2, FolderKanban, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ProjectForm } from './project-form'
import { PlanDialog } from './plan-dialog'
import { completeProjectAction, deleteProjectAction } from '@/app/actions/projects'
import { formatDate } from '@/lib/utils'

export type ClientProject = {
  id: string
  name: string
  description: string | null
  status: string
  color: string
  progress: number
  startDate: string | null
  dueDate: string | null
  taskTotal: number
  taskDone: number
  overdueCount: number
  milestoneTotal: number
  milestoneDone: number
}

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'success' | 'warning' | 'outline'> = {
  PLANNING: 'outline',
  ACTIVE: 'default',
  ON_HOLD: 'warning',
  COMPLETED: 'success',
  ARCHIVED: 'secondary',
}

export function ProjectsView({ projects }: { projects: ClientProject[] }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [filter, setFilter] = useState('ALL')
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ClientProject | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const filtered = filter === 'ALL' ? projects : projects.filter((project) => project.status === filter)

  const complete = (id: string) => {
    startTransition(async () => {
      const result = await completeProjectAction(id)
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('Project completed')
        router.refresh()
      }
    })
  }

  const remove = () => {
    if (!deletingId) return
    startTransition(async () => {
      const result = await deleteProjectAction(deletingId)
      if (!result.ok) toast.error(result.error)
      else {
        toast.success('Project deleted')
        router.refresh()
      }
      setDeletingId(null)
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList>
            {['ALL', 'ACTIVE', 'PLANNING', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((value) => (
              <TabsTrigger key={value} value={value}>{value === 'ALL' ? 'All' : value.replace('_', ' ').toLowerCase()}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <PlanDialog />
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New project
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects here yet"
          description="Create a project to group tasks, milestones and notes — or let NEXUS draft a plan for you."
          action={
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> New project</Button>
              <PlanDialog trigger={<Button size="sm" variant="secondary"><CheckCircle2 className="h-3.5 w-3.5" /> Plan with AI</Button>} />
            </div>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project, index) => (
            <motion.div key={project.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
              <Card interactive className="group flex h-full flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="h-8 w-1 rounded-full" style={{ background: project.color }} />
                    <div>
                      <Link href={`/projects/${project.id}`} className="text-[14px] font-semibold leading-tight hover:text-[rgb(var(--accent))]">
                        {project.name}
                      </Link>
                      <div className="mt-1 flex items-center gap-1.5">
                        <Badge variant={STATUS_VARIANT[project.status] ?? 'secondary'}>{project.status.replace('_', ' ').toLowerCase()}</Badge>
                        {project.overdueCount > 0 && <Badge variant="danger">{project.overdueCount} overdue</Badge>}
                      </div>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Project actions">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setEditing(project)}><Pencil /> Edit project</DropdownMenuItem>
                      {project.status !== 'COMPLETED' && (
                        <DropdownMenuItem onClick={() => complete(project.id)}><CheckCircle2 /> Mark complete</DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onClick={() => setDeletingId(project.id)}><Trash2 /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {project.description && <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-[rgb(var(--muted-foreground))]">{project.description}</p>}

                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[rgb(var(--muted-foreground))]">{project.taskDone}/{project.taskTotal} tasks</span>
                    <span className="tabular-nums text-[rgb(var(--muted-foreground))]">{project.progress}%</span>
                  </div>
                  <Progress value={project.progress} />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[10.5px] text-[rgb(var(--muted-foreground))]">
                  {project.dueDate && (
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatDate(project.dueDate)}</span>
                  )}
                  {project.milestoneTotal > 0 && <span>◆ {project.milestoneDone}/{project.milestoneTotal} milestones</span>}
                </div>

                <div className="mt-3 flex-1" />
                <Button asChild variant="secondary" size="sm" className="w-full">
                  <Link href={`/projects/${project.id}`}>Open project</Link>
                </Button>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>Group related tasks, milestones and notes.</DialogDescription>
          </DialogHeader>
          <ProjectForm
            onSuccess={() => {
              setCreateOpen(false)
              router.refresh()
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
            <DialogDescription>Update the scope, status and timeline.</DialogDescription>
          </DialogHeader>
          {editing && (
            <ProjectForm
              project={{
                id: editing.id,
                name: editing.name,
                description: editing.description,
                status: editing.status as 'ACTIVE',
                color: editing.color,
                startDate: editing.startDate,
                dueDate: editing.dueDate,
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
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>
              Tasks stay in your workspace but lose their project link. Milestones and project notes are removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete project</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
