import { and, between, eq, gte, lt, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { calendarEvents, goals, projects, tasks } from '@/lib/db/schema'

export type RangeKey = '7d' | '30d' | '90d'

export function rangeDays(range: RangeKey) {
  return range === '7d' ? 7 : range === '30d' ? 30 : 90
}

export function rangeStart(range: RangeKey) {
  const days = rangeDays(range)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (days - 1))
  return start
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * Productivity score — fully transparent and derived only from stored data.
 *
 *   score = 50% task completion rate
 *         + 30% consistency (share of days in range with ≥1 completed task)
 *         + 20% timeliness (share of completed tasks that met their due date)
 *
 * Range: 0-100. Tasks without a due date count as on-time.
 */
export function computeProductivityScore(input: {
  total: number
  completed: number
  activeDays: number
  rangeDays: number
  onTimeCompleted: number
}) {
  if (input.total === 0) return 0
  const completionRate = input.completed / input.total
  const consistency = input.rangeDays > 0 ? Math.min(1, input.activeDays / input.rangeDays) : 0
  const timeliness = input.completed > 0 ? input.onTimeCompleted / input.completed : 0
  return Math.round((completionRate * 0.5 + consistency * 0.3 + timeliness * 0.2) * 100)
}

export async function getAnalytics(userId: string, range: RangeKey = '30d') {
  const start = rangeStart(range)
  const now = new Date()
  const days = rangeDays(range)

  const [totalsRow] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.status} <> 'COMPLETED' and ${tasks.dueDate} < now())::int`,
      created: sql<number>`count(*) filter (where ${tasks.createdAt} >= ${start.toISOString()})::int`,
      completedInRange: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED' and ${tasks.completedAt} >= ${start.toISOString()})::int`,
      onTime: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED' and ${tasks.completedAt} >= ${start.toISOString()} and (${tasks.dueDate} is null or ${tasks.completedAt} <= ${tasks.dueDate}))::int`,
      estimatedMinutes: sql<number>`coalesce(sum(${tasks.estimatedMinutes}) filter (where ${tasks.status} <> 'COMPLETED'), 0)::int`,
    })
    .from(tasks)
    .where(eq(tasks.userId, userId))

  const dailyRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${tasks.completedAt}), 'YYYY-MM-DD')`,
      completed: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        eq(tasks.status, 'COMPLETED'),
        gte(tasks.completedAt, start),
      ),
    )
    .groupBy(sql`date_trunc('day', ${tasks.completedAt})`)

  const createdRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${tasks.createdAt}), 'YYYY-MM-DD')`,
      created: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), gte(tasks.createdAt, start)))
    .groupBy(sql`date_trunc('day', ${tasks.createdAt})`)

  const completedByDay = new Map(dailyRows.map((row) => [row.day, row.completed]))
  const createdByDay = new Map(createdRows.map((row) => [row.day, row.created]))

  const daily = Array.from({ length: days }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    const key = dayKey(date)
    return {
      date: key,
      label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      completed: completedByDay.get(key) ?? 0,
      created: createdByDay.get(key) ?? 0,
    }
  })

  const priorityRows = await db
    .select({
      priority: tasks.priority,
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
    })
    .from(tasks)
    .where(eq(tasks.userId, userId))
    .groupBy(tasks.priority)

  const categoryRows = await db
    .select({
      category: sql<string>`coalesce(${tasks.category}, 'Uncategorised')`,
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
      minutes: sql<number>`coalesce(sum(${tasks.estimatedMinutes}), 0)::int`,
    })
    .from(tasks)
    .where(eq(tasks.userId, userId))
    .groupBy(sql`coalesce(${tasks.category}, 'Uncategorised')`)
    .orderBy(sql`count(*) desc`)

  const projectRows = await db
    .select({
      id: projects.id,
      name: projects.name,
      color: projects.color,
      progress: projects.progress,
      status: projects.status,
      total: sql<number>`count(${tasks.id})::int`,
      completed: sql<number>`count(${tasks.id}) filter (where ${tasks.status} = 'COMPLETED')::int`,
    })
    .from(projects)
    .leftJoin(tasks, eq(tasks.projectId, projects.id))
    .where(eq(projects.userId, userId))
    .groupBy(projects.id)

  const goalRows = await db
    .select({
      status: goals.status,
      total: sql<number>`count(*)::int`,
      avgProgress: sql<number>`coalesce(round(avg(${goals.progress})), 0)::int`,
    })
    .from(goals)
    .where(eq(goals.userId, userId))
    .groupBy(goals.status)

  const [timeRow] = await db
    .select({
      scheduledMinutes: sql<number>`coalesce(sum(extract(epoch from (${calendarEvents.endAt} - ${calendarEvents.startAt})) / 60), 0)::int`,
      events: sql<number>`count(*)::int`,
    })
    .from(calendarEvents)
    .where(and(eq(calendarEvents.userId, userId), gte(calendarEvents.startAt, start), lt(calendarEvents.startAt, now)))

  const activeDays = daily.filter((day) => day.completed > 0).length
  const total = totalsRow?.total ?? 0
  const completed = totalsRow?.completed ?? 0
  const completedInRange = totalsRow?.completedInRange ?? 0

  const score = computeProductivityScore({
    total,
    completed,
    activeDays,
    rangeDays: days,
    onTimeCompleted: totalsRow?.onTime ?? 0,
  })

  return {
    range,
    daily,
    totals: {
      total,
      completed,
      pending: total - completed,
      overdue: totalsRow?.overdue ?? 0,
      createdInRange: totalsRow?.created ?? 0,
      completedInRange,
      completionRate: total === 0 ? 0 : Math.round((completed / total) * 100),
      plannedMinutes: totalsRow?.estimatedMinutes ?? 0,
      scheduledMinutes: timeRow?.scheduledMinutes ?? 0,
      eventCount: timeRow?.events ?? 0,
      activeDays,
    },
    priority: priorityRows,
    categories: categoryRows,
    projects: projectRows,
    goals: goalRows,
    score,
    scoreBreakdown: {
      completionRate: total === 0 ? 0 : Math.round((completed / total) * 100),
      consistency: Math.round((activeDays / days) * 100),
      timeliness: completed > 0 ? Math.round(((totalsRow?.onTime ?? 0) / Math.max(1, completed)) * 100) : 0,
    },
  }
}

