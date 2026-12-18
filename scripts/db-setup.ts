/**
 * Prepares the local embedded PostgreSQL database:
 *   1. applies every SQL migration in ./drizzle
 *   2. seeds the demo workspace
 *
 * Production uses the same migration files via scripts/migrate-prod.ts against
 * a real PostgreSQL server.
 */
import 'dotenv/config'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/lib/db/schema'
import { seedDemoData, type SeedDatabase } from './seed'

const dataDir = process.env.PGLITE_DATA_DIR || '.pgdata'

async function main() {
  console.log(`[db:setup] opening embedded PostgreSQL at ${dataDir}`)
  const client = await PGlite.create(dataDir)
  const db = drizzle(client, { schema })

  console.log('[db:setup] applying migrations from ./drizzle')
  await migrate(db, { migrationsFolder: './drizzle' })

  const withSeed = !process.argv.includes('--no-seed')
  if (withSeed) {
    console.log('[db:setup] seeding demo workspace')
    const result = await seedDemoData(db as unknown as SeedDatabase)
    console.log(
      `[db:setup] demo user ready → ${result.email} / ${result.password} (${result.counts.tasks} tasks, ${result.counts.projects} projects, ${result.counts.notes} notes, ${result.counts.goals} goals)`,
    )
  }

  await client.close()
  console.log('[db:setup] done')
}

main().catch((error) => {
  console.error('[db:setup] failed:', error)
  process.exit(1)
})
