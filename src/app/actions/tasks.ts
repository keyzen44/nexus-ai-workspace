'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { tasks } from '@/lib/db/schema'
import * as taskService from '@/lib/services/tasks'
import { fireEventTrigger } from '@/lib/services/automations'
import { taskInputSchema, taskUpdateSchema, bulkTaskSchema, subtaskInputSchema, taskStatus } from '@/lib/validation/workspace'
import { fail, ok, withUser } from './helpers'

function revalidateTaskViews() {
  for (const path of ['/overview', '/tasks', '/projects', '/analytics', '/calendar']) revalidatePath(path)
}

export async function createTaskAction(input: unknown) {
  return withUser(async (user) => {
    const data = taskInputSchema.parse(input)
    const task = await taskService.createTask(user.id, data)
    revalidateTaskViews()
    return ok(task)
  })
}

export async function updateTaskAction(input: unknown) {
  return withUser(async (user) => {
    const data = taskUpdateSchema.parse(input)
    const task = await taskService.updateTask(user.id, data)
    if (data.status === 'COMPLETED') await fireEventTrigger(user.id, 'TASK_COMPLETED', task.id)
    revalidateTaskViews()
    return ok(task)
  })
}

export async function setTaskStatusAction(
  id: string,
  status: (typeof taskStatus)['_output'],
  position?: number,
) {
  return withUser(async (user) => {
    const task = await taskService.setTaskStatus(user.id, id, status, position)
    if (status === 'COMPLETED') await fireEventTrigger(user.id, 'TASK_COMPLETED', id)
    revalidateTaskViews()
    return ok(task)
  })
}

export async function toggleTaskCompleteAction(id: string, completed: boolean) {
  return setTaskStatusAction(id, completed ? 'COMPLETED' : 'TODO')
}

export async function deleteTaskAction(id: string) {
  return withUser(async (user) => {
    await taskService.deleteTask(user.id, id)
    revalidateTaskViews()
    return ok()
  })
}

export async function bulkTaskAction(input: unknown) {
  return withUser(async (user) => {
    const data = bulkTaskSchema.parse(input)
    // Resolve ownership before the mutation so completion triggers only fire
    // for tasks that actually belong to this user.
    const owned = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), inArray(tasks.id, data.ids)))
    const count = await taskService.bulkTaskAction(user.id, data)
    if ((data.action === 'complete' || data.status === 'COMPLETED') && count > 0) {
      for (const row of owned) await fireEventTrigger(user.id, 'TASK_COMPLETED', row.id)
    }
    revalidateTaskViews()
    return ok({ count })
  })
}

export async function addSubtaskAction(input: unknown) {
  return withUser(async (user) => {
    const data = subtaskInputSchema.parse(input)
    const subtask = await taskService.addSubtask(user.id, data.taskId, data.title)
    revalidateTaskViews()
    return ok(subtask)
  })
}

export async function toggleSubtaskAction(subtaskId: string, completed: boolean) {
  return withUser(async (user) => {
    const subtask = await taskService.toggleSubtask(user.id, subtaskId, completed)
    revalidatePath('/tasks')
    return ok(subtask)
  })
}

export async function deleteSubtaskAction(subtaskId: string) {
  return withUser(async (user) => {
    await taskService.deleteSubtask(user.id, subtaskId)
    revalidatePath('/tasks')
    return ok()
  })
}

export async function reorderTaskAction(id: string, status: string, position: number) {
  return withUser(async (user) => {
    const parsedStatus = taskStatus.safeParse(status)
    if (!parsedStatus.success) return fail('Unknown status.')
    const task = await taskService.setTaskStatus(user.id, id, parsedStatus.data, position)
    revalidateTaskViews()
    return ok(task)
  })
}
