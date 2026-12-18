import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/session'
import { listProjects } from '@/lib/services/projects'
import { PageHeader } from '@/components/page-header'
import { ProjectsView, type ClientProject } from '@/components/projects/projects-view'

export const metadata: Metadata = { title: 'Projects' }
export const dynamic = 'force-dynamic'

export default async function ProjectsPage() {
  const user = await requireUser()
  const projects = await listProjects(user.id)
  const clientProjects: ClientProject[] = projects.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    color: project.color,
    progress: project.progress,
    startDate: project.startDate ? project.startDate.toISOString() : null,
    dueDate: project.dueDate ? project.dueDate.toISOString() : null,
    taskTotal: project.taskTotal,
    taskDone: project.taskDone,
    overdueCount: project.overdueCount,
    milestoneTotal: project.milestoneTotal,
    milestoneDone: project.milestoneDone,
  }))

  return (
    <div>
      <PageHeader
        eyebrow="Delivery"
        title="Projects"
        description="Track milestones, task completion and deadlines across everything you are building."
      />
      <ProjectsView projects={clientProjects} />
    </div>
  )
}
