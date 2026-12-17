/** Seeds an existing database (used with `npm run db:seed`). */
import 'dotenv/config'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from '../src/lib/db/schema'
import { seedDemoData, type SeedDatabase } from './seed'

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 })
const db = drizzle(pool, { schema })

seedDemoData(db as unknown as SeedDatabase)
  .then((result) => {
    console.log(`[seed] demo user ready → ${result.email} / ${result.password}`)
    return pool.end()
  })
  .catch(async (error) => {
    console.error('[seed] failed:', error)
    await pool.end()
    process.exit(1)
  })
