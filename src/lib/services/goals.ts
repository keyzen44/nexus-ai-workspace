import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { goalMilestones, goalTaskLinks, goals, tasks } from '@/lib/db/schema'
import { NotFoundError } from '@/lib/env'
import type { z } from 'zod'
import type { goalInputSchema } from '@/lib/validation/workspace'
import { logActivity } from './activity'

export async function listGoals(userId: string) {
  const rows = await db
    .select({
      goal: goals,
      milestoneTotal: sql<number>`count(distinct ${goalMilestones.id})::int`,
      milestoneDone: sql<number>`count(distinct ${goalMilestones.id}) filter (where ${goalMilestones.completed})::int`,
    })
    .from(goals)
    .leftJoin(goalMilestones, eq(goalMilestones.goalId, goals.id))
    .where(eq(goals.userId, userId))
    .groupBy(goals.id)
    .orderBy(desc(goals.updatedAt))

  return rows.map((row) => ({
    ...row.goal,
    milestoneTotal: row.milestoneTotal,
    milestoneDone: row.milestoneDone,
  }))
}

export async function getGoal(userId: string, id: string) {
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, id), eq(goals.userId, userId)))
    .limit(1)
  if (!goal) throw new NotFoundError('Goal not found.')

  const milestones = await db
    .select()
    .from(goalMilestones)
    .where(eq(goalMilestones.goalId, id))
    .orderBy(asc(goalMilestones.position))

  const linkedTasks = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      dueDate: tasks.dueDate,
      priority: tasks.priority,
    })
    .from(goalTaskLinks)
    .innerJoin(tasks, eq(tasks.id, goalTaskLinks.taskId))
    .where(eq(goalTaskLinks.goalId, id))
    .orderBy(asc(tasks.dueDate))

  return { ...goal, milestones, tasks: linkedTasks }
}

export async function createGoal(userId: string, input: z.infer<typeof goalInputSchema>) {
  const [row] = await db
    .insert(goals)
    .values({
      userId,
      title: input.title,
      description: input.description,
      category: input.category,
      customCategory: input.customCategory,
      targetDate: input.targetDate,
      status: input.status,
    })
    .returning()
  await logActivity({
    userId,
    entityType: 'goal',
    entityId: row.id,
    action: 'created',
    summary: `Created goal “${row.title}”`,
  })
  return row
}

export async function updateGoal(userId: string, id: string, input: Partial<z.infer<typeof goalInputSchema>> & { progress?: number }) {
  const [row] = await db
    .update(goals)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(goals.id, id), eq(goals.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Goal not found.')
  return row
}

export async function deleteGoal(userId: string, id: string) {
  const [row] = await db
    .delete(goals)
    .where(and(eq(goals.id, id), eq(goals.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Goal not found.')
  await logActivity({
    userId,
    entityType: 'goal',
    entityId: id,
    action: 'deleted',
    summary: `Deleted goal “${row.title}”`,
  })
}

export async function createGoalMilestone(
  userId: string,
  input: { goalId: string; title: string; targetDate: Date | null },
) {
  await getGoal(userId, input.goalId)
  const [row] = await db
    .insert(goalMilestones)
    .values({ goalId: input.goalId, title: input.title, targetDate: input.targetDate, position: Date.now() })
    .returning()
  await syncGoalProgressFromMilestones(userId, input.goalId)
  return row
}

export async function toggleGoalMilestone(userId: string, milestoneId: string, completed: boolean) {
  const rows = await db
    .select({ id: goalMilestones.id, goalId: goalMilestones.goalId })
    .from(goalMilestones)
    .innerJoin(goals, eq(goals.id, goalMilestones.goalId))
    .where(and(eq(goalMilestones.id, milestoneId), eq(goals.userId, userId)))
  const target = rows[0]
  if (!target) throw new NotFoundError('Milestone not found.')
  const [row] = await db
    .update(goalMilestones)
    .set({ completed, completedAt: completed ? new Date() : null })
    .where(eq(goalMilestones.id, milestoneId))
    .returning()
  await syncGoalProgressFromMilestones(userId, target.goalId)
  return row
}

export async function deleteGoalMilestone(userId: string, milestoneId: string) {
  const rows = await db
    .select({ id: goalMilestones.id, goalId: goalMilestones.goalId })
    .from(goalMilestones)
    .innerJoin(goals, eq(goals.id, goalMilestones.goalId))
    .where(and(eq(goalMilestones.id, milestoneId), eq(goals.userId, userId)))
  if (!rows[0]) throw new NotFoundError('Milestone not found.')
  await db.delete(goalMilestones).where(eq(goalMilestones.id, milestoneId))
  await syncGoalProgressFromMilestones(userId, rows[0].goalId)
}

/** Progress is derived from completed milestones; explicit overrides are allowed. */
export async function syncGoalProgressFromMilestones(userId: string, goalId: string) {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${goalMilestones.completed})::int`,
    })
    .from(goalMilestones)
    .where(eq(goalMilestones.goalId, goalId))
  if (!row || row.total === 0) return
  const progress = Math.round((row.done / row.total) * 100)
  await db
    .update(goals)
    .set({ progress, status: progress === 100 ? 'COMPLETED' : 'ACTIVE', updatedAt: new Date() })
    .where(and(eq(goals.id, goalId), eq(goals.userId, userId)))
}

export async function linkTaskToGoal(userId: string, goalId: string, taskId: string) {
  await getGoal(userId, goalId)
  const [task] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
    .limit(1)
  if (!task) throw new NotFoundError('Task not found.')
  await db.insert(goalTaskLinks).values({ goalId, taskId }).onConflictDoNothing()
}

export async function unlinkTaskFromGoal(userId: string, goalId: string, taskId: string) {
  await getGoal(userId, goalId)
  await db.delete(goalTaskLinks).where(and(eq(goalTaskLinks.goalId, goalId), eq(goalTaskLinks.taskId, taskId)))
}
