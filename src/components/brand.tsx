import Link from 'next/link'
import { cn } from '@/lib/utils'

export function NexusMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[rgb(var(--accent))] to-[rgb(var(--accent-2))] shadow-[0_10px_30px_-12px_rgb(var(--accent)/0.9)]',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-white">
        <path d="M5 19V5l14 14V5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

export function Brand({ href = '/overview', compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5" aria-label="NEXUS AI Workspace home">
      <NexusMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight">NEXUS</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-[rgb(var(--muted-foreground))]">AI Workspace</span>
        </span>
      )}
    </Link>
  )
}
