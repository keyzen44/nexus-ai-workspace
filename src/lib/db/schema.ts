/**
 * NEXUS AI Workspace — PostgreSQL schema (Drizzle ORM)
 *
 * Every user-owned row carries `userId` and is always filtered by the
 * authenticated session in the data-access layer (src/lib/data/**).
 */
import { sql } from 'drizzle-orm'
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID())
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())
const textArray = (name: string) =>
  text(name)
    .array()
    .notNull()
    .default(sql`'{}'::text[]`)

// ── Enums ───────────────────────────────────────────────────────────────────
export const taskStatusEnum = pgEnum('task_status', [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'REVIEW',
  'COMPLETED',
])
export const priorityEnum = pgEnum('priority', ['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
export const projectStatusEnum = pgEnum('project_status', [
  'PLANNING',
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'ARCHIVED',
])
export const goalCategoryEnum = pgEnum('goal_category', [
  'PERSONAL',
  'EDUCATION',
  'CAREER',
  'HEALTH',
  'FINANCE',
  'CUSTOM',
])
export const goalStatusEnum = pgEnum('goal_status', ['ACTIVE', 'COMPLETED', 'PAUSED', 'ARCHIVED'])
export const notificationTypeEnum = pgEnum('notification_type', [
  'DEADLINE',
  'OVERDUE',
  'REMINDER',
  'AUTOMATION',
  'SYSTEM',
])
export const automationTriggerEnum = pgEnum('automation_trigger', [
  'TASK_OVERDUE',
  'TASK_DUE_SOON',
  'TASK_COMPLETED',
  'PROJECT_COMPLETED',
  'RECURRING_TASK_DUE',
  'GOAL_DEADLINE_SOON',
  'EVENT_STARTING_SOON',
])
export const automationActionEnum = pgEnum('automation_action', [
  'CREATE_NOTIFICATION',
  'UPDATE_TASK_STATUS',
  'CREATE_TASK',
  'COMPLETE_PROJECT',
  'CREATE_NEXT_RECURRENCE',
])
export const executionStatusEnum = pgEnum('execution_status', ['SUCCESS', 'FAILED', 'SKIPPED'])
export const chatRoleEnum = pgEnum('chat_role', ['USER', 'ASSISTANT', 'SYSTEM'])
export const verificationPurposeEnum = pgEnum('verification_purpose', [
  'EMAIL_VERIFICATION',
  'PASSWORD_RESET',
])

// ── Identity ────────────────────────────────────────────────────────────────
export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    name: text('name').notNull(),
    avatarUrl: text('avatar_url'),
    emailVerified: timestamp('email_verified', { withTimezone: true }),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('users_email_key').on(t.email)],
)

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    ipHash: text('ip_hash'),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_key').on(t.tokenHash),
    index('sessions_user_id_idx').on(t.userId),
    index('sessions_expires_at_idx').on(t.expiresAt),
  ],
)

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    purpose: verificationPurposeEnum('purpose').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('verification_tokens_token_hash_key').on(t.tokenHash),
    index('verification_tokens_user_purpose_idx').on(t.userId, t.purpose),
  ],
)

export const userSettings = pgTable(
  'user_settings',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    theme: text('theme').notNull().default('dark'),
    accent: text('accent').notNull().default('indigo'),
    timezone: text('timezone').notNull().default('UTC'),
    weekStartsOn: integer('week_starts_on').notNull().default(1),
    workingHoursStart: text('working_hours_start').notNull().default('09:00'),
    workingHoursEnd: text('working_hours_end').notNull().default('18:00'),
    focusSessionMinutes: integer('focus_session_minutes').notNull().default(50),
    dailyTaskGoal: integer('daily_task_goal').notNull().default(5),
    notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
    notifyDueSoon: boolean('notify_due_soon').notNull().default(true),
    notifyOverdue: boolean('notify_overdue').notNull().default(true),
    notifyAutomations: boolean('notify_automations').notNull().default(true),
    emailDigest: boolean('email_digest').notNull().default(false),
    aiTone: text('ai_tone').notNull().default('balanced'),
    aiVerbosity: text('ai_verbosity').notNull().default('concise'),
    aiAutoSuggest: boolean('ai_auto_suggest').notNull().default(true),
    aiDataAccess: boolean('ai_data_access').notNull().default(true),
    aiModel: text('ai_model').default(''),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('user_settings_user_id_key').on(t.userId)],
)

