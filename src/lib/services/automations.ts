import { and, asc, desc, eq, gte, isNotNull, lt, lte, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  automationExecutions,
  automations,
  calendarEvents,
  goals,
  projects,
  tasks,
  userSettings,
  type Automation,
} from '@/lib/db/schema'
import { logActivity } from './activity'
import { createNotification } from './notifications'
import { recomputeProjectProgress } from './tasks'

type TriggerConfig = { hoursBefore?: number; daysBefore?: number }
type ActionConfig = {
  title?: string
  body?: string
  status?: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED'
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  dueInDays?: number
  message?: string
}

export type Candidate = { entityId: string; label: string; dedupeKey: string; payload?: Record<string, unknown> }

export type RunSummary = {
  automations: number
  executed: number
  failed: number
  skipped: number
  details: { automation: string; message: string; status: 'SUCCESS' | 'FAILED' | 'SKIPPED' }[]
}

const HOUR = 3_600_000
const DAY = 86_400_000

/** Collect the concrete entities an automation should fire for right now. */
async function collectCandidates(userId: string, automation: Automation, now: Date): Promise<Candidate[]> {
  const config = (automation.triggerConfig ?? {}) as TriggerConfig
  const dayStamp = now.toISOString().slice(0, 10)

  switch (automation.trigger) {
    case 'TASK_OVERDUE': {
      const rows = await db
        .select({ id: tasks.id, title: tasks.title })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED'), lt(tasks.dueDate, now)))
        .limit(50)
      return rows.map((row) => ({
        entityId: row.id,
        label: row.title,
        dedupeKey: `task:${row.id}:overdue:${dayStamp}`,
      }))
    }
    case 'TASK_DUE_SOON': {
      const hours = config.hoursBefore ?? 24
      const rows = await db
        .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            ne(tasks.status, 'COMPLETED'),
            gte(tasks.dueDate, now),
            lte(tasks.dueDate, new Date(now.getTime() + hours * HOUR)),
          ),
        )
        .limit(50)
      return rows.map((row) => ({
        entityId: row.id,
        label: row.title,
        dedupeKey: `task:${row.id}:duesoon:${dayStamp}`,
      }))
    }
    case 'RECURRING_TASK_DUE': {
      const rows = await db
        .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            isNotNull(tasks.recurrenceRule),
            lte(tasks.dueDate, now),
            ne(tasks.status, 'COMPLETED'),
          ),
        )
        .limit(25)
      return rows.map((row) => ({
        entityId: row.id,
        label: row.title,
        dedupeKey: `task:${row.id}:recur:${row.dueDate?.toISOString().slice(0, 10) ?? dayStamp}`,
        payload: { dueDate: row.dueDate?.toISOString() ?? null },
      }))
    }
    case 'GOAL_DEADLINE_SOON': {
      const days = config.daysBefore ?? 7
      const rows = await db
        .select({ id: goals.id, title: goals.title })
        .from(goals)
        .where(
          and(
            eq(goals.userId, userId),
            eq(goals.status, 'ACTIVE'),
            gte(goals.targetDate, now),
            lte(goals.targetDate, new Date(now.getTime() + days * DAY)),
          ),
        )
        .limit(25)
      return rows.map((row) => ({
        entityId: row.id,
        label: row.title,
        dedupeKey: `goal:${row.id}:deadline:${dayStamp}`,
      }))
    }
    case 'EVENT_STARTING_SOON': {
      const hours = config.hoursBefore ?? 2
      const rows = await db
        .select({ id: calendarEvents.id, title: calendarEvents.title })
        .from(calendarEvents)
        .where(
          and(
            eq(calendarEvents.userId, userId),
            gte(calendarEvents.startAt, now),
            lte(calendarEvents.startAt, new Date(now.getTime() + hours * HOUR)),
          ),
        )
        .limit(25)
      return rows.map((row) => ({
        entityId: row.id,
        label: row.title,
        dedupeKey: `event:${row.id}:starting:${dayStamp}`,
      }))
    }
    default:
      return []
  }
}

