'use client'

import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:ring-[rgb(var(--accent))]',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-r from-[rgb(var(--accent))] to-[rgb(var(--accent-2))] text-white shadow-[0_8px_24px_-12px_rgb(var(--accent)/0.9)] hover:brightness-110 active:scale-[0.985]',
        secondary:
          'bg-[rgb(var(--secondary))] text-[rgb(var(--foreground))] border border-[rgb(var(--border)/0.12)] hover:bg-[rgb(var(--muted))]',
        outline:
          'border border-[rgb(var(--border)/0.18)] bg-transparent text-[rgb(var(--foreground))] hover:bg-[rgb(var(--muted)/0.7)]',
        ghost: 'text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted)/0.7)] hover:text-[rgb(var(--foreground))]',
        destructive: 'bg-[rgb(var(--error))] text-white hover:brightness-110',
        success: 'bg-[rgb(var(--success))] text-white hover:brightness-110',
        link: 'text-[rgb(var(--accent))] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 px-3 text-[13px]',
        lg: 'h-11 px-6',
        icon: 'h-9 w-9',
        'icon-sm': 'h-8 w-8',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            <span className="sr-only">Loading</span>
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
