/**
 * Boots a throwaway embedded PostgreSQL (PGlite) for the integration suite.
 *
 * The application always talks to PostgreSQL over the wire protocol, so tests
 * use the real driver, the real migrations and the real service layer instead
 * of mocks. The data directory lives in the OS temp folder and is discarded.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'

const PORT = 5433
let client: PGlite | null = null
let server: PGLiteSocketServer | null = null
let dataDir = ''

export async function setup() {
  dataDir = await mkdtemp(join(tmpdir(), 'nexus-test-db-'))
  client = await PGlite.create(dataDir)
  const db = drizzle(client)
  await migrate(db, { migrationsFolder: './drizzle' })

  server = new PGLiteSocketServer({ db: client, host: '127.0.0.1', port: PORT, debug: false })
  await server.start()
}

export async function teardown() {
  await server?.stop()
  await client?.close()
  if (dataDir) await rm(dataDir, { recursive: true, force: true })
}
