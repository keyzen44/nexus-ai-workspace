import type { Metadata } from 'next'
import Link from 'next/link'
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flag,
  ListTodo,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'
import { requireUser, getSettings } from '@/lib/auth/session'
import { getDashboardData } from '@/lib/services/dashboard'
import { generateBriefing } from '@/lib/ai/features'
import { isAiConfigured } from '@/lib/ai/provider'
import { PageHeader } from '@/components/page-header'
import { Greeting } from '@/components/dashboard/greeting'
import { StatCard } from '@/components/dashboard/stat-card'
import { BriefingCard } from '@/components/dashboard/briefing-card'
import { TaskQuickList } from '@/components/dashboard/task-quick-list'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CompletionRing, WeeklyProductivityChart } from '@/components/dashboard/charts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { formatDate, formatTime, relativeTime } from '@/lib/utils'
import { VerifyEmailBanner } from '@/components/layout/verify-email-banner'

export const metadata: Metadata = { title: 'Overview' }
export const dynamic = 'force-dynamic'

export default async function OverviewPage() {
  const user = await requireUser()
  const [data, briefing, settings] = await Promise.all([
    getDashboardData(user.id),
    generateBriefing(user.id),
    getSettings(user.id),
  ])

  const todayTotal = data.todayEvents.length + data.stats.dueToday
  const todayDone = data.stats.todayCompleted
  const dailyGoal = Math.max(1, settings?.dailyTaskGoal ?? 5)
  const dailyGoalProgress = Math.min(100, Math.round((todayDone / dailyGoal) * 100))
  const ringValue = data.stats.totalTasks === 0 ? 0 : Math.round((data.stats.completedTasks / data.stats.totalTasks) * 100)

  return (
    <div className="space-y-5">
      <VerifyEmailBanner verified={Boolean(user.emailVerified)} />

      <PageHeader
        eyebrow="Workspace"
        title={<Greeting name={user.name} />}
        description="Here's what your workspace looks like today — all figures are calculated from your stored data."
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link href="/assistant">
                <Sparkles className="h-3.5 w-3.5" /> Ask NEXUS
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/tasks">
                <ListTodo className="h-3.5 w-3.5" /> Open tasks
              </Link>
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard index={0} label="Total tasks" value={data.stats.totalTasks} icon={<ListTodo className="h-4 w-4" />} hint={`${data.stats.notesCount} notes · ${data.projects.length} active projects`} />
        <StatCard index={1} label="Completed" value={data.stats.completedTasks} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" hint={`${data.stats.completedThisWeek} completed in the last 7 days`} />
        <StatCard
          index={2}
          label="Pending"
          value={data.stats.pendingTasks}
          icon={<Clock className="h-4 w-4" />}
          tone={data.stats.overdueTasks > 0 ? 'danger' : 'accent'}
          hint={data.stats.overdueTasks > 0 ? `${data.stats.overdueTasks} overdue · ${data.stats.dueToday} due today` : `${data.stats.dueToday} due today`}
        />
        <StatCard
          index={3}
          label="Productivity score"
          value={`${data.stats.productivityScore}`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="violet"
          hint="50% completion · 30% consistency · 20% timeliness"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <BriefingCard initial={{ ...briefing, generatedAt: new Date().toISOString() }} />

          <Card>
            <CardHeader className="flex-row items-start justify-between">
              <div>
                <CardTitle>Weekly progress</CardTitle>
                <CardDescription>Tasks created vs. completed over the last seven days</CardDescription>
              </div>
              <Badge variant="secondary">{data.stats.completedThisWeek} completed</Badge>
            </CardHeader>
            <CardContent>
              <WeeklyProductivityChart data={data.weekly} />
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[rgb(var(--accent))]" /> Today&apos;s schedule</CardTitle>
                <CardDescription>{data.todayEvents.length} event{data.todayEvents.length === 1 ? '' : 's'} · {data.stats.dueToday} task{data.stats.dueToday === 1 ? '' : 's'} due</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.todayEvents.length === 0 ? (
                  <p className="py-6 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">
                    No events today. <Link href="/calendar" className="text-[rgb(var(--accent))] hover:underline">Plan a focus block →</Link>
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {data.todayEvents.map((event) => (
                      <li key={event.id} className="flex items-start gap-2.5 rounded-lg border border-[rgb(var(--border)/0.1)] bg-[rgb(var(--surface)/0.4)] px-2.5 py-2">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: event.color }} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-medium">{event.title}</p>
                          <p className="text-[11px] text-[rgb(var(--muted-foreground))]">
                            {event.allDay ? 'All day' : `${formatTime(event.startAt)} – ${formatTime(event.endAt)}`}
                            {event.location ? ` · ${event.location}` : ''}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/calendar" className="inline-block text-[11.5px] text-[rgb(var(--accent))] hover:underline">
                  Open calendar →
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Flag className="h-4 w-4 text-[rgb(var(--warning))]" /> Upcoming deadlines</CardTitle>
                <CardDescription>Next five dated tasks</CardDescription>
              </CardHeader>
              <CardContent>
                {data.upcomingDeadlines.length === 0 ? (
                  <p className="py-6 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">No upcoming deadlines — add due dates to plan ahead.</p>
                ) : (
                  <ul className="space-y-2">
                    {data.upcomingDeadlines.map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="min-w-0 flex-1 truncate">{task.title}</span>
                        <Badge variant={task.priority === 'URGENT' ? 'danger' : task.priority === 'HIGH' ? 'warning' : 'secondary'} className="shrink-0">
                          {formatDate(task.dueDate, 'MMM d')}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Completion ring</CardTitle>
              <CardDescription>All-time task completion rate</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3">
              <CompletionRing value={ringValue} completed={data.stats.completedTasks} total={data.stats.totalTasks} />
              <div className="w-full space-y-2 pt-1">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[rgb(var(--muted-foreground))]">Today&apos;s goal</span>
                  <span className="tabular-nums">{todayDone}/{dailyGoal}</span>
                </div>
                <Progress value={dailyGoalProgress} />
                <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
                  {todayTotal} item{todayTotal === 1 ? '' : 's'} scheduled today · goal set in Settings → Appearance
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" /> Priority queue</CardTitle>
              <CardDescription>Ranked by priority, deadline proximity and status</CardDescription>
            </CardHeader>
            <CardContent>
              <TaskQuickList
                tasks={data.priorityTasks.map((task) => ({
                  id: task.id,
                  title: task.title,
                  priority: task.priority,
                  dueDate: task.dueDate ? task.dueDate.toISOString() : null,
                  projectName: task.projectName,
                  score: task.score,
                }))}
                emptyLabel="Nothing open — your queue is clear."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-[rgb(var(--accent-2))]" /> Activity</CardTitle>
              <CardDescription>Recent workspace changes</CardDescription>
            </CardHeader>
            <CardContent>
              {data.activity.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">No activity recorded yet.</p>
              ) : (
                <ol className="relative space-y-3 border-l border-[rgb(var(--border)/0.14)] pl-4">
                  {data.activity.map((item) => (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[rgb(var(--accent))]" />
                      <p className="text-[12px] leading-snug">{item.summary}</p>
                      <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">{relativeTime(item.createdAt)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {data.goals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Target className="h-4 w-4 text-[rgb(var(--success))]" /> Active goals</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.goals.map((goal) => (
                  <div key={goal.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <Link href="/goals" className="min-w-0 flex-1 truncate hover:text-[rgb(var(--accent))]">{goal.title}</Link>
                      <span className="tabular-nums text-[rgb(var(--muted-foreground))]">{goal.progress}%</span>
                    </div>
                    <Progress value={goal.progress} className="h-1.5" />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </section>

      <p className="pb-2 text-center text-[11px] text-[rgb(var(--muted-foreground))]">
        {isAiConfigured() ? 'AI features are connected to your configured provider.' : 'Running in rules-based mode — no AI provider configured.'}
        {' · '}Timezone {settings?.timezone ?? 'UTC'}
      </p>
    </div>
  )
}
