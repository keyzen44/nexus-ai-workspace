import { randomBytes } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { verificationTokens } from '@/lib/db/schema'
import { hashToken } from './session'

type Purpose = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET'

const TTL_MS: Record<Purpose, number> = {
  EMAIL_VERIFICATION: 1000 * 60 * 60 * 24,
  PASSWORD_RESET: 1000 * 60 * 60,
}

export async function issueToken(userId: string, purpose: Purpose) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + TTL_MS[purpose])
  await db.insert(verificationTokens).values({
    userId,
    tokenHash: hashToken(token),
    purpose,
    expiresAt,
  })
  return { token, expiresAt }
}

export async function consumeToken(rawToken: string, purpose: Purpose) {
  const rows = await db
    .select()
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.tokenHash, hashToken(rawToken)),
        eq(verificationTokens.purpose, purpose),
        isNull(verificationTokens.usedAt),
      ),
    )
    .limit(1)

  const record = rows[0]
  if (!record || record.expiresAt.getTime() < Date.now()) return null

  await db
    .update(verificationTokens)
    .set({ usedAt: new Date() })
    .where(eq(verificationTokens.id, record.id))

  return record
}
