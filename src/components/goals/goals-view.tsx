'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { CheckCircle2, Circle, MoreHorizontal, Plus, Sparkles, Target, Trash2, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import {
  createGoalAction,
  createGoalMilestoneAction,
  deleteGoalAction,
  deleteGoalMilestoneAction,
  toggleGoalMilestoneAction,
  updateGoalAction,
} from '@/app/actions/goals'
import { acceptGoalStepsAction, goalStepsAction } from '@/app/actions/ai'
import { formatDate } from '@/lib/utils'

export type ClientGoal = {
  id: string
  title: string
  description: string | null
  category: string
  progress: number
  status: string
  targetDate: string | null
  milestones: { id: string; title: string; targetDate: string | null; completed: boolean }[]
}

const CATEGORY_TONES: Record<string, string> = {
  PERSONAL: 'bg-[rgb(var(--accent)/0.16)] text-[rgb(var(--accent))]',
  EDUCATION: 'bg-[rgb(56_189_248/0.16)] text-[rgb(56_189_248)]',
  CAREER: 'bg-[rgb(var(--accent-2)/0.16)] text-[rgb(var(--accent-2))]',
  HEALTH: 'bg-[rgb(var(--success)/0.16)] text-[rgb(var(--success))]',
  FINANCE: 'bg-[rgb(var(--warning)/0.16)] text-[rgb(var(--warning))]',
  CUSTOM: 'bg-[rgb(var(--muted))] text-[rgb(var(--muted-foreground))]',
}

