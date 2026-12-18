'use server'

import { revalidatePath } from 'next/cache'
import * as projectService from '@/lib/services/projects'
import { fireEventTrigger } from '@/lib/services/automations'
import { logActivity } from '@/lib/services/activity'
import { milestoneInputSchema, projectInputSchema } from '@/lib/validation/workspace'
import { ok, withUser } from './helpers'

function revalidate() {
  for (const path of ['/overview', '/projects', '/analytics', '/tasks']) revalidatePath(path)
}

export async function createProjectAction(input: unknown) {
  return withUser(async (user) => {
    const data = projectInputSchema.parse(input)
    const project = await projectService.createProject(user.id, data)
    revalidate()
    return ok(project)
  })
}

export async function updateProjectAction(id: string, input: unknown) {
  return withUser(async (user) => {
    const data = projectInputSchema.partial().parse(input)
    const project = await projectService.updateProject(user.id, id, data)
    if (data.status === 'COMPLETED') await fireEventTrigger(user.id, 'PROJECT_COMPLETED', id)
    revalidate()
    revalidatePath(`/projects/${id}`)
    return ok(project)
  })
}

export async function deleteProjectAction(id: string) {
  return withUser(async (user) => {
    await projectService.deleteProject(user.id, id)
    revalidate()
    return ok()
  })
}

export async function createMilestoneAction(input: unknown) {
  return withUser(async (user) => {
    const data = milestoneInputSchema.parse(input)
    const milestone = await projectService.createMilestone(user.id, data)
    revalidate()
    revalidatePath(`/projects/${data.projectId}`)
    return ok(milestone)
  })
}

export async function toggleMilestoneAction(milestoneId: string, completed: boolean) {
  return withUser(async (user) => {
    const milestone = await projectService.toggleMilestone(user.id, milestoneId, completed)
    revalidate()
    return ok(milestone)
  })
}

export async function deleteMilestoneAction(milestoneId: string) {
  return withUser(async (user) => {
    await projectService.deleteMilestone(user.id, milestoneId)
    revalidate()
    return ok()
  })
}

export async function completeProjectAction(id: string) {
  return withUser(async (user) => {
    const project = await projectService.updateProject(user.id, id, { status: 'COMPLETED' })
    await fireEventTrigger(user.id, 'PROJECT_COMPLETED', id)
    await logActivity({ userId: user.id, entityType: 'project', entityId: id, action: 'completed', summary: `Completed project “${project.name}”` })
    revalidate()
    return ok(project)
  })
}
