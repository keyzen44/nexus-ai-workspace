import { Brand } from '@/components/brand'
import { Sparkles, ShieldCheck, Zap } from 'lucide-react'

const highlights = [
  { icon: Sparkles, title: 'NEXUS Intelligence', copy: 'A context-aware assistant grounded in your real workspace data.' },
  { icon: Zap, title: 'Automations that run', copy: 'Deadline alerts, recurring task rollover and project completion — executed server-side.' },
  { icon: ShieldCheck, title: 'Isolated by design', copy: 'Every query is scoped to your session. No cross-account data, ever.' },
]

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="app-gradient absolute inset-0 -z-10" />
      <div className="absolute inset-0 -z-10 bg-grid-faint bg-[size:48px_48px] opacity-[0.12]" />
      <div className="mx-auto grid min-h-screen w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
        <aside className="hidden flex-col justify-between gap-10 lg:flex">
          <Brand href="/login" />
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[rgb(var(--border)/0.14)] bg-[rgb(var(--card)/0.6)] px-3 py-1 text-[11px] font-medium text-[rgb(var(--muted-foreground))]">
              <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--success))]" />
              Intelligent productivity OS
            </div>
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.1] tracking-tight">
              Your work, your calendar and your thinking —{' '}
              <span className="text-gradient">coordinated by one intelligent workspace.</span>
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-[rgb(var(--muted-foreground))]">
              NEXUS unifies tasks, projects, notes, goals and schedule. It prioritises what matters, drafts plans you approve,
              and keeps every recommendation grounded in your actual data.
            </p>
            <ul className="space-y-4 pt-2">
              {highlights.map((item) => (
                <li key={item.title} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--card)/0.7)] text-[rgb(var(--accent))]">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-medium">{item.title}</p>
                    <p className="text-[12.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">{item.copy}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-[11px] text-[rgb(var(--muted-foreground)/0.8)]">
            © {new Date().getFullYear()} NEXUS AI Workspace · Built with Next.js, PostgreSQL and a pluggable AI layer.
          </p>
        </aside>
        <main className="w-full">{children}</main>
      </div>
    </div>
  )
}
