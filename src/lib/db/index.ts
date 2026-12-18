import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

export type Database = NodePgDatabase<typeof schema>

declare global {
  // eslint-disable-next-line no-var
  var __nexusPool: Pool | undefined
  // eslint-disable-next-line no-var
  var __nexusDb: Database | undefined
}

function createPool() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured. Copy .env.example to .env and run `npm run db:setup`.')
  }
  const pool = new Pool({
    connectionString,
    // The embedded development database speaks the Postgres protocol through a
    // single-connection socket bridge, so serialise queries with a pool of one.
    // Production PostgreSQL should raise this (e.g. DATABASE_POOL_MAX=10).
    max: Number(process.env.DATABASE_POOL_MAX ?? 1),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  })
  // Never let an idle-client error crash the server.
  pool.on('error', (error) => {
    console.error('[db] idle client error:', error.message)
  })
  return pool
}

export function getPool(): Pool {
  if (!global.__nexusPool) global.__nexusPool = createPool()
  return global.__nexusPool
}

export function getDb(): Database {
  if (!global.__nexusDb) {
    global.__nexusDb = drizzle(getPool(), { schema })
  }
  return global.__nexusDb
}

/** Convenience proxy so callers can `import { db }` and still get a lazily created pool. */
export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const instance = getDb() as unknown as Record<PropertyKey, unknown>
    const value = instance[prop]
    return typeof value === 'function' ? value.bind(instance) : value
  },
})

export { schema }
export * from './schema'
