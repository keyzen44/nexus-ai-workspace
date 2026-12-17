'use client'

import { useEffect, useState } from 'react'
import { relativeTime } from '@/lib/utils'

/**
 * Renders a relative timestamp on the client only. Dates formatted during SSR
 * and again during hydration can differ by a tick (or timezone), which React
 * reports as a hydration mismatch — this component avoids that entirely while
 * keeping the label fresh once per minute.
 */
export function TimeAgo({ date, className }: { date: string | Date; className?: string }) {
  const iso = typeof date === 'string' ? date : date.toISOString()
  const [label, setLabel] = useState('')

  useEffect(() => {
    const update = () => setLabel(relativeTime(iso))
    update()
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [iso])

  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {label || '…'}
    </time>
  )
}