function shiftDate(date: Date, rule: string) {
  const next = new Date(date)
  if (rule === 'DAILY') next.setDate(next.getDate() + 1)
  else if (rule === 'WEEKLY') next.setDate(next.getDate() + 7)
  else if (rule === 'MONTHLY') next.setMonth(next.getMonth() + 1)
  else next.setDate(next.getDate() + 1)
  return next
}

async function executeAction(
  userId: string,
  automation: Automation,
  candidate: Candidate,
): Promise<string> {
  const config = (automation.actionConfig ?? {}) as ActionConfig
  const settings = (await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1))[0]
  const notificationsAllowed = settings?.notificationsEnabled !== false && settings?.notifyAutomations !== false
  const triggerAllowed =
    automation.trigger === 'TASK_OVERDUE'
      ? settings?.notifyOverdue !== false
      : automation.trigger === 'TASK_DUE_SOON' || automation.trigger === 'GOAL_DEADLINE_SOON'
        ? settings?.notifyDueSoon !== false
        : true

  switch (automation.action) {
    case 'CREATE_NOTIFICATION': {
      if (!notificationsAllowed) return 'Notification skipped: notifications are disabled in settings.'
      if (!triggerAllowed) return 'Notification skipped: this reminder type is disabled in settings.'
      await createNotification({
        userId,
        type: 'AUTOMATION',
        title: config.title ? config.title.replace('{entity}', candidate.label) : candidate.label,
        body: config.body ?? config.message ?? `Automation “${automation.name}” ran for ${candidate.label}.`,
        link: automation.trigger.startsWith('TASK') ? '/tasks' : automation.trigger.startsWith('GOAL') ? '/goals' : '/calendar',
      })
      return `Notification created for “${candidate.label}”.`
    }
    case 'UPDATE_TASK_STATUS': {
      const [row] = await db
        .update(tasks)
        .set({ status: config.status ?? 'TODO', completedAt: config.status === 'COMPLETED' ? new Date() : null, updatedAt: new Date() })
        .where(and(eq(tasks.id, candidate.entityId), eq(tasks.userId, userId)))
        .returning({ id: tasks.id, title: tasks.title, projectId: tasks.projectId })
      if (!row) return 'Task no longer exists; nothing to update.'
      if (row.projectId) await recomputeProjectProgress(userId, row.projectId)
      return `Set “${row.title}” to ${(config.status ?? 'TODO').replace('_', ' ')}.`
    }
    case 'CREATE_TASK': {
      const dueDate = config.dueInDays !== undefined ? new Date(Date.now() + config.dueInDays * DAY) : null
      const [row] = await db
        .insert(tasks)
        .values({
          userId,
          title: config.title?.replace('{entity}', candidate.label) ?? `Follow up: ${candidate.label}`,
          description: config.body ?? null,
          priority: config.priority ?? 'MEDIUM',
          status: 'TODO',
          dueDate,
          position: Date.now(),
        })
        .returning({ id: tasks.id, title: tasks.title })
      return `Created follow-up task “${row.title}”.`
    }
    case 'COMPLETE_PROJECT': {
      const [row] = await db
        .update(projects)
        .set({ status: 'COMPLETED', progress: 100, updatedAt: new Date() })
        .where(and(eq(projects.id, candidate.entityId), eq(projects.userId, userId)))
        .returning({ name: projects.name })
      return row ? `Marked project “${row.name}” complete.` : 'Project not found; nothing to update.'
    }
    case 'CREATE_NEXT_RECURRENCE': {
      const [current] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, candidate.entityId), eq(tasks.userId, userId)))
        .limit(1)
      if (!current || !current.recurrenceRule) return 'Task is not recurring.'
      const base = current.dueDate ?? new Date()
      const nextDue = shiftDate(base, current.recurrenceRule)
      await db
        .update(tasks)
        .set({ status: 'COMPLETED', completedAt: new Date(), updatedAt: new Date() })
        .where(eq(tasks.id, current.id))
      const [created] = await db
        .insert(tasks)
        .values({
          userId,
          projectId: current.projectId,
          title: current.title,
          description: current.description,
          status: 'TODO',
          priority: current.priority,
          category: current.category,
          tags: current.tags,
          dueDate: nextDue,
          estimatedMinutes: current.estimatedMinutes,
          recurrenceRule: current.recurrenceRule,
          recurrenceParent: current.recurrenceParent ?? current.id,
          position: Date.now(),
        })
        .returning({ id: tasks.id })
      return `Rolled recurring task forward to ${nextDue.toISOString().slice(0, 10)} (new instance ${created.id.slice(0, 8)}).`
    }
    default:
      return 'No action configured.'
  }
}

