import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { calendarEvents, tasks, type CalendarEvent } from '@/lib/db/schema'
import { AppError, NotFoundError } from '@/lib/env'
import type { z } from 'zod'
import type { eventInputSchema } from '@/lib/validation/workspace'
import { logActivity } from './activity'

export type EventInput = z.infer<typeof eventInputSchema>

export async function listEvents(userId: string, start: Date, end: Date) {
  return db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.userId, userId),
        lte(calendarEvents.startAt, end),
        gte(calendarEvents.endAt, start),
      ),
    )
    .orderBy(asc(calendarEvents.startAt))
}

export async function getEvent(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, userId)))
    .limit(1)
  if (!row) throw new NotFoundError('Event not found.')
  return row
}

/** Detects overlapping events for a user, excluding the event being edited. */
export function detectConflicts(
  candidate: Pick<CalendarEvent, 'startAt' | 'endAt' | 'allDay'>,
  existing: Pick<CalendarEvent, 'id' | 'title' | 'startAt' | 'endAt'>[],
  ignoreId?: string,
) {
  const start = new Date(candidate.startAt).getTime()
  const end = new Date(candidate.endAt).getTime()
  return existing
    .filter((event) => event.id !== ignoreId)
    .filter((event) => {
      const eventStart = new Date(event.startAt).getTime()
      const eventEnd = new Date(event.endAt).getTime()
      return start < eventEnd && end > eventStart
    })
    .map((event) => ({ id: event.id, title: event.title, startAt: event.startAt, endAt: event.endAt }))
}

/** An event may only reference a task owned by the same user. */
async function assertTaskOwnership(userId: string, taskId: string | null | undefined) {
  if (!taskId) return
  const [row] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
    .limit(1)
  if (!row) throw new NotFoundError('Linked task not found.')
}

function assertValidRange(startAt: Date, endAt: Date) {
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    throw new AppError('Enter a valid start and end time.', { code: 'INVALID_INPUT', status: 400 })
  }
  if (endAt.getTime() <= startAt.getTime()) {
    throw new AppError('The end time must be after the start time.', { code: 'INVALID_INPUT', status: 400 })
  }
}

export async function createEvent(userId: string, input: EventInput) {
  await assertTaskOwnership(userId, input.taskId)
  assertValidRange(input.startAt!, input.endAt!)
  const [row] = await db
    .insert(calendarEvents)
    .values({
      userId,
      taskId: input.taskId,
      title: input.title,
      description: input.description,
      location: input.location,
      startAt: input.startAt!,
      endAt: input.endAt!,
      allDay: input.allDay,
      color: input.color,
      category: input.category,
      recurrenceRule: input.recurrenceRule,
      reminderMinutes: input.reminderMinutes,
    })
    .returning()
  await logActivity({
    userId,
    entityType: 'event',
    entityId: row.id,
    action: 'created',
    summary: `Scheduled “${row.title}”`,
  })
  return row
}

export async function updateEvent(userId: string, id: string, input: Partial<EventInput>) {
  const existing = await getEvent(userId, id)
  if (input.taskId !== undefined) await assertTaskOwnership(userId, input.taskId)
  assertValidRange(input.startAt ?? existing.startAt, input.endAt ?? existing.endAt)
  const [row] = await db
    .update(calendarEvents)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.startAt ? { startAt: input.startAt } : {}),
      ...(input.endAt ? { endAt: input.endAt } : {}),
      ...(input.allDay !== undefined ? { allDay: input.allDay } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.recurrenceRule !== undefined ? { recurrenceRule: input.recurrenceRule } : {}),
      ...(input.reminderMinutes !== undefined ? { reminderMinutes: input.reminderMinutes } : {}),
      ...(input.taskId !== undefined ? { taskId: input.taskId } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, userId)))
    .returning()
  return row
}

export async function deleteEvent(userId: string, id: string) {
  const [row] = await db
    .delete(calendarEvents)
    .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Event not found.')
  await logActivity({
    userId,
    entityType: 'event',
    entityId: id,
    action: 'deleted',
    summary: `Deleted event “${row.title}”`,
  })
}

/**
 * Finds free working-hour slots for a given day range.
 * Used by Smart Scheduling (AI proposes, the user approves, then we save).
 */
export function findFreeSlots(
  busy: { startAt: Date; endAt: Date }[],
  rangeStart: Date,
  rangeEnd: Date,
  options: { dayStartHour?: number; dayEndHour?: number; minMinutes?: number; maxPerDay?: number } = {},
) {
  const dayStartHour = options.dayStartHour ?? 9
  const dayEndHour = options.dayEndHour ?? 18
  const minMinutes = options.minMinutes ?? 30
  const maxPerDay = options.maxPerDay ?? 4
  const slots: { start: Date; end: Date; minutes: number }[] = []

  const cursor = new Date(rangeStart)
  cursor.setHours(0, 0, 0, 0)

  while (cursor < rangeEnd) {
    const windowStart = new Date(cursor)
    windowStart.setHours(dayStartHour, 0, 0, 0)
    const windowEnd = new Date(cursor)
    windowEnd.setHours(dayEndHour, 0, 0, 0)

    const dayBusy = busy
      .filter((event) => new Date(event.startAt) < windowEnd && new Date(event.endAt) > windowStart)
      .map((event) => ({
        start: new Date(Math.max(new Date(event.startAt).getTime(), windowStart.getTime())),
        end: new Date(Math.min(new Date(event.endAt).getTime(), windowEnd.getTime())),
      }))
      .sort((a, b) => a.start.getTime() - b.start.getTime())

    let pointer = windowStart
    let created = 0
    for (const block of dayBusy) {
      if (block.start.getTime() - pointer.getTime() >= minMinutes * 60_000) {
        slots.push({ start: new Date(pointer), end: new Date(block.start), minutes: (block.start.getTime() - pointer.getTime()) / 60_000 })
        created += 1
        if (created >= maxPerDay) break
      }
      if (block.end > pointer) pointer = block.end
    }
    if (created < maxPerDay && windowEnd.getTime() - pointer.getTime() >= minMinutes * 60_000) {
      slots.push({ start: new Date(pointer), end: new Date(windowEnd), minutes: (windowEnd.getTime() - pointer.getTime()) / 60_000 })
    }

    cursor.setDate(cursor.getDate() + 1)
  }

  return slots
}
