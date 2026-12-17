import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, lte, ne, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { projects, subtasks, tasks, type Task } from '@/lib/db/schema'
import { NotFoundError } from '@/lib/env'
import type { z } from 'zod'
import type { taskInputSchema, taskUpdateSchema, bulkTaskSchema, taskStatus } from '@/lib/validation/workspace'
import { logActivity } from './activity'

export type TaskWithMeta = Task & {
  projectName: string | null
  projectColor: string | null
  subtasks: { id: string; title: string; completed: boolean }[]
}

const PRIORITY_WEIGHT: Record<string, number> = { URGENT: 3, HIGH: 2, MEDIUM: 1, LOW: 0 }

export type TaskFilters = {
  status?: string
  priority?: string
  projectId?: string
  category?: string
  search?: string
  due?: 'today' | 'week' | 'overdue' | 'upcoming'
  tag?: string
  includeCompleted?: boolean
  limit?: number
  sort?: 'due' | 'priority' | 'created' | 'position' | 'title'
}

export async function listTasks(userId: string, filters: TaskFilters = {}): Promise<TaskWithMeta[]> {
  const conditions: SQL[] = [eq(tasks.userId, userId)]

  if (filters.status && filters.status !== 'ALL') {
    conditions.push(eq(tasks.status, filters.status as never))
  } else if (!filters.includeCompleted) {
    // Task pages request every status explicitly, so keep default slightly permissive.
  }

  if (filters.priority && filters.priority !== 'ALL') {
    conditions.push(eq(tasks.priority, filters.priority as never))
  }
  if (filters.projectId) {
    conditions.push(filters.projectId === 'none' ? isNull(tasks.projectId) : eq(tasks.projectId, filters.projectId))
  }
  if (filters.category) conditions.push(eq(tasks.category, filters.category))
  if (filters.search) conditions.push(ilike(tasks.title, `%${filters.search}%`))
  if (filters.tag) conditions.push(sql`${tasks.tags} @> ARRAY[${filters.tag}]::text[]`)

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const endOfToday = new Date(startOfToday.getTime() + 86_400_000)
  if (filters.due === 'today') {
    conditions.push(and(gte(tasks.dueDate, startOfToday), lt(tasks.dueDate, endOfToday)) as SQL)
  } else if (filters.due === 'week') {
    conditions.push(and(gte(tasks.dueDate, startOfToday), lte(tasks.dueDate, new Date(startOfToday.getTime() + 7 * 86_400_000))) as SQL)
  } else if (filters.due === 'overdue') {
    conditions.push(and(lt(tasks.dueDate, now), ne(tasks.status, 'COMPLETED')) as SQL)
  } else if (filters.due === 'upcoming') {
    conditions.push(gte(tasks.dueDate, now) as SQL)
  }

  const orderBy = (() => {
    switch (filters.sort) {
      case 'priority':
        return [desc(sql`CASE ${tasks.priority} WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END`), asc(tasks.dueDate)]
      case 'created':
        return [desc(tasks.createdAt)]
      case 'title':
        return [asc(tasks.title)]
      case 'position':
        return [asc(tasks.position)]
      default:
        return [sql`${tasks.dueDate} ASC NULLS LAST`, desc(sql`CASE ${tasks.priority} WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END`), asc(tasks.position)]
    }
  })()

  const rows = await db
    .select({
      task: tasks,
      projectName: projects.name,
      projectColor: projects.color,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(...conditions))
    .orderBy(...orderBy)
    .limit(filters.limit ?? 500)

  if (rows.length === 0) return []

  const ids = rows.map((row) => row.task.id)
  const subRows = await db
    .select({ id: subtasks.id, taskId: subtasks.taskId, title: subtasks.title, completed: subtasks.completed })
    .from(subtasks)
    .where(inArray(subtasks.taskId, ids))
    .orderBy(asc(subtasks.position))

  const grouped = new Map<string, { id: string; title: string; completed: boolean }[]>()
  for (const sub of subRows) {
    const list = grouped.get(sub.taskId) ?? []
    list.push({ id: sub.id, title: sub.title, completed: sub.completed })
    grouped.set(sub.taskId, list)
  }

  return rows.map((row) => ({
    ...row.task,
    projectName: row.projectName,
    projectColor: row.projectColor,
    subtasks: grouped.get(row.task.id) ?? [],
  }))
}

export async function getTask(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .limit(1)
  if (!row) throw new NotFoundError('Task not found.')
  const subs = await db.select().from(subtasks).where(eq(subtasks.taskId, id)).orderBy(asc(subtasks.position))
  return { ...row, subtasks: subs }
}

type TaskInput = z.infer<typeof taskInputSchema>
type TaskUpdate = z.infer<typeof taskUpdateSchema>

async function assertProjectOwnership(userId: string, projectId: string | null | undefined) {
  if (!projectId) return null
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1)
  if (!row) throw new NotFoundError('Project not found.')
  return row.id
}

