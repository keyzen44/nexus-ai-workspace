import { beforeEach, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { automationExecutions, automations, notifications, tasks } from '@/lib/db/schema'
import { ensureDefaultAutomations, listAutomations, listExecutions, runAutomationsForUser } from '@/lib/services/automations'
import { createTask, setTaskStatus } from '@/lib/services/tasks'
import { taskInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

describe('automations', () => {
  let userId: string
  let otherId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
    otherId = (await createTestUser()).id
  })

  it('seeds default templates once per user', async () => {
    await ensureDefaultAutomations(userId)
    await ensureDefaultAutomations(userId)
    const rules = await listAutomations(userId)
    expect(rules.length).toBe(4)
    expect(await listAutomations(otherId)).toHaveLength(0)
  })

  it('creates a notification for an overdue task exactly once', async () => {
    await ensureDefaultAutomations(userId)
    await createTask(userId, taskInputSchema.parse({ title: 'Overdue report', dueDate: new Date(Date.now() - 3_600_000) }))

    const first = await runAutomationsForUser(userId)
    expect(first.failed).toBe(0)
    expect(first.executed).toBeGreaterThanOrEqual(1)

    const [created] = await db.select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.type, 'AUTOMATION')))
    expect(created).toBeTruthy()

    const second = await runAutomationsForUser(userId)
    expect(second.executed).toBe(0)

    const executions = await db.select().from(automationExecutions)
    const success = executions.filter((row) => row.status === 'SUCCESS')
    expect(success).toHaveLength(1)
    const notificationsForUser = await db.select().from(notifications).where(eq(notifications.userId, userId))
    expect(notificationsForUser).toHaveLength(1)
  })

  it('does not run automations belonging to another user', async () => {
    await ensureDefaultAutomations(userId)
    await createTask(userId, taskInputSchema.parse({ title: 'Private overdue', dueDate: new Date(Date.now() - 3_600_000) }))
    const summary = await runAutomationsForUser(otherId)
    expect(summary.automations).toBe(0)
    expect(await db.select().from(automationExecutions)).toHaveLength(0)
  })

  it('applies a status action and records the execution history', async () => {
    await db.insert(automations).values({
      userId,
      name: 'Move overdue work to review',
      trigger: 'TASK_OVERDUE',
      triggerConfig: {},
      action: 'UPDATE_TASK_STATUS',
      actionConfig: { status: 'REVIEW' },
    })
    const task = await createTask(userId, taskInputSchema.parse({ title: 'Late', dueDate: new Date(Date.now() - 3_600_000) }))

    const summary = await runAutomationsForUser(userId)
    expect(summary.failed).toBe(0)
    expect(summary.executed).toBe(1)
    const [updated] = await db.select().from(tasks).where(eq(tasks.id, task.id))
    expect(updated.status).toBe('REVIEW')

    const history = await listExecutions(userId)
    expect(history[0].automationName).toBe('Move overdue work to review')
    expect(history[0].status).toBe('SUCCESS')
  })

  it('ignores paused rules', async () => {
    await db.insert(automations).values({
      userId,
      name: 'Paused rule',
      trigger: 'TASK_OVERDUE',
      triggerConfig: {},
      action: 'CREATE_NOTIFICATION',
      actionConfig: {},
      enabled: false,
    })
    await createTask(userId, taskInputSchema.parse({ title: 'Late', dueDate: new Date(Date.now() - 3_600_000) }))
    const summary = await runAutomationsForUser(userId)
    expect(summary.automations).toBe(0)
    expect(summary.executed).toBe(0)
  })

  it('fires completion triggers only for completed tasks', async () => {
    await db.insert(automations).values({
      userId,
      name: 'Follow up on completion',
      trigger: 'TASK_COMPLETED',
      triggerConfig: {},
      action: 'CREATE_TASK',
      actionConfig: { title: 'Write retrospective', dueInDays: 1 },
    })
    const task = await createTask(userId, taskInputSchema.parse({ title: 'Deploy' }))
    await setTaskStatus(userId, task.id, 'COMPLETED')
    const { fireEventTrigger } = await import('@/lib/services/automations')
    await fireEventTrigger(userId, 'TASK_COMPLETED', task.id)
    const rows = await db.select().from(tasks).where(and(eq(tasks.userId, userId), eq(tasks.title, 'Write retrospective')))
    expect(rows).toHaveLength(1)
    await fireEventTrigger(userId, 'TASK_COMPLETED', task.id)
    expect(await db.select().from(tasks).where(and(eq(tasks.userId, userId), eq(tasks.title, 'Write retrospective')))).toHaveLength(1)
  })
})
