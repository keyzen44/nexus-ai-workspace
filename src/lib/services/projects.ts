import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { notes, projectMilestones, projects, tasks, type Project } from '@/lib/db/schema'
import { NotFoundError } from '@/lib/env'
import type { z } from 'zod'
import type { projectInputSchema } from '@/lib/validation/workspace'
import { logActivity } from './activity'

export type ProjectSummary = Project & {
  taskTotal: number
  taskDone: number
  overdueCount: number
  milestoneTotal: number
  milestoneDone: number
}

export async function listProjects(userId: string): Promise<ProjectSummary[]> {
  const rows = await db
    .select({
      project: projects,
      taskTotal: sql<number>`count(distinct ${tasks.id})::int`,
      taskDone: sql<number>`count(distinct ${tasks.id}) filter (where ${tasks.status} = 'COMPLETED')::int`,
      overdueCount: sql<number>`count(distinct ${tasks.id}) filter (where ${tasks.status} <> 'COMPLETED' and ${tasks.dueDate} < now())::int`,
      milestoneTotal: sql<number>`count(distinct ${projectMilestones.id})::int`,
      milestoneDone: sql<number>`count(distinct ${projectMilestones.id}) filter (where ${projectMilestones.completed})::int`,
    })
    .from(projects)
    .leftJoin(tasks, eq(tasks.projectId, projects.id))
    .leftJoin(projectMilestones, eq(projectMilestones.projectId, projects.id))
    .where(eq(projects.userId, userId))
    .groupBy(projects.id)
    .orderBy(desc(projects.updatedAt))

  return rows.map((row) => ({
    ...row.project,
    taskTotal: row.taskTotal,
    taskDone: row.taskDone,
    overdueCount: row.overdueCount,
    milestoneTotal: row.milestoneTotal,
    milestoneDone: row.milestoneDone,
  }))
}

export async function getProject(userId: string, id: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .limit(1)
  if (!project) throw new NotFoundError('Project not found.')

  const [projectTasks, milestones, projectNotes] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.projectId, id), eq(tasks.userId, userId)))
      .orderBy(asc(tasks.status), desc(sql`CASE ${tasks.priority} WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END`)),
    db
      .select()
      .from(projectMilestones)
      .where(eq(projectMilestones.projectId, id))
      .orderBy(asc(projectMilestones.position)),
    db
      .select({ id: notes.id, title: notes.title, updatedAt: notes.updatedAt })
      .from(notes)
      .where(and(eq(notes.projectId, id), eq(notes.userId, userId)))
      .orderBy(desc(notes.updatedAt))
      .limit(10),
  ])

  const taskDone = projectTasks.filter((task) => task.status === 'COMPLETED').length
  const progress = projectTasks.length === 0 ? 0 : Math.round((taskDone / projectTasks.length) * 100)

  return { ...project, progress, tasks: projectTasks, milestones, notes: projectNotes }
}

export async function createProject(userId: string, input: z.infer<typeof projectInputSchema>) {
  const [row] = await db
    .insert(projects)
    .values({
      userId,
      name: input.name,
      description: input.description,
      status: input.status,
      color: input.color,
      startDate: input.startDate,
      dueDate: input.dueDate,
    })
    .returning()
  await logActivity({
    userId,
    entityType: 'project',
    entityId: row.id,
    action: 'created',
    summary: `Created project “${row.name}”`,
  })
  return row
}

export async function updateProject(
  userId: string,
  id: string,
  input: Partial<z.infer<typeof projectInputSchema>>,
) {
  const [row] = await db
    .update(projects)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Project not found.')
  await logActivity({
    userId,
    entityType: 'project',
    entityId: id,
    action: 'updated',
    summary: `Updated project “${row.name}”`,
  })
  return row
}

export async function deleteProject(userId: string, id: string) {
  const [row] = await db
    .delete(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Project not found.')
  await logActivity({
    userId,
    entityType: 'project',
    entityId: id,
    action: 'deleted',
    summary: `Deleted project “${row.name}”`,
  })
}

export async function createMilestone(
  userId: string,
  input: { projectId: string; title: string; dueDate: Date | null },
) {
  await getProject(userId, input.projectId)
  const [row] = await db
    .insert(projectMilestones)
    .values({
      projectId: input.projectId,
      title: input.title,
      dueDate: input.dueDate,
      position: Date.now(),
    })
    .returning()
  return row
}

export async function toggleMilestone(userId: string, milestoneId: string, completed: boolean) {
  const rows = await db
    .select({ id: projectMilestones.id, projectId: projectMilestones.projectId })
    .from(projectMilestones)
    .innerJoin(projects, eq(projects.id, projectMilestones.projectId))
    .where(and(eq(projectMilestones.id, milestoneId), eq(projects.userId, userId)))
  if (!rows[0]) throw new NotFoundError('Milestone not found.')
  const [row] = await db
    .update(projectMilestones)
    .set({ completed, completedAt: completed ? new Date() : null })
    .where(eq(projectMilestones.id, milestoneId))
    .returning()
  return row
}

export async function deleteMilestone(userId: string, milestoneId: string) {
  const rows = await db
    .select({ id: projectMilestones.id })
    .from(projectMilestones)
    .innerJoin(projects, eq(projects.id, projectMilestones.projectId))
    .where(and(eq(projectMilestones.id, milestoneId), eq(projects.userId, userId)))
  if (!rows[0]) throw new NotFoundError('Milestone not found.')
  await db.delete(projectMilestones).where(eq(projectMilestones.id, milestoneId))
}

export async function projectTaskStats(userId: string) {
  const [row] = await db
    .select({ total: count() })
    .from(projects)
    .where(eq(projects.userId, userId))
  return row?.total ?? 0
}

export async function projectOptions(userId: string) {
  return db
    .select({ id: projects.id, name: projects.name, color: projects.color })
    .from(projects)
    .where(and(eq(projects.userId, userId), inArray(projects.status, ['PLANNING', 'ACTIVE', 'ON_HOLD'])))
    .orderBy(asc(projects.name))
}
