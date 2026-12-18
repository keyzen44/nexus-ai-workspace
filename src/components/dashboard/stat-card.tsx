'use client'

import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function StatCard({
  label,
  value,
  icon,
  hint,
  trend,
  tone = 'accent',
  index = 0,
}: {
  label: string
  value: string | number
  icon: React.ReactNode
  hint?: string
  trend?: { direction: 'up' | 'down'; label: string }
  tone?: 'accent' | 'success' | 'warning' | 'danger' | 'violet'
  index?: number
}) {
  const toneStyles = {
    accent: 'bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]',
    success: 'bg-[rgb(var(--success)/0.14)] text-[rgb(var(--success))]',
    warning: 'bg-[rgb(var(--warning)/0.14)] text-[rgb(var(--warning))]',
    danger: 'bg-[rgb(var(--error)/0.14)] text-[rgb(var(--error))]',
    violet: 'bg-[rgb(var(--accent-2)/0.14)] text-[rgb(var(--accent-2))]',
  }[tone]

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05, duration: 0.35 }}>
      <Card interactive className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{label}</p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
            {hint && <p className="mt-1 truncate text-[11.5px] text-[rgb(var(--muted-foreground))]">{hint}</p>}
          </div>
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', toneStyles)}>
            {icon}
          </span>
        </div>
        {trend && (
          <div className="mt-3 flex items-center gap-1 text-[11px]">
            {trend.direction === 'up' ? (
              <ArrowUpRight className="h-3 w-3 text-[rgb(var(--success))]" />
            ) : (
              <ArrowDownRight className="h-3 w-3 text-[rgb(var(--warning))]" />
            )}
            <span className="text-[rgb(var(--muted-foreground))]">{trend.label}</span>
          </div>
        )}
      </Card>
    </motion.div>
  )
}
