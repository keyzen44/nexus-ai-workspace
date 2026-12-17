import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { and, eq, gt, lt } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '@/lib/db'
import { sessions, users, userSettings } from '@/lib/db/schema'

export const SESSION_COOKIE = 'nexus_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30 // 30 days

export type SessionUser = {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  emailVerified: Date | null
  createdAt: Date
  isDemo: boolean
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function createSession(userId: string, meta: { userAgent?: string | null; ip?: string | null } = {}) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)

  // Opportunistic hygiene: drop this user's expired sessions so the table does
  // not grow without bound.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())))

  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    userAgent: meta.userAgent?.slice(0, 255) ?? null,
    ipHash: meta.ip ? hashToken(meta.ip) : null,
  })

  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  })

  return { token, expiresAt }
}

/**
 * Resolves a raw session token to its user. Database-backed and expiry-checked,
 * so revoking a session row (password reset, sign-out everywhere) takes effect
 * immediately. Exported for tests; production callers should use
 * getCurrentUser(), which reads the httpOnly cookie.
 */
export async function findSessionUser(token: string): Promise<SessionUser | null> {
  if (!token) return null
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      emailVerified: users.emailVerified,
      createdAt: users.createdAt,
      isDemo: users.isDemo,
      sessionId: sessions.id,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1)

  const row = rows[0]
  if (!row) return null
  const { sessionId: _sessionId, ...user } = row
  return user
}

/** Validates the session cookie against the database. Cached for the request lifecycle. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  return findSessionUser(token)
})

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) throw new Error('UNAUTHORIZED')
  return user
}

export async function getSettings(userId: string) {
  const existing = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  if (existing[0]) return existing[0]
  // Concurrent server components can both miss the row; let the unique index
  // decide the winner instead of failing one render with a 23505 error.
  const inserted = await db.insert(userSettings).values({ userId }).onConflictDoNothing().returning()
  if (inserted[0]) return inserted[0]
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  return row
}

export async function destroySession() {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)))
  }
  jar.delete(SESSION_COOKIE)
}

/** Invalidate every session for a user (used on password reset / account deletion). */
export async function destroyAllSessions(userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId))
}
