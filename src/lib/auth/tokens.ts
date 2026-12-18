import { randomBytes } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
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

/**
 * Atomically marks a token as used and returns it. The UPDATE ... RETURNING is
 * a single statement so two concurrent requests can never both consume the same
 * verification/reset token (no select-then-update race).
 */
export async function consumeToken(rawToken: string, purpose: Purpose) {
  const [record] = await db
    .update(verificationTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(verificationTokens.tokenHash, hashToken(rawToken)),
        eq(verificationTokens.purpose, purpose),
        isNull(verificationTokens.usedAt),
        gt(verificationTokens.expiresAt, new Date()),
      ),
    )
    .returning()

  return record ?? null
}
