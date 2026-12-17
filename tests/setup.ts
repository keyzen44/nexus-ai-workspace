import { beforeEach } from 'vitest'

process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:5433/postgres'
process.env.DATABASE_POOL_MAX = '1'
process.env.AUTH_SECRET = 'test-secret-not-used-in-production'
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000'
// Tests must never reach a real AI provider: the deterministic path is asserted.
process.env.AI_API_KEY = ''
process.env.OPENAI_API_KEY = ''

/**
 * Every test starts from an empty database. `users` is the root of the
 * ownership graph, so TRUNCATE ... CASCADE clears every dependent row and
 * guarantees assertions count only the data created by the test at hand.
 */
beforeEach(async () => {
  const { db } = await import('@/lib/db')
  const { sql } = await import('drizzle-orm')
  await db.execute(sql`truncate table "users" cascade`)
})
