import type { Metadata } from 'next'
import Link from 'next/link'
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Target, TrendingUp } from 'lucide-react'
import { requireUser } from '@/lib/auth/session'
import { getAnalytics, overdueSummary, weeklyTrend, type RangeKey } from '@/lib/services/analytics'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { CategoryDonut, CompletionRing, PriorityBarChart, TrendLineChart, WeeklyProductivityChart } from '@/components/dashboard/charts'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Analytics' }
export const dynamic = 'force-dynamic'

const RANGES: { key: RangeKey; label: string }[] = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
]

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const user = await requireUser()
  const params = await searchParams
  const range = (['7d', '30d', '90d'].includes(params.range ?? '') ? params.range : '30d') as RangeKey

  const [analytics, trend, overdue] = await Promise.all([
    getAnalytics(user.id, range),
    weeklyTrend(user.id, 8),
    overdueSummary(user.id),
  ])

  const categoryData = analytics.categories.slice(0, 7).map((row) => ({ name: row.category, value: row.total }))

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Insight"
        title="Analytics"
        description="Every number below is calculated from your stored tasks, projects, goals and calendar. Nothing is simulated."
        actions={
          <div className="flex rounded-lg border border-[rgb(var(--border)/0.14)] p-1">
            {RANGES.map((option) => (
              <Link
                key={option.key}
                href={`/analytics?range=${option.key}`}
                className={`rounded-md px-3 py-1 text-[12.5px] transition-colors ${
                  range === option.key
                    ? 'bg-[rgb(var(--accent)/0.16)] text-[rgb(var(--foreground))]'
                    : 'text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]'
                }`}
              >
                {option.label}
              </Link>
            ))}
          </div>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Completion rate', value: `${analytics.totals.completionRate}%`, hint: `${analytics.totals.completed} of ${analytics.totals.total} tasks`, icon: <CheckCircle2 className="h-4 w-4" /> },
          { label: 'Completed in range', value: analytics.totals.completedInRange, hint: `${analytics.totals.createdInRange} created`, icon: <TrendingUp className="h-4 w-4" /> },
          { label: 'Overdue tasks', value: analytics.totals.overdue, hint: overdue.length > 0 ? 'oldest below' : 'nothing overdue', icon: <AlertTriangle className="h-4 w-4" /> },
          { label: 'Planned effort', value: `${Math.round(analytics.totals.plannedMinutes / 60)}h`, hint: `${Math.round(analytics.totals.scheduledMinutes / 60)}h scheduled in range`, icon: <Clock className="h-4 w-4" /> },
        ].map((stat) => (
          <Card key={stat.label} className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{stat.label}</p>
                <p className="mt-1.5 text-2xl font-semibold tabular-nums">{stat.value}</p>
                <p className="mt-1 text-[11px] text-[rgb(var(--muted-foreground))]">{stat.hint}</p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]">{stat.icon}</span>
            </div>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Daily activity</CardTitle>
            <CardDescription>Tasks created vs. completed · last {range === '7d' ? 7 : range === '30d' ? 30 : 90} days</CardDescription>
          </CardHeader>
          <CardContent>
            <WeeklyProductivityChart
              data={analytics.daily.map((day) => ({ label: day.label, completed: day.completed, created: day.created }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Productivity score</CardTitle>
            <CardDescription>Transparent formula, computed from your data</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            <CompletionRing value={analytics.score} completed={analytics.totals.completed} total={analytics.totals.total} size={156} />
            <div className="w-full space-y-2 pt-1 text-[11.5px]">
              {[
                { label: 'Completion rate (50%)', value: analytics.scoreBreakdown.completionRate },
                { label: 'Consistency (30%)', value: analytics.scoreBreakdown.consistency },
                { label: 'Timeliness (20%)', value: analytics.scoreBreakdown.timeliness },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[rgb(var(--muted-foreground))]">{row.label}</span>
                    <span className="tabular-nums">{row.value}%</span>
                  </div>
                  <Progress value={row.value} className="h-1.5" />
                </div>
              ))}
            </div>
            <p className="text-[10.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">
              Score = 0.5 × completion rate + 0.3 × share of days with completed work + 0.2 × on-time completion.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>By priority</CardTitle>
            <CardDescription>Total vs. completed</CardDescription>
          </CardHeader>
          <CardContent><PriorityBarChart data={analytics.priority} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Category mix</CardTitle>
            <CardDescription>Where your tasks concentrate</CardDescription>
          </CardHeader>
          <CardContent>
            {categoryData.length === 0 ? (
              <p className="py-10 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">Add categories to see the breakdown.</p>
            ) : (
              <CategoryDonut data={categoryData} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Weekly trend</CardTitle>
            <CardDescription>Completions per week (8 weeks)</CardDescription>
          </CardHeader>
          <CardContent><TrendLineChart data={trend} /></CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Project progress</CardTitle>
            <CardDescription>{analytics.projects.length} projects</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.projects.length === 0 ? (
              <p className="py-4 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">No projects yet.</p>
            ) : (
              analytics.projects.map((project) => (
                <div key={project.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <Link href={`/projects/${project.id}`} className="truncate hover:text-[rgb(var(--accent))]">{project.name}</Link>
                    <span className="tabular-nums text-[rgb(var(--muted-foreground))]">{project.progress}% · {project.completed}/{project.total}</span>
                  </div>
                  <Progress value={project.progress} className="h-1.5" />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Target className="h-4 w-4 text-[rgb(var(--success))]" /> Goals</CardTitle>
              <CardDescription>Average progress per status</CardDescription>
            </CardHeader>
            <CardContent>
              {analytics.goals.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">No goals yet.</p>
              ) : (
                <ul className="space-y-2 text-[12.5px]">
                  {analytics.goals.map((row) => (
                    <li key={row.status} className="flex items-center justify-between">
                      <span className="capitalize text-[rgb(var(--muted-foreground))]">{row.status.toLowerCase()} · {row.total}</span>
                      <Badge variant="secondary">{row.avgProgress}% avg</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-[rgb(var(--error))]" /> Overdue</CardTitle>
              <CardDescription>Oldest open items right now</CardDescription>
            </CardHeader>
            <CardContent>
              {overdue.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[rgb(var(--success))]">Nothing overdue — nicely done.</p>
              ) : (
                <ul className="space-y-1.5 text-[12.5px]">
                  {overdue.map((task) => (
                    <li key={task.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate">{task.title}</span>
                      <span className="shrink-0 text-[10.5px] text-[rgb(var(--error))]">{formatDate(task.dueDate, 'MMM d')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  )
}
