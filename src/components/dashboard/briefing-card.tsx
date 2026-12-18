'use client'

import { useState, useTransition } from 'react'
import { RefreshCw, Sparkles, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Markdown } from '@/components/markdown'
import { generateBriefingAction } from '@/app/actions/ai'
import { formatTime } from '@/lib/utils'

export function BriefingCard({
  initial,
}: {
  initial: { content: string; source: 'ai' | 'rules'; model: string | null; error?: string; generatedAt: string }
}) {
  const [briefing, setBriefing] = useState(initial)
  const [pending, startTransition] = useTransition()

  const regenerate = () => {
    startTransition(async () => {
      const result = await generateBriefingAction()
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setBriefing({ ...result.data, generatedAt: new Date().toISOString() })
      toast.success(result.data.source === 'ai' ? 'Briefing updated with AI' : 'Briefing refreshed from your workspace data')
    })
  }

  return (
    <Card className="relative overflow-hidden border-[rgb(var(--accent)/0.22)]">
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[rgb(var(--accent)/0.16)] blur-3xl" />
      <CardHeader className="flex-row items-start justify-between gap-3 pb-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-[13.5px]">
            <Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" />
            AI daily briefing
          </CardTitle>
          <CardDescription>
            Generated from your tasks, deadlines and calendar · updated {formatTime(briefing.generatedAt)}
          </CardDescription>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge variant={briefing.source === 'ai' ? 'violet' : 'secondary'}>
            {briefing.source === 'ai' ? briefing.model ?? 'AI' : 'Rules-based'}
          </Badge>
          <Button variant="ghost" size="icon-sm" onClick={regenerate} disabled={pending} aria-label="Regenerate briefing">
            <RefreshCw className={pending ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <Markdown content={briefing.content} className="text-[13px]" />
        {briefing.error && (
          <p className="flex items-start gap-1.5 rounded-lg border border-[rgb(var(--warning)/0.25)] bg-[rgb(var(--warning)/0.08)] px-2.5 py-1.5 text-[11.5px] text-[rgb(var(--warning))]">
            <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" />
            AI provider call failed ({briefing.error}). Showing the deterministic briefing instead.
          </p>
        )}
        {briefing.source === 'rules' && (
          <p className="text-[11px] leading-relaxed text-[rgb(var(--muted-foreground))]">
            No AI provider is configured, so this briefing is assembled deterministically from your real data — never invented.
            Add <span className="font-mono">AI_API_KEY</span> for natural-language analysis.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