export type AnalyticsData = Awaited<ReturnType<typeof getAnalytics>>

/** Last N weeks of completion counts, used for the trend chart. */
export async function weeklyTrend(userId: string, weeks = 8) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (weeks * 7 - 1))

  const rows = await db
    .select({
      week: sql<string>`to_char(date_trunc('week', ${tasks.completedAt}), 'IYYY-IW')`,
      completed: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), eq(tasks.status, 'COMPLETED'), gte(tasks.completedAt, start)))
    .groupBy(sql`date_trunc('week', ${tasks.completedAt})`)

  const map = new Map(rows.map((row) => [row.week, row.completed]))

  return Array.from({ length: weeks }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index * 7)
    const weekStart = new Date(date)
    const weekEnd = new Date(date)
    weekEnd.setDate(weekStart.getDate() + 6)
    return {
      week: `W${index + 1}`,
      label: `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
      completed: rows.length
        ? (map.get(isoWeekKey(weekStart)) ?? 0)
        : 0,
    }
  })
}

function isoWeekKey(date: Date) {
  const target = new Date(date.valueOf())
  const dayNr = (date.getDay() + 6) % 7
  target.setDate(target.getDate() - dayNr + 3)
  const firstThursday = new Date(target.getFullYear(), 0, 4)
  const diff = target.valueOf() - firstThursday.valueOf()
  const week = 1 + Math.round(diff / (7 * 86_400_000))
  return `${target.getFullYear()}-${String(week).padStart(2, '0')}`
}

export async function overdueSummary(userId: string) {
  return db
    .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate, priority: tasks.priority })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED'), lt(tasks.dueDate, new Date())))
    .limit(10)
}

export async function completedBetween(userId: string, start: Date, end: Date) {
  return db
    .select({ id: tasks.id, completedAt: tasks.completedAt })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), eq(tasks.status, 'COMPLETED'), between(tasks.completedAt, start, end)))
}