/**
 * Executes every enabled automation for a user. Exactly-once semantics are
 * enforced by the unique (automationId, dedupeKey) index on executions: the
 * runner "claims" a dedupe key before performing the action, so concurrent
 * runs (cron + page load) can never duplicate side effects.
 */
export async function runAutomationsForUser(userId: string, triggerFilter?: Automation['trigger']): Promise<RunSummary> {
  const now = new Date()
  const rules = await db
    .select()
    .from(automations)
    .where(and(eq(automations.userId, userId), eq(automations.enabled, true)))
    .orderBy(asc(automations.createdAt))
    .limit(50)

  const summary: RunSummary = { automations: rules.length, executed: 0, failed: 0, skipped: 0, details: [] }
  if (rules.length === 0) return summary

  const claimedKeys = new Set<string>()

  for (const rule of rules) {
    if (triggerFilter && rule.trigger !== triggerFilter) continue
    let candidates: Candidate[] = []
    try {
      candidates = await collectCandidates(userId, rule, now)
    } catch (error) {
      summary.details.push({
        automation: rule.name,
        message: `Could not evaluate trigger: ${error instanceof Error ? error.message : 'unknown error'}`,
        status: 'FAILED',
      })
      summary.failed += 1
      continue
    }

    for (const candidate of candidates) {
      if (claimedKeys.has(candidate.dedupeKey)) {
        summary.skipped += 1
        continue
      }
      claimedKeys.add(candidate.dedupeKey)

      const claimed = await db
        .insert(automationExecutions)
        .values({
          automationId: rule.id,
          dedupeKey: candidate.dedupeKey,
          status: 'SKIPPED',
          message: 'Running…',
        })
        .onConflictDoNothing()
        .returning({ id: automationExecutions.id })

      if (claimed.length === 0) {
        summary.skipped += 1
        continue
      }

      try {
        const message = await executeAction(userId, rule, candidate)
        await db
          .update(automationExecutions)
          .set({ status: 'SUCCESS', message, finishedAt: new Date() })
          .where(eq(automationExecutions.id, claimed[0].id))
        summary.executed += 1
        summary.details.push({ automation: rule.name, message, status: 'SUCCESS' })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown automation error'
        await db
          .update(automationExecutions)
          .set({ status: 'FAILED', message, finishedAt: new Date() })
          .where(eq(automationExecutions.id, claimed[0].id))
        summary.failed += 1
        summary.details.push({ automation: rule.name, message, status: 'FAILED' })
      }
    }

    await db.update(automations).set({ lastRunAt: new Date() }).where(eq(automations.id, rule.id))
  }

  if (summary.executed > 0) {
    await logActivity({
      userId,
      entityType: 'automation',
      action: 'executed',
      summary: `${summary.executed} automation action${summary.executed === 1 ? '' : 's'} executed`,
      metadata: { details: summary.details.slice(0, 10) },
    })
  }

  return summary
}

