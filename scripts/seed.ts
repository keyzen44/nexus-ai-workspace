/**
 * Demo seed data.
 *
 * Everything created here is flagged `isDemo: true` and belongs to the demo
 * account only (demo@nexus.ai). Real user accounts start empty and are never
 * seeded. Re-running replaces the demo workspace.
 */
import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import {
  automations,
  calendarEvents,
  chatMessages,
  conversations,
  goals,
  goalMilestones,
  noteFolders,
  notes,
  notifications,
  projectMilestones,
  projects,
  subtasks,
  tasks,
  userSettings,
  users,
} from '../src/lib/db/schema'
import type * as schema from '../src/lib/db/schema'

export type SeedDatabase = NodePgDatabase<typeof schema>

const DAY = 86_400_000
const HOUR = 3_600_000
const DEMO_EMAIL = 'demo@nexus.ai'
const DEMO_PASSWORD = 'nexus-demo-2026'

function at(daysFromNow: number, hour = 17, minute = 0) {
  const date = new Date()
  date.setDate(date.getDate() + daysFromNow)
  date.setHours(hour, minute, 0, 0)
  return date
}

function daysAgo(days: number, hour = 11) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, 0, 0, 0)
  return date
}

function noteContent(paragraphs: string[]) {
  return JSON.stringify({
    type: 'doc',
    content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
  })
}