export function GoalsView({ goals }: { goals: ClientGoal[] }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [createOpen, setCreateOpen] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [milestoneDraft, setMilestoneDraft] = useState<Record<string, string>>({})
  const [aiGoal, setAiGoal] = useState<ClientGoal | null>(null)
  const [aiSteps, setAiSteps] = useState<{ title: string; targetDate: string | null }[] | null>(null)
  const [aiSource, setAiSource] = useState<'ai' | 'rules'>('rules')
  const [aiLoading, setAiLoading] = useState(false)

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'PERSONAL',
    targetDate: '',
  })

  const createGoal = () => {
    startTransition(async () => {
      const result = await createGoalAction({
        title: form.title,
        description: form.description || null,
        category: form.category,
        customCategory: null,
        targetDate: form.targetDate ? new Date(`${form.targetDate}T17:00:00`).toISOString() : null,
        status: 'ACTIVE',
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setCreateOpen(false)
      setForm({ title: '', description: '', category: 'PERSONAL', targetDate: '' })
      toast.success('Goal created')
      router.refresh()
    })
  }

  const requestAiSteps = async (goal: ClientGoal) => {
    setAiGoal(goal)
    setAiSteps(null)
    setAiLoading(true)
    const result = await goalStepsAction(goal.id)
    setAiLoading(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setAiSteps(result.data.steps)
    setAiSource(result.data.source)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[12.5px] text-[rgb(var(--muted-foreground))]">
          {goals.length} goal{goals.length === 1 ? '' : 's'} · progress is derived from completed milestones
        </p>
        <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> New goal</Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Set an outcome you care about, break it into milestones and let NEXUS draft the steps."
          action={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> New goal</Button>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {goals.map((goal, index) => (
            <motion.div key={goal.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
              <Card className="flex h-full flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${CATEGORY_TONES[goal.category] ?? CATEGORY_TONES.CUSTOM}`}>
                      <Target className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[14px] font-semibold leading-tight">{goal.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">{goal.category.toLowerCase()}</Badge>
                        {goal.targetDate && <span className="text-[10.5px] text-[rgb(var(--muted-foreground))]">target {formatDate(goal.targetDate)}</span>}
                        {goal.status === 'COMPLETED' && <Badge variant="success">completed</Badge>}
                      </div>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Goal actions"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => requestAiSteps(goal)}><Sparkles /> Break into steps</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onClick={() => setDeletingId(goal.id)}><Trash2 /> Delete goal</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {goal.description && <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-[rgb(var(--muted-foreground))]">{goal.description}</p>}

                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[rgb(var(--muted-foreground))]">
                      {goal.milestones.filter((item) => item.completed).length}/{goal.milestones.length} milestones
                    </span>
                    <span className="tabular-nums">{goal.progress}%</span>
                  </div>
                  <Progress value={goal.progress} />
                  <Slider
                    value={[goal.progress]}
                    max={100}
                    step={5}
                    onValueCommit={(value) =>
                      startTransition(async () => {
                        const result = await updateGoalAction(goal.id, { progress: value[0] })
                        if (!result.ok) toast.error(result.error)
                        else router.refresh()
                      })
                    }
                    aria-label="Update goal progress"
                  />
                </div>

                <div className="mt-3 space-y-1">
                  {goal.milestones.map((milestone) => (
                    <div key={milestone.id} className="group flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[rgb(var(--muted)/0.4)]">
                      <button
                        onClick={() =>
                          startTransition(async () => {
                            const result = await toggleGoalMilestoneAction(milestone.id, !milestone.completed)
                            if (!result.ok) toast.error(result.error)
                            else router.refresh()
                          })
                        }
                        aria-label={milestone.completed ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {milestone.completed ? <CheckCircle2 className="h-4 w-4 text-[rgb(var(--success))]" /> : <Circle className="h-4 w-4 text-[rgb(var(--muted-foreground))]" />}
                      </button>
                      <span className={`min-w-0 flex-1 truncate text-[12px] ${milestone.completed ? 'line-through text-[rgb(var(--muted-foreground))]' : ''}`}>{milestone.title}</span>
                      {milestone.targetDate && <span className="text-[10px] text-[rgb(var(--muted-foreground))]">{formatDate(milestone.targetDate)}</span>}
                      <button
                        className="opacity-0 transition-opacity group-hover:opacity-100"
                        aria-label="Delete milestone"
                        onClick={() =>
                          startTransition(async () => {
                            const result = await deleteGoalMilestoneAction(milestone.id)
                            if (!result.ok) toast.error(result.error)
                            else router.refresh()
                          })
                        }
                      >
                        <Trash2 className="h-3 w-3 text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--error))]" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-auto flex gap-1.5 pt-3">
                  <Input
                    value={milestoneDraft[goal.id] ?? ''}
                    onChange={(event) => setMilestoneDraft({ ...milestoneDraft, [goal.id]: event.target.value })}
                    placeholder="Add milestone"
                    className="h-8 text-[12px]"
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      const title = (milestoneDraft[goal.id] ?? '').trim()
                      if (!title) return
                      startTransition(async () => {
                        const result = await createGoalMilestoneAction({ goalId: goal.id, title, targetDate: null })
                        if (!result.ok) toast.error(result.error)
                        else {
                          setMilestoneDraft({ ...milestoneDraft, [goal.id]: '' })
                          router.refresh()
                        }
                      })
                    }}
                  />
                  <Button size="icon" variant="secondary" className="h-8 w-8" aria-label="Add milestone"
                    onClick={() => {
                      const title = (milestoneDraft[goal.id] ?? '').trim()
                      if (!title) return
                      startTransition(async () => {
                        const result = await createGoalMilestoneAction({ goalId: goal.id, title, targetDate: null })
                        if (!result.ok) toast.error(result.error)
                        else {
                          setMilestoneDraft({ ...milestoneDraft, [goal.id]: '' })
                          router.refresh()
                        }
                      })
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" className="h-8 text-[11.5px]" onClick={() => requestAiSteps(goal)}>
                    <Sparkles className="h-3 w-3" /> AI steps
                  </Button>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New goal</DialogTitle>
            <DialogDescription>What outcome do you want to reach, and by when?</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Launch my portfolio" />
            </div>
            <div className="space-y-1.5">
              <Label>Why it matters</Label>
              <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Optional context" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['PERSONAL', 'EDUCATION', 'CAREER', 'HEALTH', 'FINANCE', 'CUSTOM'].map((value) => (
                      <SelectItem key={value} value={value}>{value.toLowerCase()}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Target date</Label>
                <Input type="date" value={form.targetDate} onChange={(event) => setForm({ ...form, targetDate: event.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button onClick={createGoal} disabled={!form.title.trim()}>Create goal</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(aiGoal)} onOpenChange={(open) => !open && setAiGoal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" /> Suggested steps</DialogTitle>
            <DialogDescription>
              {aiLoading ? 'Generating steps…' : `${aiGoal?.title ?? ''} — review before adding.`}
            </DialogDescription>
          </DialogHeader>
          {aiSteps && (
            <div className="space-y-3">
              <Badge variant={aiSource === 'ai' ? 'violet' : 'secondary'}>{aiSource === 'ai' ? 'AI generated' : 'Rules-based template'}</Badge>
              <ul className="space-y-1.5">
                {aiSteps.map((step) => (
                  <li key={step.title} className="flex items-center gap-2 rounded-lg border border-[rgb(var(--border)/0.12)] px-2.5 py-1.5 text-[12.5px]">
                    <TrendingUp className="h-3.5 w-3.5 text-[rgb(var(--accent))]" />
                    <span className="flex-1">{step.title}</span>
                    {step.targetDate && <span className="text-[10.5px] text-[rgb(var(--muted-foreground))]">{formatDate(step.targetDate)}</span>}
                  </li>
                ))}
              </ul>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setAiGoal(null)}>Cancel</Button>
                <Button
                  onClick={() =>
                    startTransition(async () => {
                      if (!aiGoal) return
                      const result = await acceptGoalStepsAction(aiGoal.id, aiSteps)
                      if (!result.ok) {
                        toast.error(result.error)
                        return
                      }
                      toast.success(`${result.data.count} milestones added`)
                      setAiGoal(null)
                      router.refresh()
                    })
                  }
                >
                  Add {aiSteps.length} milestones
                </Button>
              </div>
            </div>
          )}
          {aiLoading && <p className="text-[12.5px] text-[rgb(var(--muted-foreground))]">Thinking…</p>}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deletingId)} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this goal?</AlertDialogTitle>
            <AlertDialogDescription>Milestones will be removed. Linked tasks stay in your workspace.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                startTransition(async () => {
                  if (!deletingId) return
                  const result = await deleteGoalAction(deletingId)
                  if (!result.ok) toast.error(result.error)
                  else {
                    toast.success('Goal deleted')
                    router.refresh()
                  }
                  setDeletingId(null)
                })
              }
            >
              Delete goal
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
