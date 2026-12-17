'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Sparkles, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { acceptProjectPlanAction, generateProjectPlanAction } from '@/app/actions/ai'

type Plan = {
  name: string
  description: string
  source: 'ai' | 'rules'
  phases: {
    name: string
    summary: string
    durationDays: number
    milestones: string[]
    tasks: { title: string; priority: string; estimatedMinutes?: number | null; dueInDays: number }[]
  }[]
}

export function PlanDialog({ trigger }: { trigger?: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [request, setRequest] = useState('Create a 30-day plan to build a portfolio')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(false)
  const [pending, startTransition] = useTransition()

  const generate = async () => {
    setLoading(true)
    const result = await generateProjectPlanAction(request)
    setLoading(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setPlan(result.data as Plan)
  }

  const approve = () => {
    if (!plan) return
    startTransition(async () => {
      const result = await acceptProjectPlanAction(plan)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success('Project created from plan')
      setOpen(false)
      setPlan(null)
      router.refresh()
      router.push(`/projects/${result.data.id}`)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="secondary" size="sm">
            <Wand2 className="h-3.5 w-3.5" /> AI project planner
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" /> AI project planner
          </DialogTitle>
          <DialogDescription>
            Describe the outcome. NEXUS proposes phases, milestones and tasks — nothing is saved until you approve the plan.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            value={request}
            onChange={(event) => setRequest(event.target.value)}
            placeholder="Create a 30-day plan to build a portfolio"
            onKeyDown={(event) => event.key === 'Enter' && generate()}
          />
          <Button onClick={generate} loading={loading} disabled={request.trim().length < 5}>Generate</Button>
        </div>

        {plan && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={plan.source === 'ai' ? 'violet' : 'secondary'}>
                {plan.source === 'ai' ? 'AI generated' : 'Rules-based template'}
              </Badge>
              <span className="text-[11.5px] text-[rgb(var(--muted-foreground))]">
                {plan.phases.length} phases · {plan.phases.reduce((total, phase) => total + phase.tasks.length, 0)} tasks · {plan.phases.reduce((total, phase) => total + phase.durationDays, 0)} days
              </span>
            </div>
            <p className="text-[13px] font-medium">{plan.name}</p>
            <ScrollArea className="max-h-[340px] rounded-xl border border-[rgb(var(--border)/0.12)] p-3">
              <ol className="space-y-3">
                {plan.phases.map((phase, index) => (
                  <li key={`${phase.name}-${index}`}>
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[rgb(var(--accent)/0.16)] text-[10px] font-semibold text-[rgb(var(--accent))]">{index + 1}</span>
                      <p className="text-[12.5px] font-medium">{phase.name}</p>
                      <Badge variant="outline">{phase.durationDays}d</Badge>
                    </div>
                    {phase.summary && <p className="ml-7 text-[11.5px] text-[rgb(var(--muted-foreground))]">{phase.summary}</p>}
                    <ul className="ml-7 mt-1 space-y-0.5">
                      {phase.tasks.map((task) => (
                        <li key={task.title} className="text-[11.5px] text-[rgb(var(--muted-foreground))]">
                          • {task.title} <span className="opacity-70">({task.priority.toLowerCase()}, day {task.dueInDays})</span>
                        </li>
                      ))}
                      {phase.milestones.map((milestone) => (
                        <li key={milestone} className="text-[11.5px] text-[rgb(var(--success))]">◆ {milestone}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </ScrollArea>
            <p className="text-[11px] text-[rgb(var(--muted-foreground))]">
              Approving creates the project, milestones and tasks with due dates derived from the plan.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPlan(null)}>Discard</Button>
              <Button onClick={approve} loading={pending}>Approve & create project</Button>
            </div>
          </div>
        )}

        {!plan && loading && (
          <div className="flex items-center gap-2 text-[12.5px] text-[rgb(var(--muted-foreground))]">
            <Loader2 className="h-4 w-4 animate-spin" /> Building a plan from your workspace context…
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
