import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { userSettings, users } from '@/lib/db/schema'
import { hashPassword } from '@/lib/auth/password'

let counter = 0

/** Creates an isolated test user with a known password and default settings. */
export async function createTestUser(overrides: { name?: string; isDemo?: boolean } = {}) {
  counter += 1
  const email = `test-${Date.now()}-${counter}@nexus.test`
  const [user] = await db
    .insert(users)
    .values({
      email,
      name: overrides.name ?? `Test User ${counter}`,
      passwordHash: await hashPassword('nexus-test-password'),
      isDemo: overrides.isDemo ?? false,
      emailVerified: new Date(),
    })
    .returning()
  await db.insert(userSettings).values({ userId: user.id })
  return user
}

export async function getSettingsRow(userId: string) {
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  return row
}
