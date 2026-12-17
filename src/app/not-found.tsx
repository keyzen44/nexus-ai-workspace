import Link from 'next/link'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <main className="app-gradient flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]">
        <Compass className="h-6 w-6" />
      </span>
      <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-[rgb(var(--muted-foreground))]">404 · off the map</p>
      <h1 className="text-2xl font-semibold">This page doesn&apos;t exist</h1>
      <p className="max-w-sm text-[13px] text-[rgb(var(--muted-foreground))]">
        The link may be outdated, or the item was deleted from your workspace.
      </p>
      <div className="flex gap-2">
        <Button asChild><Link href="/overview">Open workspace</Link></Button>
        <Button variant="secondary" asChild><Link href="/">Landing page</Link></Button>
      </div>
    </main>
  )
}
