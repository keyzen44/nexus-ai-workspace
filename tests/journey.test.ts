/**
 * End-to-end data journey across the product surface. This exercises the same
 * service layer the UI calls, in the order a new user would: create a project,
 * plan work, capture notes and goals, schedule it, automate follow-ups and read
 * analytics — then verifies every number is derived from persisted rows.
 */
import { describe, expect, it } from 'vitest'
import { createTestUser } from './helpers/factory'
import { createMilestone, createProject, getProject, toggleMilestone } from '@/lib/services/projects'
import { createTask, getTask, listTasks, setTaskStatus } from '@/lib/services/tasks'
import { createNote, getNote, updateNote } from '@/lib/services/notes'
import { createGoal, createGoalMilestone, getGoal } from '@/lib/services/goals'
import { createEvent, detectConflicts, listEvents } from '@/lib/services/events'
import { ensureDefaultAutomations, runAutomationsForUser } from '@/lib/services/automations'
import { getAnalytics } from '@/lib/services/analytics'
import { searchWorkspace } from '@/lib/services/search'
import { listNotifications } from '@/lib/services/notifications'
import { projectInputSchema, taskInputSchema } from '@/lib/validation/workspace'

describe('critical user journey', () => {
  it('runs from empty workspace to a measured, automated, searchable workspace', async () => {
    const user = await createTestUser({ name: 'Journey Tester' })

    // 1. Project with a milestone.
    const project = await createProject(
      user.id,
      projectInputSchema.parse({ name: 'NEXUS launch', description: 'Ship v1', status: 'ACTIVE', color: '#6366F1' }),
    )
    const milestone = await createMilestone(user.id, { projectId: project.id, title: 'Beta shipped', dueDate: new Date(Date.now() + 7 * 86_400_000) })
    await toggleMilestone(user.id, milestone.id, true)

    // 2. Tasks inside the project, one completed.
    const first = await createTask(
      user.id,
      taskInputSchema.parse({ title: 'Write launch plan', projectId: project.id, priority: 'HIGH', dueDate: new Date(Date.now() + 86_400_000) }),
    )
    await createTask(user.id, taskInputSchema.parse({ title: 'Design landing page', projectId: project.id, priority: 'MEDIUM' }))
    await setTaskStatus(user.id, first.id, 'COMPLETED')

    const detail = await getProject(user.id, project.id)
    expect(detail.progress).toBe(50)
    expect((await getTask(user.id, first.id)).status).toBe('COMPLETED')
    expect(await listTasks(user.id, { projectId: project.id })).toHaveLength(2)

    // 3. Note linked to the project, then edited (autosave).
    const note = await createNote(user.id, {
      title: 'Launch messaging',
      content: '<p>Ship the future of focus.</p>',
      plainText: 'Ship the future of focus.',
      folderId: null,
      projectId: project.id,
      tags: ['launch'],
      isPinned: true,
    })
    await updateNote(user.id, note.id, { plainText: 'Ship the future of focus. v2', content: '<p>Ship the future of focus. v2</p>' })
    expect((await getNote(user.id, note.id)).plainText).toContain('v2')

    // 4. Goal with a milestone.
    const goal = await createGoal(user.id, { title: 'Launch NEXUS', description: null, category: 'CAREER', customCategory: null, targetDate: new Date(Date.now() + 30 * 86_400_000), status: 'ACTIVE' })
    await createGoalMilestone(user.id, { goalId: goal.id, title: 'Public beta', targetDate: new Date(Date.now() + 14 * 86_400_000) })
    expect((await getGoal(user.id, goal.id)).milestones).toHaveLength(1)

    // 5. Calendar: schedule launch review, then detect a real conflict.
    const start = new Date(Date.now() + 2 * 86_400_000)
    start.setHours(14, 0, 0, 0)
    const end = new Date(start.getTime() + 3_600_000)
    await createEvent(user.id, {
      title: 'Launch review', description: null, location: 'Studio', startAt: start, endAt: end,
      allDay: false, color: '#8B5CF6', category: 'work', recurrenceRule: null, reminderMinutes: 30, taskId: first.id,
    })
    const existing = await listEvents(user.id, start, end)
    expect(detectConflicts({ startAt: new Date(start.getTime() + 1_800_000), endAt: new Date(end.getTime() + 1_800_000), allDay: false }, existing)).toHaveLength(1)

    // 6. Automation fires once for the overdue task and creates a notification.
    await createTask(user.id, taskInputSchema.parse({ title: 'Submit launch checklist', dueDate: new Date(Date.now() - 7_200_000) }))
    await ensureDefaultAutomations(user.id)
    const run = await runAutomationsForUser(user.id)
    expect(run.executed).toBeGreaterThanOrEqual(1)
    expect((await listNotifications(user.id)).length).toBeGreaterThanOrEqual(1)
    const rerun = await runAutomationsForUser(user.id)
    expect(rerun.executed).toBe(0)

    // 7. Analytics reflect persisted reality.
    const analytics = await getAnalytics(user.id, '30d')
    expect(analytics.totals.total).toBe(3)
    expect(analytics.totals.completed).toBe(1)
    expect(analytics.totals.overdue).toBe(1)
    expect(analytics.score).toBeGreaterThan(0)
    expect(analytics.projects.some((row) => row.id === project.id)).toBe(true)

    // 8. Everything is searchable.
    const results = await searchWorkspace(user.id, 'launch')
    expect(results.length).toBeGreaterThanOrEqual(4)
    expect(new Set(results.map((result) => result.type)).size).toBeGreaterThanOrEqual(4)
  })
})