export async function seedDemoData(db: SeedDatabase) {
  // Reset the demo account (cascade removes all of its data).
  await db.delete(users).where(eq(users.email, DEMO_EMAIL))

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)
  const [user] = await db
    .insert(users)
    .values({
      email: DEMO_EMAIL,
      name: 'Alex Rivera',
      passwordHash,
      emailVerified: new Date(),
      isDemo: true,
    })
    .returning()

  await db.insert(userSettings).values({
    userId: user.id,
    theme: 'dark',
    timezone: 'UTC',
    workingHoursStart: '09:00',
    workingHoursEnd: '18:00',
    dailyTaskGoal: 5,
    focusSessionMinutes: 50,
    aiTone: 'balanced',
  })

  // ── Projects ────────────────────────────────────────────────────────────
  const projectRows = await db
    .insert(projects)
    .values([
      {
        userId: user.id,
        name: 'Portfolio Website',
        description: 'Design and ship a personal portfolio to showcase recent product work and case studies.',
        status: 'ACTIVE',
        color: '#6366F1',
        startDate: daysAgo(18),
        dueDate: at(12),
        progress: 45,
        isDemo: true,
      },
      {
        userId: user.id,
        name: 'Q1 Product Launch',
        description: 'Coordinate the launch of the new analytics module: positioning, docs and demo.',
        status: 'ACTIVE',
        color: '#8B5CF6',
        startDate: daysAgo(10),
        dueDate: at(26),
        progress: 30,
        isDemo: true,
      },
      {
        userId: user.id,
        name: 'Deep TypeScript',
        description: 'Work through advanced TypeScript patterns and rebuild a small typed data layer.',
        status: 'PLANNING',
        color: '#10B981',
        startDate: daysAgo(3),
        dueDate: at(45),
        progress: 10,
        isDemo: true,
      },
      {
        userId: user.id,
        name: 'Workspace Setup',
        description: 'Standing desk, monitor arm and cable management for the home office.',
        status: 'COMPLETED',
        color: '#F59E0B',
        startDate: daysAgo(40),
        dueDate: daysAgo(6),
        progress: 100,
        isDemo: true,
      },
    ])
    .returning()

  const [portfolio, launch, typescript, setup] = projectRows

  // ── Tasks ───────────────────────────────────────────────────────────────
  const taskSeed = [
    { title: 'Draft portfolio case study structure', projectId: portfolio.id, status: 'IN_PROGRESS' as const, priority: 'HIGH' as const, dueDate: at(0, 15), estimatedMinutes: 90, category: 'Writing', tags: ['portfolio', 'content'] },
    { title: 'Collect product screenshots for the site', projectId: portfolio.id, status: 'TODO' as const, priority: 'MEDIUM' as const, dueDate: at(1, 12), estimatedMinutes: 45, category: 'Design', tags: ['portfolio'] },
    { title: 'Build responsive hero section', projectId: portfolio.id, status: 'REVIEW' as const, priority: 'HIGH' as const, dueDate: at(2, 18), estimatedMinutes: 120, category: 'Development', tags: ['frontend'] },
    { title: 'Write project launch announcement', projectId: launch.id, status: 'TODO' as const, priority: 'URGENT' as const, dueDate: at(0, 11), estimatedMinutes: 60, category: 'Marketing', tags: ['launch'] },
    { title: 'Record 3-minute product demo', projectId: launch.id, status: 'BACKLOG' as const, priority: 'MEDIUM' as const, dueDate: at(4, 16), estimatedMinutes: 120, category: 'Marketing', tags: ['launch', 'video'] },
    { title: 'Update analytics documentation', projectId: launch.id, status: 'TODO' as const, priority: 'HIGH' as const, dueDate: at(3, 17), estimatedMinutes: 75, category: 'Writing', tags: ['docs'] },
    { title: 'Review launch checklist with team', projectId: launch.id, status: 'TODO' as const, priority: 'MEDIUM' as const, dueDate: at(5, 10), estimatedMinutes: 30, category: 'Meetings', tags: ['launch'] },
    { title: 'Complete TypeScript generics chapter', projectId: typescript.id, status: 'TODO' as const, priority: 'MEDIUM' as const, dueDate: at(2, 20), estimatedMinutes: 60, category: 'Study', tags: ['typescript'] },
    { title: 'Rebuild typed fetch wrapper', projectId: typescript.id, status: 'BACKLOG' as const, priority: 'LOW' as const, dueDate: at(9, 18), estimatedMinutes: 90, category: 'Study', tags: ['typescript'] },
    { title: 'Order monitor arm', projectId: setup.id, status: 'COMPLETED' as const, priority: 'LOW' as const, dueDate: daysAgo(9), completedAt: daysAgo(9), estimatedMinutes: 15, category: 'Admin', tags: ['home'] },
    { title: 'Set up standing desk', projectId: setup.id, status: 'COMPLETED' as const, priority: 'MEDIUM' as const, dueDate: daysAgo(7), completedAt: daysAgo(7), estimatedMinutes: 60, category: 'Admin', tags: ['home'] },
    { title: 'Pay quarterly software subscriptions', status: 'TODO' as const, priority: 'HIGH' as const, dueDate: daysAgo(2, 12), estimatedMinutes: 20, category: 'Finance', tags: ['bills'] },
    { title: 'Reply to design feedback thread', status: 'TODO' as const, priority: 'URGENT' as const, dueDate: daysAgo(1, 9), estimatedMinutes: 25, category: 'Admin', tags: ['email'] },
    { title: 'Book dentist appointment', status: 'TODO' as const, priority: 'MEDIUM' as const, dueDate: at(6, 9), estimatedMinutes: 10, category: 'Health', tags: ['personal'] },
    { title: 'Weekly review and planning', status: 'TODO' as const, priority: 'MEDIUM' as const, dueDate: at(1, 16), estimatedMinutes: 45, category: 'Admin', tags: ['ritual'], recurrenceRule: 'WEEKLY' },
    { title: 'Daily journal and standup notes', status: 'TODO' as const, priority: 'LOW' as const, dueDate: at(0, 9), estimatedMinutes: 15, category: 'Writing', tags: ['ritual'], recurrenceRule: 'DAILY' },
    { title: 'Read chapter 4 of Refactoring UI', status: 'COMPLETED' as const, priority: 'LOW' as const, dueDate: daysAgo(3), completedAt: daysAgo(3), estimatedMinutes: 40, category: 'Study', tags: ['design'] },
    { title: 'Ship analytics beta to 20 users', projectId: launch.id, status: 'COMPLETED' as const, priority: 'HIGH' as const, dueDate: daysAgo(4), completedAt: daysAgo(4, 16), estimatedMinutes: 120, category: 'Development', tags: ['launch'] },
    { title: 'Refine portfolio colour palette', projectId: portfolio.id, status: 'COMPLETED' as const, priority: 'MEDIUM' as const, dueDate: daysAgo(5), completedAt: daysAgo(5), estimatedMinutes: 60, category: 'Design', tags: ['portfolio'] },
    { title: 'Set up analytics tracking on portfolio', projectId: portfolio.id, status: 'COMPLETED' as const, priority: 'MEDIUM' as const, dueDate: daysAgo(8), completedAt: daysAgo(8), estimatedMinutes: 35, category: 'Development', tags: ['portfolio', 'analytics'] },
    { title: 'Write release notes for v0.9', projectId: launch.id, status: 'COMPLETED' as const, priority: 'MEDIUM' as const, dueDate: daysAgo(11), completedAt: daysAgo(11), estimatedMinutes: 50, category: 'Writing', tags: ['docs'] },
    { title: 'Outline Q1 learning goals', projectId: typescript.id, status: 'COMPLETED' as const, priority: 'LOW' as const, dueDate: daysAgo(13), completedAt: daysAgo(13), estimatedMinutes: 30, category: 'Study', tags: ['planning'] },
  ]

  const insertedTasks = await db
    .insert(tasks)
    .values(
      taskSeed.map((task, index) => ({
        userId: user.id,
        title: task.title,
        description: `Demo task created for the NEXUS sample workspace.`,
        status: task.status,
        priority: task.priority,
        projectId: task.projectId ?? null,
        category: task.category,
        tags: task.tags,
        dueDate: task.dueDate ?? null,
        completedAt: task.completedAt ?? null,
        estimatedMinutes: task.estimatedMinutes,
        recurrenceRule: task.recurrenceRule ?? null,
        position: index,
        isDemo: true,
      })),
    )
    .returning()

  const firstTask = insertedTasks.find((task) => task.title.startsWith('Draft portfolio'))!
  const heroTask = insertedTasks.find((task) => task.title.startsWith('Build responsive'))!
  for (const [index, title] of ['Outline sections', 'Write first draft', 'Add metrics from last launch'].entries()) {
    await db.insert(subtasks).values({ taskId: firstTask.id, title, position: index })
  }
  await db.insert(subtasks).values([
    { taskId: heroTask.id, title: 'Add headline and CTA', position: 0, completed: true },
    { taskId: heroTask.id, title: 'Verify mobile spacing', position: 1 },
  ])

  // ── Milestones ──────────────────────────────────────────────────────────
  const milestoneRows = [
    { projectId: portfolio.id, title: 'Content and structure signed off', dueDate: at(3), completed: false },
    { projectId: portfolio.id, title: 'Responsive build complete', dueDate: at(8), completed: false },
    { projectId: portfolio.id, title: 'Launch and share', dueDate: at(12), completed: false },
    { projectId: launch.id, title: 'Beta feedback triaged', dueDate: at(5), completed: true, completedAt: daysAgo(2) },
    { projectId: launch.id, title: 'Docs published', dueDate: at(14), completed: false },
    { projectId: launch.id, title: 'Launch day', dueDate: at(26), completed: false },
  ]
  await db.insert(projectMilestones).values(
    milestoneRows.map((milestone, index) => ({
      projectId: milestone.projectId,
      title: milestone.title,
      dueDate: milestone.dueDate,
      completed: milestone.completed,
      completedAt: milestone.completedAt ?? null,
      position: index,
    })),
  )

  // ── Notes ───────────────────────────────────────────────────────────────
  const folderRows = await db
    .insert(noteFolders)
    .values([
      { userId: user.id, name: 'Product', color: '#6366F1', position: 0 },
      { userId: user.id, name: 'Learning', color: '#10B981', position: 1 },
      { userId: user.id, name: 'Personal', color: '#F59E0B', position: 2 },
    ])
    .returning()

  const portfolioNoteText =
    'Portfolio positioning: focus on measurable outcomes rather than visual polish. Lead with the analytics beta case study (20 users, 38% weekly retention lift). Keep each case study to problem, approach, result. Target audience: product teams hiring for senior frontend roles.'
  const launchNoteText =
    'Launch checklist: 1) Finalise pricing copy 2) Publish docs 3) Record demo video 4) Email existing 120 beta users 5) Prepare support macros. Risk: docs may slip — assign an owner this week. Action: book a 30-minute review with the team on Thursday.'
  const learningNoteText =
    'TypeScript notes: generics constrain types at call sites; infer keyword removes duplication in generic signatures; conditional types distribute over unions. Next: build a typed API client with zod validation at the boundary.'
  const weeklyReviewText =
    'Weekly review: shipped analytics beta, two overdue admin tasks slipped. Next week focus: portfolio content, launch docs, and daily journaling streak. Energy is highest before 11am — protect mornings for deep work.'

  const noteRows = await db
    .insert(notes)
    .values([
      { userId: user.id, folderId: folderRows[0].id, projectId: portfolio.id, title: 'Portfolio positioning', content: noteContent([portfolioNoteText]), plainText: portfolioNoteText, isPinned: true, tags: ['positioning', 'writing'], isDemo: true },
      { userId: user.id, folderId: folderRows[0].id, projectId: launch.id, title: 'Launch checklist', content: noteContent([launchNoteText]), plainText: launchNoteText, isPinned: true, tags: ['launch'], isDemo: true },
      { userId: user.id, folderId: folderRows[1].id, projectId: typescript.id, title: 'TypeScript generics cheatsheet', content: noteContent([learningNoteText]), plainText: learningNoteText, tags: ['typescript'], isDemo: true },
      { userId: user.id, folderId: folderRows[2].id, title: 'Weekly review — notes', content: noteContent([weeklyReviewText]), plainText: weeklyReviewText, tags: ['review'], isDemo: true },
    ])
    .returning()

  // ── Goals ───────────────────────────────────────────────────────────────
  const goalRows = await db
    .insert(goals)
    .values([
      { userId: user.id, title: 'Launch my portfolio', description: 'Ship a portfolio that leads to two interview conversations this quarter.', category: 'CAREER', targetDate: at(30), progress: 40, isDemo: true },
      { userId: user.id, title: 'Exercise 3× per week', description: 'Build a sustainable strength routine.', category: 'HEALTH', targetDate: at(60), progress: 55, isDemo: true },
      { userId: user.id, title: 'Master advanced TypeScript', description: 'Complete the deep-dive course and rebuild the data layer.', category: 'EDUCATION', targetDate: at(75), progress: 20, isDemo: true },
      { userId: user.id, title: 'Save 3 months of runway', description: 'Automatic transfer every payday.', category: 'FINANCE', targetDate: at(120), progress: 35, isDemo: true },
    ])
    .returning()

  await db.insert(goalMilestones).values([
    { goalId: goalRows[0].id, title: 'Write two case studies', targetDate: at(10), completed: true, completedAt: daysAgo(4), position: 0 },
    { goalId: goalRows[0].id, title: 'Publish site', targetDate: at(20), completed: false, position: 1 },
    { goalId: goalRows[0].id, title: 'Reach out to 10 teams', targetDate: at(28), completed: false, position: 2 },
    { goalId: goalRows[1].id, title: 'Book gym induction', targetDate: daysAgo(20), completed: true, completedAt: daysAgo(21), position: 0 },
    { goalId: goalRows[1].id, title: '4 consecutive weeks of training', targetDate: at(14), completed: false, position: 1 },
    { goalId: goalRows[2].id, title: 'Finish generics module', targetDate: at(12), completed: false, position: 0 },
    { goalId: goalRows[3].id, title: 'Automate savings transfer', targetDate: daysAgo(30), completed: true, completedAt: daysAgo(31), position: 0 },
  ])

  // ── Calendar ────────────────────────────────────────────────────────────
  await db.insert(calendarEvents).values([
    { userId: user.id, title: 'Deep work: portfolio content', startAt: at(0, 9), endAt: at(0, 11), category: 'focus', color: '#6366F1', description: 'No meetings — write case study structure.', reminderMinutes: 10, isDemo: true },
    { userId: user.id, title: 'Team standup', startAt: at(0, 11, 30), endAt: at(0, 11, 45), category: 'meeting', color: '#8B5CF6', location: 'Meet link', recurrenceRule: 'WEEKLY', isDemo: true },
    { userId: user.id, title: 'Launch copy review', startAt: at(0, 15), endAt: at(0, 16), category: 'meeting', color: '#F59E0B', taskId: insertedTasks.find((task) => task.title.startsWith('Write project launch'))?.id ?? null, isDemo: true },
    { userId: user.id, title: 'Design feedback session', startAt: at(1, 10), endAt: at(1, 11), category: 'meeting', color: '#8B5CF6', isDemo: true },
    { userId: user.id, title: 'Focus block: responsive build', startAt: at(1, 14), endAt: at(1, 16, 30), category: 'focus', color: '#6366F1', isDemo: true },
    { userId: user.id, title: 'Demo recording', startAt: at(3, 13), endAt: at(3, 15), category: 'focus', color: '#10B981', isDemo: true },
    { userId: user.id, title: 'Weekly review', startAt: at(4, 16), endAt: at(4, 17), category: 'personal', color: '#F59E0B', isDemo: true },
    { userId: user.id, title: 'Dentist appointment', startAt: at(6, 9), endAt: at(6, 10), category: 'personal', color: '#F59E0B', location: 'Downtown clinic', reminderMinutes: 60, isDemo: true },
  ])

  // ── Notifications ───────────────────────────────────────────────────────
  await db.insert(notifications).values([
    { userId: user.id, type: 'OVERDUE', title: 'Pay quarterly software subscriptions is overdue', body: 'This task passed its due date two days ago.', link: '/tasks' },
    { userId: user.id, type: 'DEADLINE', title: 'Launch announcement due today', body: 'High priority task due at 11:00.', link: '/tasks' },
    { userId: user.id, type: 'SYSTEM', title: 'Welcome to NEXUS AI Workspace', body: 'This demo workspace is pre-filled with sample data so every statistic is real. Create your own account for a clean start.', link: '/overview' },
  ])

  // ── Conversations (assistant history) ───────────────────────────────────
  const [conversation] = await db
    .insert(conversations)
    .values({ userId: user.id, title: 'What should I focus on today?' })
    .returning()
  await db.insert(chatMessages).values([
    { conversationId: conversation.id, role: 'USER', content: 'What should I focus on today?' },
    {
      conversationId: conversation.id,
      role: 'ASSISTANT',
      model: 'rules-engine',
      content:
        'You have two overdue admin tasks — **Pay quarterly software subscriptions** and **Reply to design feedback thread** — clear those first (about 45 minutes total).\n\nThen protect the 09:00–11:00 deep work block for **portfolio case study structure**. **Launch announcement** is your highest-priority time-sensitive item today at 11:00.',
    },
  ])

  // ── Automations ─────────────────────────────────────────────────────────
  await db.insert(automations).values([
    { userId: user.id, name: 'Overdue task alert', description: 'Creates a notification whenever a task passes its due date.', trigger: 'TASK_OVERDUE', triggerConfig: {}, action: 'CREATE_NOTIFICATION', actionConfig: { title: 'Task overdue', body: 'A task in your workspace is past its due date.' }, isDemo: true },
    { userId: user.id, name: 'Deadline heads-up', description: 'Notifies you 24 hours before a task is due.', trigger: 'TASK_DUE_SOON', triggerConfig: { hoursBefore: 24 }, action: 'CREATE_NOTIFICATION', actionConfig: { title: 'Deadline approaching', body: 'A task is due within 24 hours.' }, isDemo: true },
    { userId: user.id, name: 'Daily recurring rollover', description: 'Recreates the next instance of recurring tasks when they come due.', trigger: 'RECURRING_TASK_DUE', triggerConfig: {}, action: 'CREATE_NEXT_RECURRENCE', actionConfig: {}, isDemo: true },
    { userId: user.id, name: 'Event reminder', description: 'Reminds you two hours before a calendar event starts.', trigger: 'EVENT_STARTING_SOON', triggerConfig: { hoursBefore: 2 }, action: 'CREATE_NOTIFICATION', actionConfig: { title: 'Event soon', body: 'A scheduled event starts in under two hours.' }, isDemo: true },
  ])

  return {
    userId: user.id,
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    counts: {
      projects: projectRows.length,
      tasks: insertedTasks.length,
      notes: noteRows.length,
      goals: goalRows.length,
      events: 8,
    },
  }
}

void HOUR
