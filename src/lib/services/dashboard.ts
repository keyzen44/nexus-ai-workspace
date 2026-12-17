import { and, asc, desc, eq, gte, lt, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { calendarEvents, goals, notes, projects, tasks } from '@/lib/db/schema'
import { listActivity } from './activity'
import { unreadCount } from './notifications'
import { taskPriorityScore } from './tasks'

export async function getDashboardData(userId: string) {
  const now = new Date()
  const startOfToday = new Date(now); startOfToday.setHours(0, 0, 0, 0)
  const endOfToday = new Date(startOfToday); endOfToday.setDate(endOfToday.getDate() + 1)
  const weekAgo = new Date(startOfToday); weekAgo.setDate(weekAgo.getDate() - 6)

  const [totals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
      todayCompleted: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED' and ${tasks.completedAt} >= ${startOfToday.toISOString()})::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.status} <> 'COMPLETED' and ${tasks.dueDate} < now())::int`,
      dueToday: sql<number>`count(*) filter (where ${tasks.status} <> 'COMPLETED' and ${tasks.dueDate} >= ${startOfToday.toISOString()} and ${tasks.dueDate} < ${endOfToday.toISOString()})::int`,
      completedThisWeek: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED' and ${tasks.completedAt} >= ${weekAgo.toISOString()})::int`,
      onTimeWeek: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED' and ${tasks.completedAt} >= ${weekAgo.toISOString()} and (${tasks.dueDate} is null or ${tasks.completedAt} <= ${tasks.dueDate}))::int`,
      highPriorityOpen: sql<number>`count(*) filter (where ${tasks.status} <> 'COMPLETED' and ${tasks.priority} in ('HIGH','URGENT'))::int`,
    })
    .from(tasks)
    .where(eq(tasks.userId, userId))

  const dailyRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${tasks.completedAt}), 'YYYY-MM-DD')`,
      completed: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), eq(tasks.status, 'COMPLETED'), gte(tasks.completedAt, weekAgo)))
    .groupBy(sql`date_trunc('day', ${tasks.completedAt})`)

  const createdRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${tasks.createdAt}), 'YYYY-MM-DD')`,
      created: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), gte(tasks.createdAt, weekAgo)))
    .groupBy(sql`date_trunc('day', ${tasks.createdAt})`)

  const completedMap = new Map(dailyRows.map((row) => [row.day, row.completed]))
  const createdMap = new Map(createdRows.map((row) => [row.day, row.created]))
  const weekly = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekAgo)
    date.setDate(weekAgo.getDate() + index)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    return {
      date: key,
      label: date.toLocaleDateString('en-US', { weekday: 'short' }),
      completed: completedMap.get(key) ?? 0,
      created: createdMap.get(key) ?? 0,
    }
  })

  const [todayEvents, upcomingDeadlines, priorityTasks, recentActivity, activeProjects, activeGoals, unread] =
    await Promise.all([
      db
        .select()
        .from(calendarEvents)
        .where(
          and(
            eq(calendarEvents.userId, userId),
            gte(calendarEvents.startAt, startOfToday),
            lt(calendarEvents.startAt, endOfToday),
          ),
        )
        .orderBy(asc(calendarEvents.startAt)),
      db
        .select({
          id: tasks.id,
          title: tasks.title,
          dueDate: tasks.dueDate,
          priority: tasks.priority,
          status: tasks.status,
          projectName: projects.name,
        })
        .from(tasks)
        .leftJoin(projects, eq(projects.id, tasks.projectId))
        .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED'), gte(tasks.dueDate, now)))
        .orderBy(asc(tasks.dueDate))
        .limit(5),
      db
        .select({
          id: tasks.id,
          title: tasks.title,
          dueDate: tasks.dueDate,
          priority: tasks.priority,
          status: tasks.status,
          projectName: projects.name,
        })
        .from(tasks)
        .leftJoin(projects, eq(projects.id, tasks.projectId))
        .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED')))
        .orderBy(sql`${tasks.dueDate} ASC NULLS LAST`)
        .limit(40),
      listActivity(userId, 8),
      db
        .select({ id: projects.id, name: projects.name, color: projects.color, progress: projects.progress, status: projects.status, dueDate: projects.dueDate })
        .from(projects)
        .where(and(eq(projects.userId, userId), ne(projects.status, 'ARCHIVED')))
        .orderBy(desc(projects.updatedAt))
        .limit(4),
      db
        .select({ id: goals.id, title: goals.title, progress: goals.progress, category: goals.category, targetDate: goals.targetDate, status: goals.status })
        .from(goals)
        .where(and(eq(goals.userId, userId), eq(goals.status, 'ACTIVE')))
        .orderBy(asc(goals.targetDate))
        .limit(4),
      unreadCount(userId),
    ])

  const [notesCount] = await db.select({ count: sql<number>`count(*)::int` }).from(notes).where(eq(notes.userId, userId))

  const total = totals?.total ?? 0
  const completed = totals?.completed ?? 0
  const activeDays = weekly.filter((day) => day.completed > 0).length
  const productivityScore =
    total === 0
      ? 0
      : Math.round(
          (completed / total) * 50 +
            (activeDays / 7) * 30 +
            ((totals?.completedThisWeek ?? 0) > 0
              ? ((totals?.onTimeWeek ?? 0) / (totals?.completedThisWeek ?? 1)) * 20
              : 0),
        )

  const ranked = priorityTasks
    .map((task) => ({ ...task, score: taskPriorityScore(task) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)

  return {
    stats: {
      totalTasks: total,
      completedTasks: completed,
      pendingTasks: total - completed,
      overdueTasks: totals?.overdue ?? 0,
      dueToday: totals?.dueToday ?? 0,
      todayCompleted: totals?.todayCompleted ?? 0,
      completedThisWeek: totals?.completedThisWeek ?? 0,
      highPriorityOpen: totals?.highPriorityOpen ?? 0,
      productivityScore: Math.max(0, Math.min(100, productivityScore)),
      notesCount: notesCount?.count ?? 0,
      unreadNotifications: unread,
    },
    weekly,
    todayEvents,
    upcomingDeadlines,
    priorityTasks: ranked,
    activity: recentActivity,
    projects: activeProjects,
    goals: activeGoals,
  }
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>
