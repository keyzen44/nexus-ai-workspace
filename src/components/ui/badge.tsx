import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[rgb(var(--accent)/0.3)] bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--foreground))]',
        secondary: 'border-[rgb(var(--border)/0.16)] bg-[rgb(var(--muted)/0.7)] text-[rgb(var(--muted-foreground))]',
        success: 'border-[rgb(var(--success)/0.3)] bg-[rgb(var(--success)/0.12)] text-[rgb(var(--success))]',
        warning: 'border-[rgb(var(--warning)/0.3)] bg-[rgb(var(--warning)/0.12)] text-[rgb(var(--warning))]',
        danger: 'border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.12)] text-[rgb(var(--error))]',
        outline: 'border-[rgb(var(--border)/0.2)] text-[rgb(var(--muted-foreground))]',
        violet: 'border-[rgb(var(--accent-2)/0.35)] bg-[rgb(var(--accent-2)/0.14)] text-[rgb(var(--foreground))]',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { badgeVariants }
