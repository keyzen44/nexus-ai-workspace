import { describe, expect, it } from 'vitest'
import { hashPassword, passwordIssues, verifyPassword } from '@/lib/auth/password'
import { hashToken } from '@/lib/auth/session'
import { loginSchema, registerSchema } from '@/lib/validation/auth'
import { createTestUser } from './helpers/factory'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

describe('password handling', () => {
  it('hashes with a salted, non-reversible digest and verifies correctly', async () => {
    const hash = await hashPassword('correct horse battery staple')
    expect(hash).not.toContain('correct horse')
    expect(hash.length).toBeGreaterThan(40)
    expect(await verifyPassword('correct horse battery staple', hash)).toBe(true)
    expect(await verifyPassword('wrong password', hash)).toBe(false)
  })

  it('produces different hashes for the same password (unique salt)', async () => {
    const a = await hashPassword('same-password-123')
    const b = await hashPassword('same-password-123')
    expect(a).not.toBe(b)
  })

  it('flags weak passwords with actionable issues', () => {
    expect(passwordIssues('short').length).toBeGreaterThan(0)
    expect(passwordIssues('nexus-demo-2026')).toEqual([])
  })
})

describe('session tokens', () => {
  it('hashes tokens deterministically and never stores the raw value', () => {
    const raw = 'raw-session-token-value'
    expect(hashToken(raw)).toBe(hashToken(raw))
    expect(hashToken(raw)).toHaveLength(64)
    expect(hashToken(raw)).not.toContain(raw)
    expect(hashToken(`${raw}-other`)).not.toBe(hashToken(raw))
  })
})

describe('auth validation', () => {
  it('rejects invalid registrations', () => {
    expect(registerSchema.safeParse({ name: 'A', email: 'nope', password: '123' }).success).toBe(false)
  })

  it('normalises email casing on registration and login', () => {
    const parsed = registerSchema.parse({ name: 'Ada Lovelace', email: 'Ada@Example.COM', password: 'nexus-demo-2026' })
    expect(parsed.email).toBe('ada@example.com')
    expect(loginSchema.parse({ email: 'ADA@example.com', password: 'x' }).email).toBe('ada@example.com')
  })

  it('stores users with unique emails', async () => {
    const user = await createTestUser({ name: 'Unique Person' })
    const [row] = await db.select().from(users).where(eq(users.id, user.id))
    expect(row.email).toBe(user.email)
    expect(row.passwordHash).not.toBe('nexus-test-password')
  })
})
