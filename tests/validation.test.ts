import { describe, expect, it } from 'vitest'
import { automationInputSchema, bulkTaskSchema, eventInputSchema, noteInputSchema, settingsSchema, taskInputSchema } from '@/lib/validation/workspace'
import { rateLimit, resetRateLimits } from '@/lib/rate-limit'

describe('input validation', () => {
  it('rejects empty task titles and over-long titles', () => {
    expect(taskInputSchema.safeParse({ title: '  ' }).success).toBe(false)
    expect(taskInputSchema.safeParse({ title: 'x'.repeat(201) }).success).toBe(false)
  })

  it('rejects invalid enums instead of coercing them', () => {
    expect(taskInputSchema.safeParse({ title: 'ok', priority: 'SUPER' }).success).toBe(false)
    expect(taskInputSchema.safeParse({ title: 'ok', status: 'DONE' }).success).toBe(false)
  })

  it('strips unknown fields and enforces tag limits', () => {
    const parsed = taskInputSchema.parse({ title: 'Tagged', tags: ['a', 'b'], userId: 'evil' })
    expect((parsed as Record<string, unknown>).userId).toBeUndefined()
    expect(taskInputSchema.safeParse({ title: 'Too many', tags: Array.from({ length: 13 }, (_, index) => `t${index}`) }).success).toBe(false)
  })

  it('validates automation rules and bulk actions', () => {
    expect(automationInputSchema.safeParse({ name: 'Rule', trigger: 'TASK_OVERDUE', action: 'CREATE_NOTIFICATION' }).success).toBe(true)
    expect(automationInputSchema.safeParse({ name: 'Rule', trigger: 'WHENEVER', action: 'CREATE_NOTIFICATION' }).success).toBe(false)
    expect(bulkTaskSchema.safeParse({ ids: [], action: 'complete' }).success).toBe(false)
  })

  it('rejects invalid settings and event ranges', () => {
    expect(settingsSchema.safeParse({ theme: 'neon' }).success).toBe(false)
    expect(settingsSchema.safeParse({ accent: 'emerald', theme: 'light' }).success).toBe(true)
    expect(eventInputSchema.safeParse({ title: 'x', startAt: new Date(), endAt: new Date(Date.now() - 1000) }).success).toBe(false)
    expect(noteInputSchema.parse({}).title).toBe('Untitled note')
  })
})

describe('rate limiting', () => {
  it('allows requests up to the limit then throws', () => {
    resetRateLimits()
    expect(() => {
      for (let index = 0; index < 3; index += 1) rateLimit('test-key', 3, 60_000)
    }).not.toThrow()
    expect(() => rateLimit('test-key', 3, 60_000)).toThrow(/too many/i)
    expect(() => rateLimit('other-key', 3, 60_000)).not.toThrow()
  })
})
