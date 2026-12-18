/**
 * Local development database server.
 *
 * NEXUS targets PostgreSQL. For local development without an external Postgres
 * instance we run PGlite (real PostgreSQL compiled to WASM) behind a TCP socket
 * that speaks the Postgres wire protocol, so the application connects to it with
 * the exact same driver and SQL it uses in production.
 *
 * PGlite executes queries on a single embedded connection. The socket server
 * serialises handlers, and the app-side pool is capped at one connection, which
 * keeps local development deterministic. Point DATABASE_URL at a real
 * PostgreSQL server in production.
 */
import { existsSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

const dataDir = process.env.PGLITE_DATA_DIR || '.pgdata'
const host = process.env.PGLITE_HOST || '127.0.0.1'
const port = Number(process.env.PGLITE_PORT || 5432)

if (!existsSync(dataDir)) {
  console.error(`[db] no database found at "${dataDir}". Run \`npm run db:setup\` first.`)
  process.exit(1)
}

const db = await PGlite.create(dataDir)
const server = new PGLiteSocketServer({ db, port, host, debug: false })

await server.start()
console.error(`[db] PostgreSQL (PGlite) listening on ${host}:${port} (data: ${dataDir})`)

// Surface bridge errors instead of dying silently.
process.on('uncaughtException', (error) => {
  console.error('[db] uncaught exception:', error?.message ?? error)
})
process.on('unhandledRejection', (error) => {
  console.error('[db] unhandled rejection:', error?.message ?? error)
})

const shutdown = async () => {
  try {
    await server.stop()
    await db.close()
  } finally {
    process.exit(0)
  }
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
