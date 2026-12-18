import { describe, expect, it } from 'vitest'
import { getSettings } from '@/lib/auth/session'
import { createTestUser } from './helpers/factory'

describe('user settings provisioning', () => {
  it('creates exactly one settings row under concurrent first loads', async () => {
    const user = await createTestUser()
    const results = await Promise.all(Array.from({ length: 5 }, () => getSettings(user.id)))
    const ids = new Set(results.map((row) => row?.id))
    expect(ids.size).toBe(1)
    for (const row of results) {
      expect(row?.userId).toBe(user.id)
      expect(row?.theme).toBeTruthy()
    }
  })

  it('returns the stored preferences on later reads', async () => {
    const user = await createTestUser()
    const first = await getSettings(user.id)
    const second = await getSettings(user.id)
    expect(second?.id).toBe(first?.id)
  })
})
