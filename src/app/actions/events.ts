'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, gte, lte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { calendarEvents } from '@/lib/db/schema'
import * as eventService from '@/lib/services/events'
import { eventInputSchema, eventUpdateSchema } from '@/lib/validation/workspace'
import { ok, withUser } from './helpers'

function revalidate() {
  revalidatePath('/calendar')
  revalidatePath('/overview')
}

export async function createEventAction(input: unknown) {
  return withUser(async (user) => {
    const data = eventInputSchema.parse(input)
    const event = await eventService.createEvent(user.id, data)
    revalidate()
    return ok(event)
  })
}

export async function updateEventAction(id: string, input: unknown) {
  return withUser(async (user) => {
    const data = eventUpdateSchema.parse(input)
    const event = await eventService.updateEvent(user.id, id, data)
    revalidate()
    return ok(event)
  })
}

export async function deleteEventAction(id: string) {
  return withUser(async (user) => {
    await eventService.deleteEvent(user.id, id)
    revalidate()
    return ok()
  })
}

export async function checkConflictsAction(startAt: string, endAt: string, ignoreId?: string) {
  return withUser(async (user) => {
    const start = new Date(startAt)
    const end = new Date(endAt)
    const existing = await db
      .select()
      .from(calendarEvents)
      .where(
        and(
          eq(calendarEvents.userId, user.id),
          lte(calendarEvents.startAt, end),
          gte(calendarEvents.endAt, start),
        ),
      )
    const conflicts = eventService.detectConflicts({ startAt: start, endAt: end, allDay: false }, existing, ignoreId)
    return ok({ conflicts })
  })
}

export async function moveEventAction(id: string, startAt: string, endAt: string) {
  return withUser(async (user) => {
    const event = await eventService.updateEvent(user.id, id, {
      startAt: new Date(startAt),
      endAt: new Date(endAt),
    })
    revalidate()
    return ok(event)
  })
}
