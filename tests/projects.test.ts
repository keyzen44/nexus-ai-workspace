import { beforeEach, describe, expect, it } from 'vitest'
import {
  createMilestone,
  createProject,
  deleteMilestone,
  deleteProject,
  getProject,
  listProjects,
  toggleMilestone,
  updateProject,
} from '@/lib/services/projects'
import { projectInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

const baseProject = { description: null, startDate: null, dueDate: null, color: '#6366F1' }

describe('projects and milestones', () => {
  let userId: string
  let otherId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
    otherId = (await createTestUser()).id
  })

  it('creates, updates and deletes a project', async () => {
    const input = projectInputSchema.parse({ ...baseProject, name: 'Website relaunch', status: 'ACTIVE' })
    const project = await createProject(userId, input)
    expect(project.name).toBe('Website relaunch')
    expect(project.progress).toBe(0)

    const updated = await updateProject(userId, project.id, { name: 'Website relaunch v2', status: 'ON_HOLD' })
    expect(updated.status).toBe('ON_HOLD')

    const list = await listProjects(userId)
    expect(list).toHaveLength(1)
    expect(list[0].name).toBe('Website relaunch v2')

    await deleteProject(userId, project.id)
    expect(await listProjects(userId)).toHaveLength(0)
  })

  it('isolates projects between users', async () => {
    const project = await createProject(userId, projectInputSchema.parse({ ...baseProject, name: 'Private' }))
    await expect(getProject(otherId, project.id)).rejects.toThrow(/not found/i)
    await expect(updateProject(otherId, project.id, { name: 'Hijack' })).rejects.toThrow(/not found/i)
    await expect(deleteProject(otherId, project.id)).rejects.toThrow(/not found/i)
  })

  it('adds and toggles milestones, and blocks cross-user milestone edits', async () => {
    const project = await createProject(userId, projectInputSchema.parse({ ...baseProject, name: 'Launch' }))
    const milestone = await createMilestone(userId, { projectId: project.id, title: 'Beta', dueDate: new Date('2026-06-01T00:00:00Z') })
    const toggled = await toggleMilestone(userId, milestone.id, true)
    expect(toggled.completed).toBe(true)
    expect(toggled.completedAt).toBeInstanceOf(Date)

    await expect(toggleMilestone(otherId, milestone.id, false)).rejects.toThrow(/not found/i)
    await expect(deleteMilestone(otherId, milestone.id)).rejects.toThrow(/not found/i)

    const detail = await getProject(userId, project.id)
    expect(detail.milestones).toHaveLength(1)
    await deleteMilestone(userId, milestone.id)
    expect((await getProject(userId, project.id)).milestones).toHaveLength(0)
  })
})