export async function createTask(userId: string, input: TaskInput) {
  const projectId = await assertProjectOwnership(userId, input.projectId)
  const [row] = await db
    .insert(tasks)
    .values({
      userId,
      projectId,
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      category: input.category,
      tags: input.tags ?? [],
      dueDate: input.dueDate,
      startDate: input.startDate,
      estimatedMinutes: input.estimatedMinutes,
      recurrenceRule: input.recurrenceRule,
      position: Date.now(),
    })
    .returning()

  if (input.subtasks?.length) {
    await db.insert(subtasks).values(
      input.subtasks.map((sub, index) => ({ taskId: row.id, title: sub.title, position: index })),
    )
  }

  await logActivity({
    userId,
    entityType: 'task',
    entityId: row.id,
    action: 'created',
    summary: `Created task “${row.title}”`,
  })
  if (projectId) await recomputeProjectProgress(userId, projectId)
  return row
}

export async function updateTask(userId: string, input: TaskUpdate) {
  await getTask(userId, input.id)
  const projectId = await assertProjectOwnership(userId, input.projectId)
  const completedAt =
    input.status === 'COMPLETED' ? new Date() : input.status ? null : undefined

  const [row] = await db
    .update(tasks)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.projectId !== undefined ? { projectId } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      ...(input.estimatedMinutes !== undefined ? { estimatedMinutes: input.estimatedMinutes } : {}),
      ...(input.recurrenceRule !== undefined ? { recurrenceRule: input.recurrenceRule } : {}),
      ...(completedAt !== undefined ? { completedAt } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(tasks.id, input.id), eq(tasks.userId, userId)))
    .returning()

  await logActivity({
    userId,
    entityType: 'task',
    entityId: row.id,
    action: 'updated',
    summary: `Updated task “${row.title}”`,
  })
  if (row.projectId) await recomputeProjectProgress(userId, row.projectId)
  return row
}

export async function setTaskStatus(userId: string, id: string, status: (typeof taskStatus)['_output'], position?: number) {
  const existing = await getTask(userId, id)
  const [row] = await db
    .update(tasks)
    .set({
      status,
      completedAt: status === 'COMPLETED' ? new Date() : null,
      ...(position !== undefined ? { position } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning()

  await logActivity({
    userId,
    entityType: 'task',
    entityId: id,
    action: status === 'COMPLETED' ? 'completed' : 'status_changed',
    summary: status === 'COMPLETED' ? `Completed “${row.title}”` : `Moved “${row.title}” to ${status.replace('_', ' ').toLowerCase()}`,
  })
  if (existing.projectId) await recomputeProjectProgress(userId, existing.projectId)
  return row
}

export async function deleteTask(userId: string, id: string) {
  const existing = await getTask(userId, id)
  await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
  await logActivity({
    userId,
    entityType: 'task',
    entityId: id,
    action: 'deleted',
    summary: `Deleted task “${existing.title}”`,
  })
  if (existing.projectId) await recomputeProjectProgress(userId, existing.projectId)
}

export async function bulkTaskAction(userId: string, input: z.infer<typeof bulkTaskSchema>) {
  const owned = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), inArray(tasks.id, input.ids)))
  const ids = owned.map((row) => row.id)
  if (ids.length === 0) throw new NotFoundError('No matching tasks.')

  if (input.action === 'delete') {
    await db.delete(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.id, ids)))
  } else if (input.action === 'complete') {
    await db
      .update(tasks)
      .set({ status: 'COMPLETED', completedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, ids)))
  } else if (input.action === 'status' && input.status) {
    await db
      .update(tasks)
      .set({
        status: input.status,
        completedAt: input.status === 'COMPLETED' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, ids)))
  } else if (input.action === 'priority' && input.priority) {
    await db
      .update(tasks)
      .set({ priority: input.priority, updatedAt: new Date() })
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, ids)))
  }

  await logActivity({
    userId,
    entityType: 'task',
    action: `bulk_${input.action}`,
    summary: `Bulk ${input.action} applied to ${ids.length} task${ids.length === 1 ? '' : 's'}`,
    metadata: { ids },
  })
  const projectIds = await db
    .selectDistinct({ projectId: tasks.projectId })
    .from(tasks)
    .where(inArray(tasks.id, ids))
  for (const row of projectIds) if (row.projectId) await recomputeProjectProgress(userId, row.projectId)
  return ids.length
}

