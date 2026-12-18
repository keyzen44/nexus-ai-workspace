'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { goals, notes, projects, tasks, projectMilestones, goalMilestones, subtasks } from '@/lib/db/schema'
import { rateLimit } from '@/lib/rate-limit'
import { isAiConfigured } from '@/lib/env'
import {
  extractTaskDraft,
  generateBriefing,
  generateGoalSteps,
  generateProjectPlan,
  proposeSchedule,
  runNoteAi,
  suggestTaskBreakdown,
  type NoteAction,
} from '@/lib/ai/features'
import { createTask } from '@/lib/services/tasks'
import { createEvent } from '@/lib/services/events'
import { logActivity } from '@/lib/services/activity'
import { aiProviderInfo } from '@/lib/ai/provider'
import { fail, ok, withUser } from './helpers'

const AI_LIMIT = { limit: 40, windowMs: 60 * 60_000 }

export async function aiStatusAction() {
  return ok(aiProviderInfo())
}

export async function generateBriefingAction() {
  return withUser(async (user) => {
    rateLimit(`ai:briefing:${user.id}`, 20, 60 * 60_000)
    const briefing = await generateBriefing(user.id)
    return ok(briefing)
  })
}

export async function extractTaskDraftAction(text: string) {
  return withUser(async (user) => {
    rateLimit(`ai:extract:${user.id}`, AI_LIMIT.limit, AI_LIMIT.windowMs)
    const trimmed = z.string().trim().min(3, 'Describe the task in a few words.').max(500).parse(text)
    const draft = await extractTaskDraft(user.id, trimmed)
    return ok(draft)
  })
}

export async function suggestBreakdownAction(title: string, description?: string) {
  return withUser(async (user) => {
    rateLimit(`ai:breakdown:${user.id}`, AI_LIMIT.limit, AI_LIMIT.windowMs)
    const result = await suggestTaskBreakdown(user.id, z.string().min(2).max(200).parse(title), description)
    return ok(result)
  })
}

export async function applyBreakdownAction(taskId: string, steps: string[]) {
  return withUser(async (user) => {
    const parsedSteps = z.array(z.string().min(1).max(200)).min(1).max(12).parse(steps)
    const [task] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
      .limit(1)
    if (!task) return fail('Task not found.')
    await db.insert(subtasks).values(
      parsedSteps.map((title, index) => ({ taskId, title, position: Date.now() + index })),
    )
    await logActivity({
      userId: user.id,
      entityType: 'task',
      entityId: taskId,
      action: 'breakdown_applied',
      summary: `Added ${parsedSteps.length} AI-suggested subtasks (approved by user)`,
    })
    revalidatePath('/tasks')
    return ok({ count: parsedSteps.length })
  })
}

const planSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(4000).default(''),
  phases: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        summary: z.string().max(600).default(''),
        durationDays: z.number().int().min(1).max(90),
        milestones: z.array(z.string().max(160)).default([]),
        tasks: z
          .array(
            z.object({
              title: z.string().min(1).max(200),
              priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
              estimatedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
              dueInDays: z.number().int().min(1).max(365),
            }),
          )
          .default([]),
      }),
    )
    .min(1),
})

export async function generateProjectPlanAction(request: string) {
  return withUser(async (user) => {
    rateLimit(`ai:plan:${user.id}`, 15, 60 * 60_000)
    const prompt = z.string().trim().min(5, 'Describe the project you want to plan.').max(400).parse(request)
    const plan = await generateProjectPlan(user.id, prompt)
    return ok(plan)
  })
}

export async function acceptProjectPlanAction(input: unknown) {
  return withUser(async (user) => {
    const plan = planSchema.parse(input)
    const [project] = await db
      .insert(projects)
      .values({
        userId: user.id,
        name: plan.name,
        description: plan.description,
        status: 'ACTIVE',
        startDate: new Date(),
        dueDate: new Date(Date.now() + plan.phases.reduce((total, phase) => total + phase.durationDays, 0) * 86_400_000),
      })
      .returning()

    let offset = 0
    for (const phase of plan.phases) {
      offset += phase.durationDays
      for (const milestone of phase.milestones) {
        await db.insert(projectMilestones).values({
          projectId: project.id,
          title: milestone,
          dueDate: new Date(Date.now() + offset * 86_400_000),
          position: Date.now() + offset,
        })
      }
      for (const task of phase.tasks) {
        await createTask(user.id, {
          title: task.title,
          description: phase.summary || null,
          status: 'TODO',
          priority: task.priority,
          projectId: project.id,
          category: null,
          tags: [],
          dueDate: new Date(Date.now() + task.dueInDays * 86_400_000),
          startDate: null,
          estimatedMinutes: task.estimatedMinutes ?? null,
          recurrenceRule: null,
        })
      }
    }

    await logActivity({
      userId: user.id,
      entityType: 'project',
      entityId: project.id,
      action: 'plan_accepted',
      summary: `Created project “${project.name}” from an AI plan (approved by user)`,
    })
    revalidatePath('/projects')
    revalidatePath('/tasks')
    revalidatePath('/overview')
    return ok(project)
  })
}

export async function proposeScheduleAction(request: string, taskId?: string | null) {
  return withUser(async (user) => {
    rateLimit(`ai:schedule:${user.id}`, 20, 60 * 60_000)
    const prompt = z.string().trim().min(3, 'Describe what you want to schedule.').max(300).parse(request)
    if (taskId) {
      const [owned] = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
        .limit(1)
      if (!owned) return fail('Task not found.')
    }
    const proposal = await proposeSchedule(user.id, prompt, { taskId: taskId ?? null })
    return ok(proposal)
  })
}

