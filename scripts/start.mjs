/**
 * Production launcher. Expects a real PostgreSQL via DATABASE_URL and a build
 * produced by `npm run build`.
 */
import { spawn } from 'node:child_process'

const port = process.env.PORT ?? '3000'
const next = spawn('npx', ['next', 'start', '-p', port, '-H', '0.0.0.0'], { stdio: 'inherit' })

const shutdown = () => next.kill('SIGTERM')
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
next.on('exit', (code) => process.exit(code ?? 0))
