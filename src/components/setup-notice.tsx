import { Database, KeyRound, Terminal } from 'lucide-react'

export function SetupNotice({ reason }: { reason: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="app-gradient absolute inset-0 -z-10" />
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[rgb(var(--accent))]">NEXUS AI Workspace</p>
        <h1 className="text-3xl font-semibold tracking-tight">Setup required</h1>
        <p className="text-sm text-[rgb(var(--muted-foreground))]">{reason}</p>
      </div>
      <div className="glass space-y-4 rounded-2xl p-6 text-sm">
        <div className="flex items-start gap-3">
          <Terminal className="mt-0.5 h-4 w-4 text-[rgb(var(--accent))]" />
          <div>
            <p className="font-medium">1. Create your environment file</p>
            <code className="mt-1 block rounded-lg bg-[rgb(var(--background)/0.7)] px-3 py-2 font-mono text-[12px]">cp .env.example .env</code>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-4 w-4 text-[rgb(var(--accent))]" />
          <div>
            <p className="font-medium">2. Prepare the PostgreSQL database</p>
            <code className="mt-1 block rounded-lg bg-[rgb(var(--background)/0.7)] px-3 py-2 font-mono text-[12px]">npm run db:setup</code>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-4 w-4 text-[rgb(var(--accent))]" />
          <div>
            <p className="font-medium">3. Start the app</p>
            <code className="mt-1 block rounded-lg bg-[rgb(var(--background)/0.7)] px-3 py-2 font-mono text-[12px]">npm run dev</code>
            <p className="mt-2 text-[13px] text-[rgb(var(--muted-foreground))]">
              Optional: add <span className="font-mono">AI_API_KEY</span> to enable live AI responses. Every AI surface otherwise explains that no provider is configured.
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
