import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth/session'
import { getProject } from '@/lib/services/projects'
import { NotFoundError } from '@/lib/env'
import { ProjectDetail } from '@/components/projects/project-detail'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const user = await requireUser()
  try {
    const project = await getProject(user.id, (await params).id)
    return { title: project.name }
  } catch {
    return { title: 'Project' }
  }
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params

  try {
    const project = await getProject(user.id, id)
    return (
      <ProjectDetail
        project={{
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          color: project.color,
          progress: project.progress,
          startDate: project.startDate ? project.startDate.toISOString() : null,
          dueDate: project.dueDate ? project.dueDate.toISOString() : null,
          tasks: project.tasks.map((task) => ({
            id: task.id,
            title: task.title,
            status: task.status,
            priority: task.priority,
            dueDate: task.dueDate ? task.dueDate.toISOString() : null,
          })),
          milestones: project.milestones.map((milestone) => ({
            id: milestone.id,
            title: milestone.title,
            dueDate: milestone.dueDate ? milestone.dueDate.toISOString() : null,
            completed: milestone.completed,
          })),
          notes: project.notes.map((note) => ({ id: note.id, title: note.title, updatedAt: note.updatedAt.toISOString() })),
        }}
      />
    )
  } catch (error) {
    if (error instanceof NotFoundError) notFound()
    throw error
  }
}
