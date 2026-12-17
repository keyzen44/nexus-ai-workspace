'use client'

import { useEffect } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Keep error reporting server-side only — never leak internals to the client UI.
    console.error('[nexus] route error', error.digest ?? 'no-digest')
  }, [error])

  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[rgb(var(--error)/0.12)] text-[rgb(var(--error))]">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h1 className="mt-4 text-lg font-semibold">Something went wrong</h1>
      <p className="mt-1.5 text-[13px] text-[rgb(var(--muted-foreground))]">
        This section failed to load. Your data is safe — retry, or head back to the overview.
      </p>
      {error.digest && <p className="mt-2 font-mono text-[10.5px] text-[rgb(var(--muted-foreground))]">ref: {error.digest}</p>}
      <div className="mt-4 flex items-center justify-center gap-2">
        <Button onClick={reset}><RotateCcw className="h-4 w-4" /> Try again</Button>
        <Button variant="secondary" onClick={() => { window.location.href = '/overview' }}>Go to overview</Button>
      </div>
    </Card>
  )
}
