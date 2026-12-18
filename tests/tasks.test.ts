import { beforeEach, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { projects, tasks } from '@/lib/db/schema'
import {
  addSubtask,
  bulkTaskAction,
  createTask,
  deleteTask,
  getTask,
  listTasks,
  setTaskStatus,
  taskPriorityScore,
  toggleSubtask,
  updateTask,
} from '@/lib/services/tasks'
import { createProject } from '@/lib/services/projects'
import { taskInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

describe('task CRUD and ownership', () => {
  let userId: string
  let otherId: string

  beforeEach(async () => {
    const user = await createTestUser()
    const other = await createTestUser()
    userId = user.id
    otherId = other.id
  })

  it('creates, reads, updates and deletes a task', async () => {
    const input = taskInputSchema.parse({ title: 'Ship release notes', priority: 'HIGH', tags: ['release'] })
    const task = await createTask(userId, input)

    expect(task.title).toBe('Ship release notes')
    expect(task.status).toBe('TODO')
    expect(task.tags).toEqual(['release'])

    const updated = await updateTask(userId, { id: task.id, title: 'Ship release notes v2', priority: 'URGENT' })
    expect(updated.title).toBe('Ship release notes v2')
    expect(updated.priority).toBe('URGENT')

    await deleteTask(userId, task.id)
    await expect(getTask(userId, task.id)).rejects.toThrow(/not found/i)
  })

  it('isolates tasks between users', async () => {
    const task = await createTask(userId, taskInputSchema.parse({ title: 'Private task' }))
    await expect(getTask(otherId, task.id)).rejects.toThrow(/not found/i)
    await expect(updateTask(otherId, { id: task.id, title: 'Hijacked' })).rejects.toThrow(/not found/i)
    await expect(deleteTask(otherId, task.id)).rejects.toThrow(/not found/i)
    expect(await listTasks(otherId)).toHaveLength(0)
  })

  it('filters and searches tasks', async () => {
    await createTask(userId, taskInputSchema.parse({ title: 'Design landing page', status: 'IN_PROGRESS', priority: 'HIGH' }))
    await createTask(userId, taskInputSchema.parse({ title: 'Write onboarding email', status: 'TODO', category: 'Marketing' }))

    const inProgress = await listTasks(userId, { status: 'IN_PROGRESS' })
    expect(inProgress).toHaveLength(1)
    expect(inProgress[0].title).toBe('Design landing page')

    const searched = await listTasks(userId, { search: 'onboarding' })
    expect(searched).toHaveLength(1)
    expect(searched[0].title).toBe('Write onboarding email')

    const byCategory = await listTasks(userId, { category: 'Marketing' })
    expect(byCategory).toHaveLength(1)
  })

  it('handles subtasks and bulk actions', async () => {
    const task = await createTask(userId, taskInputSchema.parse({ title: 'Prepare deck' }))
    const sub = await addSubtask(userId, task.id, 'Collect metrics')
    await toggleSubtask(userId, sub.id, true)

    const withSubs = await getTask(userId, task.id)
    expect(withSubs.subtasks).toHaveLength(1)
    expect(withSubs.subtasks[0].completed).toBe(true)

    const second = await createTask(userId, taskInputSchema.parse({ title: 'Second task', priority: 'LOW' }))
    const changed = await bulkTaskAction(userId, { ids: [task.id, second.id], action: 'priority', priority: 'URGENT' })
    expect(changed).toBe(2)
    const rows = await db.select().from(tasks).where(and(eq(tasks.userId, userId), eq(tasks.priority, 'URGENT')))
    expect(rows).toHaveLength(2)
  })

  it('completing a task sets completedAt and updates project progress', async () => {
    const project = await createProject(userId, { name: 'Launch', status: 'ACTIVE', color: '#6366F1', description: null, startDate: null, dueDate: null })
    const one = await createTask(userId, taskInputSchema.parse({ title: 'Task one', projectId: project.id }))
    await createTask(userId, taskInputSchema.parse({ title: 'Task two', projectId: project.id }))

    await setTaskStatus(userId, one.id, 'COMPLETED')
    const completed = await getTask(userId, one.id)
    expect(completed.completedAt).toBeInstanceOf(Date)

    const [projectRow] = await db.select().from(projects).where(eq(projects.id, project.id))
    expect(projectRow.progress).toBe(50)
  })

  it('scores priority deterministically from priority, due date and status', async () => {
    const overdueUrgent = taskPriorityScore({ priority: 'URGENT', dueDate: new Date(Date.now() - 3_600_000), status: 'TODO' })
    const someday = taskPriorityScore({ priority: 'LOW', dueDate: new Date(Date.now() + 30 * 86_400_000), status: 'TODO' })
    expect(overdueUrgent).toBeGreaterThan(someday)
    expect(overdueUrgent).toBeLessThanOrEqual(100)
    expect(taskPriorityScore({ priority: 'URGENT', dueDate: null, status: 'COMPLETED' })).toBeLessThan(overdueUrgent)
  })
})