export async function acceptScheduleAction(
  blocks: { title: string; start: string; end: string; taskId?: string | null }[],
) {
  return withUser(async (user) => {
    const parsed = z
      .array(
        z.object({
          title: z.string().min(1).max(160),
          start: z.string().datetime({ offset: true }),
          end: z.string().datetime({ offset: true }),
          taskId: z.string().nullable().optional(),
        }),
      )
      .min(1)
      .max(20)
      .parse(blocks)

    const now = Date.now()
    for (const block of parsed) {
      const start = new Date(block.start).getTime()
      const end = new Date(block.end).getTime()
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        return fail('Each proposed block needs a valid start and end time.')
      }
      if (end - start > 12 * 3_600_000 || start < now - 86_400_000 || start > now + 365 * 86_400_000) {
        return fail('Proposed blocks must be within the next year and no longer than 12 hours.')
      }
    }

    const created = []
    for (const block of parsed) {
      const event = await createEvent(user.id, {
        title: block.title,
        description: null,
        location: null,
        startAt: new Date(block.start),
        endAt: new Date(block.end),
        allDay: false,
        color: '#8B5CF6',
        category: 'focus',
        recurrenceRule: null,
        reminderMinutes: 10,
        taskId: block.taskId ?? null,
      })
      created.push(event)
    }
    await logActivity({
      userId: user.id,
      entityType: 'event',
      action: 'schedule_accepted',
      summary: `Added ${created.length} focus block${created.length === 1 ? '' : 's'} to the calendar (approved by user)`,
    })
    revalidatePath('/calendar')
    revalidatePath('/overview')
    return ok({ count: created.length })
  })
}

export async function noteAiAction(noteId: string, action: NoteAction) {
  return withUser(async (user) => {
    rateLimit(`ai:note:${user.id}`, AI_LIMIT.limit, AI_LIMIT.windowMs)
    const [note] = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1)
    if (!note) return fail('Note not found.')
    if (!note.plainText.trim()) return fail('This note is empty — add some content first.')
    const result = await runNoteAi(user.id, { title: note.title, text: note.plainText, action })
    return ok(result)
  })
}

export async function applyNoteAiAction(noteId: string, content: string, mode: 'replace' | 'append') {
  return withUser(async (user) => {
    const [note] = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1)
    if (!note) return fail('Note not found.')
    const text = z.string().min(1).max(200_000).parse(content)
    const writeMode = z.enum(['replace', 'append']).parse(mode)
    const existingText = note.plainText
    const nextText = writeMode === 'replace' ? text : `${existingText}\n\n${text}`
    const nextContent = JSON.stringify({
      type: 'doc',
      content: nextText.split('\n').filter(Boolean).map((line) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: line }],
      })),
    })
    await db
      .update(notes)
      .set({ content: nextContent, plainText: nextText, updatedAt: new Date() })
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
    revalidatePath(`/notes/${noteId}`)
    revalidatePath('/notes')
    return ok()
  })
}

export async function createTasksFromNoteAction(noteId: string, items: string[]) {
  return withUser(async (user) => {
    const parsed = z.array(z.string().min(1).max(200)).min(1).max(20).parse(items)
    const [note] = await db
      .select({ title: notes.title })
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1)
    if (!note) return fail('Note not found.')
    for (const item of parsed) {
      await createTask(user.id, {
        title: item,
        description: `Extracted from note “${note.title}”`,
        status: 'TODO',
        priority: 'MEDIUM',
        projectId: null,
        category: null,
        tags: [],
        dueDate: null,
        startDate: null,
        estimatedMinutes: null,
        recurrenceRule: null,
      })
    }
    revalidatePath('/tasks')
    revalidatePath(`/notes/${noteId}`)
    return ok({ count: parsed.length })
  })
}

export async function goalStepsAction(goalId: string) {
  return withUser(async (user) => {
    rateLimit(`ai:goal:${user.id}`, AI_LIMIT.limit, AI_LIMIT.windowMs)
    const [goal] = await db
      .select()
      .from(goals)
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id)))
      .limit(1)
    if (!goal) return fail('Goal not found.')
    const result = await generateGoalSteps(user.id, goal.title, goal.targetDate)
    return ok(result)
  })
}

export async function acceptGoalStepsAction(goalId: string, steps: { title: string; targetDate: string | null }[]) {
  return withUser(async (user) => {
    const parsed = z
      .array(
        z.object({
          title: z.string().min(1).max(160),
          targetDate: z
            .string()
            .datetime({ offset: true })
            .nullable()
            .refine((value) => !value || new Date(value).getTime() <= Date.now() + 50 * 365 * 86_400_000, {
              message: 'Milestone dates must be within 50 years.',
            }),
        }),
      )
      .min(1)
      .max(8)
      .parse(steps)
    const [goal] = await db
      .select({ id: goals.id })
      .from(goals)
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id)))
      .limit(1)
    if (!goal) return fail('Goal not found.')
    await db.insert(goalMilestones).values(
      parsed.map((step, index) => ({
        goalId,
        title: step.title,
        targetDate: step.targetDate ? new Date(step.targetDate) : null,
        position: Date.now() + index,
      })),
    )
    revalidatePath('/goals')
    return ok({ count: parsed.length })
  })
}

export async function aiConfiguredAction() {
  return ok({ configured: isAiConfigured() })
}