// ── Work management ─────────────────────────────────────────────────────────
export const projects = pgTable(
  'projects',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    status: projectStatusEnum('status').notNull().default('ACTIVE'),
    color: text('color').notNull().default('#6366F1'),
    startDate: timestamp('start_date', { withTimezone: true }),
    dueDate: timestamp('due_date', { withTimezone: true }),
    progress: integer('progress').notNull().default(0),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('projects_user_status_idx').on(t.userId, t.status),
    index('projects_user_due_idx').on(t.userId, t.dueDate),
  ],
)

export const tasks = pgTable(
  'tasks',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description'),
    status: taskStatusEnum('status').notNull().default('TODO'),
    priority: priorityEnum('priority').notNull().default('MEDIUM'),
    category: text('category'),
    tags: textArray('tags'),
    dueDate: timestamp('due_date', { withTimezone: true }),
    startDate: timestamp('start_date', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    estimatedMinutes: integer('estimated_minutes'),
    position: doublePrecision('position').notNull().default(0),
    recurrenceRule: text('recurrence_rule'),
    recurrenceParent: text('recurrence_parent'),
    aiPriorityScore: doublePrecision('ai_priority_score'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('tasks_user_status_idx').on(t.userId, t.status),
    index('tasks_user_due_idx').on(t.userId, t.dueDate),
    index('tasks_user_completed_idx').on(t.userId, t.completedAt),
    index('tasks_project_idx').on(t.projectId),
    index('tasks_user_priority_idx').on(t.userId, t.priority),
  ],
)

export const subtasks = pgTable(
  'subtasks',
  {
    id: id(),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    completed: boolean('completed').notNull().default(false),
    position: doublePrecision('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('subtasks_task_idx').on(t.taskId)],
)

export const projectMilestones = pgTable(
  'project_milestones',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    dueDate: timestamp('due_date', { withTimezone: true }),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    position: doublePrecision('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('project_milestones_project_idx').on(t.projectId)],
)

// ── Notes ───────────────────────────────────────────────────────────────────
export const noteFolders = pgTable(
  'note_folders',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull().default('#6366F1'),
    position: doublePrecision('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('note_folders_user_idx').on(t.userId)],
)

export const notes = pgTable(
  'notes',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    folderId: text('folder_id').references(() => noteFolders.id, { onDelete: 'set null' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    title: text('title').notNull().default('Untitled note'),
    content: text('content').notNull().default(''),
    plainText: text('plain_text').notNull().default(''),
    isPinned: boolean('is_pinned').notNull().default(false),
    tags: textArray('tags'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('notes_user_updated_idx').on(t.userId, t.updatedAt),
    index('notes_folder_idx').on(t.folderId),
    index('notes_user_pinned_idx').on(t.userId, t.isPinned),
  ],
)

// ── Goals ───────────────────────────────────────────────────────────────────
export const goals = pgTable(
  'goals',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    category: goalCategoryEnum('category').notNull().default('PERSONAL'),
    customCategory: text('custom_category'),
    targetDate: timestamp('target_date', { withTimezone: true }),
    progress: integer('progress').notNull().default(0),
    status: goalStatusEnum('status').notNull().default('ACTIVE'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('goals_user_status_idx').on(t.userId, t.status)],
)

export const goalMilestones = pgTable(
  'goal_milestones',
  {
    id: id(),
    goalId: text('goal_id')
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    targetDate: timestamp('target_date', { withTimezone: true }),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    position: doublePrecision('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('goal_milestones_goal_idx').on(t.goalId)],
)

export const goalTaskLinks = pgTable(
  'goal_task_links',
  {
    id: id(),
    goalId: text('goal_id')
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
  },
  (t) => [
    uniqueIndex('goal_task_links_goal_task_key').on(t.goalId, t.taskId),
    index('goal_task_links_task_idx').on(t.taskId),
  ],
)

// ── Calendar ────────────────────────────────────────────────────────────────
export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: text('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description'),
    location: text('location'),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    allDay: boolean('all_day').notNull().default(false),
    color: text('color').notNull().default('#6366F1'),
    category: text('category').notNull().default('work'),
    recurrenceRule: text('recurrence_rule'),
    reminderMinutes: integer('reminder_minutes'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('calendar_events_user_start_idx').on(t.userId, t.startAt),
    index('calendar_events_user_end_idx').on(t.userId, t.endAt),
  ],
)

// ── AI assistant ────────────────────────────────────────────────────────────
export const conversations = pgTable(
  'conversations',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('New conversation'),
    archived: boolean('archived').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('conversations_user_updated_idx').on(t.userId, t.updatedAt)],
)

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: id(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: chatRoleEnum('role').notNull(),
    content: text('content').notNull(),
    model: text('model'),
    error: text('error'),
    createdAt: createdAt(),
  },
  (t) => [index('chat_messages_conversation_idx').on(t.conversationId, t.createdAt)],
)

// ── Notifications & activity ────────────────────────────────────────────────
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull().default('SYSTEM'),
    title: text('title').notNull(),
    body: text('body'),
    link: text('link'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('notifications_user_read_idx').on(t.userId, t.readAt),
    index('notifications_user_created_idx').on(t.userId, t.createdAt),
  ],
)

export const activityLog = pgTable(
  'activity_log',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    action: text('action').notNull(),
    summary: text('summary').notNull(),
    metadata: jsonb('metadata'),
    createdAt: createdAt(),
  },
  (t) => [index('activity_log_user_created_idx').on(t.userId, t.createdAt)],
)

export const searchHistory = pgTable(
  'search_history',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    query: text('query').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('search_history_user_created_idx').on(t.userId, t.createdAt)],
)

// ── Automation engine ───────────────────────────────────────────────────────
export const automations = pgTable(
  'automations',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    trigger: automationTriggerEnum('trigger').notNull(),
    triggerConfig: jsonb('trigger_config').notNull().default({}),
    action: automationActionEnum('action').notNull(),
    actionConfig: jsonb('action_config').notNull().default({}),
    enabled: boolean('enabled').notNull().default(true),
    isDemo: boolean('is_demo').notNull().default(false),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('automations_user_enabled_idx').on(t.userId, t.enabled)],
)

export const automationExecutions = pgTable(
  'automation_executions',
  {
    id: id(),
    automationId: text('automation_id')
      .notNull()
      .references(() => automations.id, { onDelete: 'cascade' }),
    status: executionStatusEnum('status').notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    message: text('message'),
    metadata: jsonb('metadata'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('automation_executions_dedupe_key').on(t.automationId, t.dedupeKey),
    index('automation_executions_started_idx').on(t.automationId, t.startedAt),
  ],
)

// ── Inferred types ──────────────────────────────────────────────────────────
export type User = typeof users.$inferSelect
export type UserSettings = typeof userSettings.$inferSelect
export type Priority = (typeof priorityEnum.enumValues)[number]
export type TaskStatus = (typeof taskStatusEnum.enumValues)[number]
export type Task = typeof tasks.$inferSelect
export type NewTask = typeof tasks.$inferInsert
export type Subtask = typeof subtasks.$inferSelect
export type Project = typeof projects.$inferSelect
export type ProjectMilestone = typeof projectMilestones.$inferSelect
export type Note = typeof notes.$inferSelect
export type NoteFolder = typeof noteFolders.$inferSelect
export type Goal = typeof goals.$inferSelect
export type GoalMilestone = typeof goalMilestones.$inferSelect
export type CalendarEvent = typeof calendarEvents.$inferSelect
export type Conversation = typeof conversations.$inferSelect
export type ChatMessage = typeof chatMessages.$inferSelect
export type Notification = typeof notifications.$inferSelect
export type Automation = typeof automations.$inferSelect
export type AutomationExecution = typeof automationExecutions.$inferSelect
export type Activity = typeof activityLog.$inferSelect
