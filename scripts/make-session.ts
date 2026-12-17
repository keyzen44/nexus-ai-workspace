/** Dev/testing helper: mint a session cookie for a given email. Not used in production. */
import 'dotenv/config'
import { createHash, randomBytes } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { eq } from 'drizzle-orm'
import { sessions, users } from '../src/lib/db/schema'

async function main() {
  const email = process.argv[2] ?? 'demo@nexus.ai'
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const db = drizzle(pool)
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user) {
    console.error(`no user ${email}`)
    process.exit(1)
  }
  const token = randomBytes(32).toString('base64url')
  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 86_400_000),
  })
  console.log(token)
  await pool.end()
}

main()
