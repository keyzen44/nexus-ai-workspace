'use server'

import { revalidatePath } from 'next/cache'
import * as goalService from '@/lib/services/goals'
import { goalInputSchema, goalMilestoneInputSchema } from '@/lib/validation/workspace'
import { ok, withUser } from './helpers'

function revalidate() {
  revalidatePath('/goals')
  revalidatePath('/overview')
  revalidatePath('/analytics')
}

export async function createGoalAction(input: unknown) {
  return withUser(async (user) => {
    const data = goalInputSchema.parse(input)
    const goal = await goalService.createGoal(user.id, data)
    revalidate()
    return ok(goal)
  })
}

export async function updateGoalAction(id: string, input: unknown) {
  return withUser(async (user) => {
    const raw = (input ?? {}) as Record<string, unknown>
    const data = goalInputSchema.partial().parse(raw)
    const progress =
      typeof raw.progress === 'number' ? Math.max(0, Math.min(100, Math.round(raw.progress))) : undefined
    const goal = await goalService.updateGoal(user.id, id, {
      ...data,
      ...(progress !== undefined ? { progress } : {}),
    })
    revalidate()
    return ok(goal)
  })
}

export async function deleteGoalAction(id: string) {
  return withUser(async (user) => {
    await goalService.deleteGoal(user.id, id)
    revalidate()
    return ok()
  })
}

export async function createGoalMilestoneAction(input: unknown) {
  return withUser(async (user) => {
    const data = goalMilestoneInputSchema.parse(input)
    const milestone = await goalService.createGoalMilestone(user.id, data)
    revalidate()
    return ok(milestone)
  })
}

export async function toggleGoalMilestoneAction(milestoneId: string, completed: boolean) {
  return withUser(async (user) => {
    const milestone = await goalService.toggleGoalMilestone(user.id, milestoneId, completed)
    revalidate()
    return ok(milestone)
  })
}

export async function deleteGoalMilestoneAction(milestoneId: string) {
  return withUser(async (user) => {
    await goalService.deleteGoalMilestone(user.id, milestoneId)
    revalidate()
    return ok()
  })
}

export async function linkTaskToGoalAction(goalId: string, taskId: string) {
  return withUser(async (user) => {
    await goalService.linkTaskToGoal(user.id, goalId, taskId)
    revalidate()
    return ok()
  })
}

export async function unlinkTaskFromGoalAction(goalId: string, taskId: string) {
  return withUser(async (user) => {
    await goalService.unlinkTaskFromGoal(user.id, goalId, taskId)
    revalidate()
    return ok()
  })
}