export async function addSubtask(userId: string, taskId: string, title: string) {
  await getTask(userId, taskId)
  const [row] = await db
    .insert(subtasks)
    .values({ taskId, title, position: Date.now() })
    .returning()
  return row
}

export async function toggleSubtask(userId: string, subtaskId: string, completed: boolean) {
  const rows = await db
    .select({ id: subtasks.id, taskId: subtasks.taskId })
    .from(subtasks)
    .innerJoin(tasks, eq(tasks.id, subtasks.taskId))
    .where(and(eq(subtasks.id, subtaskId), eq(tasks.userId, userId)))
  const target = rows[0]
  if (!target) throw new NotFoundError('Subtask not found.')
  const [row] = await db
    .update(subtasks)
    .set({ completed })
    .where(eq(subtasks.id, subtaskId))
    .returning()
  return row
}

export async function deleteSubtask(userId: string, subtaskId: string) {
  const rows = await db
    .select({ id: subtasks.id })
    .from(subtasks)
    .innerJoin(tasks, eq(tasks.id, subtasks.taskId))
    .where(and(eq(subtasks.id, subtaskId), eq(tasks.userId, userId)))
  if (!rows[0]) throw new NotFoundError('Subtask not found.')
  await db.delete(subtasks).where(eq(subtasks.id, subtaskId))
}

/**
 * Transparent, deterministic priority score (0-100). This is *not* an AI
 * prediction — it is used for the rule-based "smart order" and is documented
 * in the analytics page.
 */
export function taskPriorityScore(task: Pick<Task, 'priority' | 'dueDate' | 'status'>) {
  const weight = PRIORITY_WEIGHT[task.priority] ?? 0
  let urgency = 0
  if (task.dueDate) {
    const hours = (new Date(task.dueDate).getTime() - Date.now()) / 3_600_000
    if (hours < 0) urgency = 40
    else if (hours < 24) urgency = 32
    else if (hours < 72) urgency = 22
    else if (hours < 168) urgency = 12
    else urgency = 4
  }
  const base = weight * 15
  const completePenalty = task.status === 'COMPLETED' ? -60 : 0
  return Math.max(0, Math.min(100, base + urgency + completePenalty))
}

export async function recomputeProjectProgress(userId: string, projectId: string) {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), eq(tasks.userId, userId)))
  const total = row?.total ?? 0
  const done = row?.done ?? 0
  const progress = total === 0 ? 0 : Math.round((done / total) * 100)
  await db.update(projects).set({ progress, updatedAt: new Date() }).where(eq(projects.id, projectId))
  return progress
}

export async function overdueTasks(userId: string) {
  return db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        ne(tasks.status, 'COMPLETED'),
        lt(tasks.dueDate, new Date()),
      ),
    )
    .orderBy(asc(tasks.dueDate))
}

export async function tasksDueBetween(userId: string, start: Date, end: Date) {
  return db
    .select()
    .from(tasks)
    .where(and(eq(tasks.userId, userId), gte(tasks.dueDate, start), lte(tasks.dueDate, end)))
    .orderBy(asc(tasks.dueDate))
}

export async function taskCategories(userId: string) {
  const rows = await db
    .selectDistinct({ category: tasks.category })
    .from(tasks)
    .where(eq(tasks.userId, userId))
  return rows.map((r) => r.category).filter((c): c is string => Boolean(c))
}

export async function findTaskForAi(userId: string, query: string) {
  const rows = await db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        or(ilike(tasks.title, `%${query}%`), ilike(tasks.description, `%${query}%`)),
      ),
    )
    .limit(5)
  return rows
}
