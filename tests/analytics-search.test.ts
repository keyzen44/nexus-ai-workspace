import { beforeEach, describe, expect, it } from 'vitest'
import { computeProductivityScore, getAnalytics, weeklyTrend } from '@/lib/services/analytics'
import { recentSearches, recordSearch, searchWorkspace } from '@/lib/services/search'
import { createTask, setTaskStatus } from '@/lib/services/tasks'
import { createProject } from '@/lib/services/projects'
import { createNote } from '@/lib/services/notes'
import { createEvent } from '@/lib/services/events'
import { createGoal } from '@/lib/services/goals'
import { noteInputSchema, taskInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

describe('analytics', () => {
  let userId: string
  let otherId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
    otherId = (await createTestUser()).id
  })

  it('reports 0 for an empty workspace', () => {
    expect(computeProductivityScore({ total: 0, completed: 0, activeDays: 0, rangeDays: 30, onTimeCompleted: 0 })).toBe(0)
  })

  it('computes a transparent weighted score', () => {
    const score = computeProductivityScore({ total: 10, completed: 5, activeDays: 6, rangeDays: 30, onTimeCompleted: 4 })
    // 0.5*0.5 + 0.3*(6/30) + 0.2*(4/5) = 0.25 + 0.06 + 0.16 = 0.47
    expect(score).toBe(47)
  })

  it('reflects real task completion in range aggregates', async () => {
    const task = await createTask(userId, taskInputSchema.parse({ title: 'Completed today' }))
    await setTaskStatus(userId, task.id, 'COMPLETED')
    await createTask(userId, taskInputSchema.parse({ title: 'Still open', dueDate: new Date(Date.now() - 86_400_000) }))

    const data = await getAnalytics(userId, '30d')
    expect(data.totals.total).toBe(2)
    expect(data.totals.completed).toBe(1)
    expect(data.totals.overdue).toBe(1)
    expect(data.score).toBeGreaterThan(0)

    const empty = await getAnalytics(otherId, '30d')
    expect(empty.totals.total).toBe(0)
    expect(empty.score).toBe(0)

    const trend = await weeklyTrend(userId, 4)
    expect(trend).toHaveLength(4)
  })
})

describe('global search', () => {
  let userId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
  })

  it('finds tasks, projects, notes, goals and events; scoped to the user', async () => {
    await createTask(userId, taskInputSchema.parse({ title: 'Orbital launch checklist' }))
    await createProject(userId, { name: 'Orbital programme', status: 'ACTIVE', color: '#6366F1', description: null, startDate: null, dueDate: null })
    await createNote(userId, noteInputSchema.parse({ title: 'Orbital notes', content: '<p>orbital</p>', plainText: 'orbital', folderId: null, projectId: null, tags: [], isPinned: false }))
    await createGoal(userId, { title: 'Master orbital mechanics', description: null, category: 'EDUCATION', customCategory: null, targetDate: null, status: 'ACTIVE' })
    await createEvent(userId, { title: 'Orbital review', description: null, location: null, startAt: new Date(Date.now() + 86_400_000), endAt: new Date(Date.now() + 90_000_000), allDay: false, color: '#6366F1', category: 'work', recurrenceRule: null, reminderMinutes: 30, taskId: null })

    const results = await searchWorkspace(userId, 'orbital')
    const types = new Set(results.map((result) => result.type))
    expect(types.has('task')).toBe(true)
    expect(types.has('project')).toBe(true)
    expect(types.has('note')).toBe(true)
    expect(types.has('goal')).toBe(true)
    expect(types.has('event')).toBe(true)
    expect(results.every((result) => result.title.toLowerCase().includes('orbital'))).toBe(true)

    const other = await createTestUser()
    expect(await searchWorkspace(other.id, 'orbital')).toHaveLength(0)
  })

  it('records and returns recent searches without duplicates', async () => {
    await recordSearch(userId, 'orbital')
    await recordSearch(userId, 'launch')
    await recordSearch(userId, 'orbital')
    const recent = await recentSearches(userId)
    expect(recent[0].query).toBe('orbital')
    expect(recent.filter((entry) => entry.query === 'orbital')).toHaveLength(1)
  })
})