/** Fired immediately after a domain event (e.g. a task was completed). */
export async function fireEventTrigger(
  userId: string,
  trigger: 'TASK_COMPLETED' | 'PROJECT_COMPLETED',
  entityId: string,
) {
  const rules = await db
    .select()
    .from(automations)
    .where(
      and(eq(automations.userId, userId), eq(automations.enabled, true), eq(automations.trigger, trigger)),
    )
  if (rules.length === 0) return

  const candidate: Candidate = {
    entityId,
    label: trigger === 'TASK_COMPLETED' ? 'a completed task' : 'a completed project',
    dedupeKey: `${trigger.toLowerCase()}:${entityId}`,
  }

  for (const rule of rules) {
    const claimed = await db
      .insert(automationExecutions)
      .values({ automationId: rule.id, dedupeKey: candidate.dedupeKey, status: 'SKIPPED', message: 'Running…' })
      .onConflictDoNothing()
      .returning({ id: automationExecutions.id })
    if (claimed.length === 0) continue
    try {
      const message = await executeAction(userId, rule, candidate)
      await db
        .update(automationExecutions)
        .set({ status: 'SUCCESS', message, finishedAt: new Date() })
        .where(eq(automationExecutions.id, claimed[0].id))
    } catch (error) {
      await db
        .update(automationExecutions)
        .set({
          status: 'FAILED',
          message: error instanceof Error ? error.message : 'Unknown error',
          finishedAt: new Date(),
        })
        .where(eq(automationExecutions.id, claimed[0].id))
    }
  }
}

export async function listAutomations(userId: string) {
  const rows = await db
    .select({
      automation: automations,
      runCount: sql<number>`count(${automationExecutions.id})::int`,
      failureCount: sql<number>`count(${automationExecutions.id}) filter (where ${automationExecutions.status} = 'FAILED')::int`,
    })
    .from(automations)
    .leftJoin(automationExecutions, eq(automationExecutions.automationId, automations.id))
    .where(eq(automations.userId, userId))
    .groupBy(automations.id)
    .orderBy(desc(automations.createdAt))
  return rows.map((row) => ({ ...row.automation, runCount: row.runCount, failureCount: row.failureCount }))
}

export async function listExecutions(userId: string, limit = 25) {
  return db
    .select({
      id: automationExecutions.id,
      status: automationExecutions.status,
      message: automationExecutions.message,
      startedAt: automationExecutions.startedAt,
      automationName: automations.name,
    })
    .from(automationExecutions)
    .innerJoin(automations, eq(automations.id, automationExecutions.automationId))
    .where(eq(automations.userId, userId))
    .orderBy(desc(automationExecutions.startedAt))
    .limit(limit)
}

export const DEFAULT_AUTOMATIONS = [
  {
    name: 'Overdue task alert',
    description: 'Creates a notification whenever a task passes its due date.',
    trigger: 'TASK_OVERDUE' as const,
    triggerConfig: {},
    action: 'CREATE_NOTIFICATION' as const,
    actionConfig: { title: 'Task overdue', body: 'A task in your workspace is past its due date. Reschedule it or mark it complete.' },
  },
  {
    name: 'Deadline heads-up',
    description: 'Notifies you 24 hours before a task is due.',
    trigger: 'TASK_DUE_SOON' as const,
    triggerConfig: { hoursBefore: 24 },
    action: 'CREATE_NOTIFICATION' as const,
    actionConfig: { title: 'Deadline approaching', body: 'A task is due within 24 hours.' },
  },
  {
    name: 'Daily recurring rollover',
    description: 'Recreates the next instance of recurring tasks when they come due.',
    trigger: 'RECURRING_TASK_DUE' as const,
    triggerConfig: {},
    action: 'CREATE_NEXT_RECURRENCE' as const,
    actionConfig: {},
  },
  {
    name: 'Event reminder',
    description: 'Reminds you two hours before a calendar event starts.',
    trigger: 'EVENT_STARTING_SOON' as const,
    triggerConfig: { hoursBefore: 2 },
    action: 'CREATE_NOTIFICATION' as const,
    actionConfig: { title: 'Event soon', body: 'A scheduled event starts in under two hours.' },
  },
]

export async function ensureDefaultAutomations(userId: string) {
  const [row] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(automations)
    .where(eq(automations.userId, userId))
  if ((row?.value ?? 0) > 0) return
  await db.insert(automations).values(
    DEFAULT_AUTOMATIONS.map((automation) => ({
      userId,
      name: automation.name,
      description: automation.description,
      trigger: automation.trigger,
      triggerConfig: automation.triggerConfig,
      action: automation.action,
      actionConfig: automation.actionConfig,
      enabled: true,
    })),
  )
}
