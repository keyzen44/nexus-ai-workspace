/**
 * Applies migrations to a real PostgreSQL server using DATABASE_URL.
 * Run before starting the production server: `npm run db:migrate`.
 */
import 'dotenv/config'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required')
  const pool = new Pool({ connectionString: url, max: 2 })
  const db = drizzle(pool)
  await migrate(db, { migrationsFolder: './drizzle' })
  await pool.end()
  console.log('[db:migrate] migrations applied')
}

main().catch((error) => {
  console.error('[db:migrate] failed:', error)
  process.exit(1)
})
