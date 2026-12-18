import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireUser } from '@/lib/auth/session'
import { listTasks, taskCategories } from '@/lib/services/tasks'
import { projectOptions } from '@/lib/services/projects'
import { PageHeader } from '@/components/page-header'
import { TasksView, type ClientTask } from '@/components/tasks/tasks-view'
import { Skeleton } from '@/components/ui/skeleton'

export const metadata: Metadata = { title: 'My Tasks' }
export const dynamic = 'force-dynamic'

async function TasksContent({ taskId }: { taskId?: string }) {
  const user = await requireUser()
  const [tasks, projects, categories] = await Promise.all([
    listTasks(user.id, { limit: 500, sort: 'due' }),
    projectOptions(user.id),
    taskCategories(user.id),
  ])

  const clientTasks: ClientTask[] = tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    category: task.category,
    tags: task.tags,
    dueDate: task.dueDate ? task.dueDate.toISOString() : null,
    projectId: task.projectId,
    projectName: task.projectName,
    estimatedMinutes: task.estimatedMinutes,
    recurrenceRule: task.recurrenceRule,
    completedAt: task.completedAt ? task.completedAt.toISOString() : null,
    subtasks: task.subtasks.map((subtask) => ({ id: subtask.id, title: subtask.title, completed: subtask.completed })),
  }))

  return <TasksView tasks={clientTasks} projects={projects} categories={categories} initialTaskId={taskId} />
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ task?: string }>
}) {
  const params = await searchParams
  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title="My Tasks"
        description="Every task in one place — filter, prioritise, drag between stages and clear your queue."
      />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <TasksContent taskId={params.task} />
      </Suspense>
    </div>
  )
}
