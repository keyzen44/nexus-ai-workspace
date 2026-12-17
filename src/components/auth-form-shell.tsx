import Link from 'next/link'
import { Brand } from '@/components/brand'
import { Card } from '@/components/ui/card'

export function AuthFormShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="mb-6 flex justify-center lg:hidden">
        <Brand href="/login" />
      </div>
      <Card className="p-7">
        <div className="mb-6 space-y-1.5">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-[13px] leading-relaxed text-[rgb(var(--muted-foreground))]">{subtitle}</p>
        </div>
        {children}
        {footer && <div className="mt-6 border-t border-[rgb(var(--border)/0.1)] pt-4 text-[13px] text-[rgb(var(--muted-foreground))]">{footer}</div>}
      </Card>
      <p className="mt-4 text-center text-[11px] text-[rgb(var(--muted-foreground)/0.8)]">
        <Link href="/" className="hover:text-[rgb(var(--foreground))]">
          NEXUS AI Workspace
        </Link>
      </p>
    </div>
  )
}
