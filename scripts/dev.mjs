/**
 * Development launcher: boots the embedded PostgreSQL server (unless
 * DATABASE_URL points at an external database), then starts Next.js.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import net from 'node:net'

const children = []
const databaseUrl = process.env.DATABASE_URL ?? ''

function isEmbedded() {
  return !databaseUrl || databaseUrl.includes('127.0.0.1:5432/nexus') || databaseUrl.includes('localhost:5432/nexus')
}

function waitForPort(port, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const attempt = () => {
      const socket = net.connect({ host: '127.0.0.1', port }, () => {
        socket.destroy()
        resolve()
      })
      socket.on('error', () => {
        socket.destroy()
        if (Date.now() - started > timeoutMs) reject(new Error(`timed out waiting for port ${port}`))
        else setTimeout(attempt, 300)
      })
    }
    attempt()
  })
}

async function main() {
  if (isEmbedded()) {
    if (!existsSync('.pgdata')) {
      console.log('[dev] no local database found — running `npm run db:setup`')
      const setup = spawnSync('npx', ['tsx', 'scripts/db-setup.ts'], { stdio: 'inherit' })
      if (setup.status !== 0) process.exit(setup.status ?? 1)
    }
    console.log('[dev] starting embedded PostgreSQL')
    const db = spawn('node', ['scripts/db-server.mjs'], { stdio: 'inherit' })
    children.push(db)
    await waitForPort(Number(process.env.PGLITE_PORT ?? 5432))
  } else {
    console.log('[dev] using external DATABASE_URL')
  }

  const next = spawn('npx', ['next', 'dev', '-p', process.env.PORT ?? '3000', '-H', '0.0.0.0'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl || 'postgresql://postgres:postgres@127.0.0.1:5432/nexus?sslmode=disable' },
  })
  children.push(next)

  const shutdown = () => {
    for (const child of children) child.kill('SIGTERM')
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  next.on('exit', (code) => {
    for (const child of children) child.kill('SIGTERM')
    process.exit(code ?? 0)
  })
}

main().catch((error) => {
  console.error('[dev] failed:', error)
  process.exit(1)
})
