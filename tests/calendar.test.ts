import { beforeEach, describe, expect, it } from 'vitest'
import { createEvent, deleteEvent, detectConflicts, findFreeSlots, listEvents, updateEvent } from '@/lib/services/events'
import { eventInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

const at = (day: number, hour: number, minute = 0) => new Date(2026, 2, day, hour, minute, 0, 0)

describe('calendar events and conflicts', () => {
  let userId: string
  let otherId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
    otherId = (await createTestUser()).id
  })

  it('creates events and lists them inside a range only', async () => {
    await createEvent(userId, eventInputSchema.parse({ title: 'Standup', startAt: at(2, 9), endAt: at(2, 9, 15) }))
    await createEvent(userId, eventInputSchema.parse({ title: 'Far away', startAt: at(20, 9), endAt: at(20, 10) }))

    const range = await listEvents(userId, at(2, 0), at(2, 23))
    expect(range.map((event) => event.title)).toEqual(['Standup'])
    expect(await listEvents(otherId, at(2, 0), at(2, 23))).toHaveLength(0)
  })

  it('detects overlapping events but allows back-to-back slots', async () => {
    const existing = [
      { id: 'a', title: 'Design review', startAt: at(3, 10), endAt: at(3, 11) },
      { id: 'b', title: 'Lunch', startAt: at(3, 12), endAt: at(3, 13) },
    ]
    expect(detectConflicts({ startAt: at(3, 10, 30), endAt: at(3, 11, 30), allDay: false }, existing)).toHaveLength(1)
    expect(detectConflicts({ startAt: at(3, 11), endAt: at(3, 12), allDay: false }, existing)).toHaveLength(0)
    expect(detectConflicts({ startAt: at(3, 9), endAt: at(3, 14), allDay: false }, existing)).toHaveLength(2)
    expect(detectConflicts({ startAt: at(3, 10), endAt: at(3, 11), allDay: false }, existing, 'a')).toHaveLength(0)
  })

  it('validates that the end is after the start', () => {
    const result = eventInputSchema.safeParse({ title: 'Bad', startAt: at(4, 12), endAt: at(4, 11) })
    expect(result.success).toBe(false)
  })

  it('enforces ownership on update and delete', async () => {
    const event = await createEvent(userId, eventInputSchema.parse({ title: 'Private', startAt: at(5, 9), endAt: at(5, 10) }))
    await expect(updateEvent(otherId, event.id, { title: 'Hijack' })).rejects.toThrow(/not found/i)
    await expect(deleteEvent(otherId, event.id)).rejects.toThrow(/not found/i)
    const moved = await updateEvent(userId, event.id, { startAt: at(5, 15), endAt: at(5, 16) })
    expect(moved.startAt.getHours()).toBe(15)
  })

  it('finds free slots around existing events', () => {
    const slots = findFreeSlots(
      [{ startAt: at(6, 10), endAt: at(6, 11) }],
      at(6, 0),
      at(7, 0),
      { dayStartHour: 9, dayEndHour: 12, minMinutes: 30, maxPerDay: 4 },
    )
    expect(slots.length).toBeGreaterThanOrEqual(2)
    expect(slots[0].start.getHours()).toBe(9)
    expect(slots[0].end.getHours()).toBe(10)
    expect(slots.some((slot) => slot.start.getHours() === 11)).toBe(true)
    expect(slots.every((slot) => slot.minutes >= 30)).toBe(true)
  })
})
