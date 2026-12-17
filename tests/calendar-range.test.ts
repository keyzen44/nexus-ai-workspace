import { describe, expect, it } from 'vitest'
import { rangeFor } from '@/components/calendar/calendar-view'

describe('calendar range calculation', () => {
  it('covers the whole month with week padding for Monday-first weeks', () => {
    const anchor = new Date(2026, 11, 17) // Thu 17 Dec 2026
    const { start, end } = rangeFor('month', anchor, 1)
    expect(start.getDay()).toBe(1) // Monday
    expect(end.getDay()).toBe(0) // Sunday
    expect(start.getTime()).toBeLessThanOrEqual(new Date(2026, 11, 1).getTime())
    expect(end.getTime()).toBeGreaterThanOrEqual(new Date(2026, 11, 31, 23, 59).getTime())
    expect(start.toDateString()).toBe(new Date(2026, 10, 30).toDateString())
    expect(end.toDateString()).toBe(new Date(2027, 0, 3).toDateString())
  })

  it('honours Sunday-first weeks without recursing', () => {
    const anchor = new Date(2026, 0, 15)
    const { start, end } = rangeFor('month', anchor, 0)
    expect(start.getDay()).toBe(0)
    expect(end.getDay()).toBe(6)
  })

  it('returns a seven-day window for week view and a single day for day view', () => {
    const anchor = new Date(2026, 5, 10)
    const week = rangeFor('week', anchor, 1)
    expect(week.start.getDay()).toBe(1)
    expect(week.end.getDay()).toBe(0)
    const weekDays = (week.end.getTime() - week.start.getTime()) / 86_400_000
    expect(weekDays).toBeGreaterThan(6)
    expect(weekDays).toBeLessThan(7)

    const day = rangeFor('day', anchor, 1)
    expect(day.start.getHours()).toBe(0)
    expect(Math.round((day.end.getTime() - day.start.getTime()) / 3_600_000)).toBe(24)
  })
})
