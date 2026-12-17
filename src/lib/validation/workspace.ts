import { z } from 'zod'

const optionalDate = z
  .union([z.string().min(1), z.date()])
  .nullish()
  .transform((value) => {
    if (!value) return null
    const date = value instanceof Date ? value : new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  })

const optionalText = z
  .string()
  .trim()
  .max(20_000)
  .nullish()
  .transform((value) => (value ? value : null))

export const taskStatus = z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'])
export const priority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
export const projectStatus = z.enum(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'])
export const goalCategory = z.enum(['PERSONAL', 'EDUCATION', 'CAREER', 'HEALTH', 'FINANCE', 'CUSTOM'])
export const goalStatus = z.enum(['ACTIVE', 'COMPLETED', 'PAUSED', 'ARCHIVED'])
export const automationTrigger = z.enum([
  'TASK_OVERDUE',
  'TASK_DUE_SOON',
  'TASK_COMPLETED',
  'PROJECT_COMPLETED',
  'RECURRING_TASK_DUE',
  'GOAL_DEADLINE_SOON',
  'EVENT_STARTING_SOON',
])
export const automationAction = z.enum([
  'CREATE_NOTIFICATION',
  'UPDATE_TASK_STATUS',
  'CREATE_TASK',
  'COMPLETE_PROJECT',
  'CREATE_NEXT_RECURRENCE',
])

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, 'Give your task a title.').max(200, 'Keep the title under 200 characters.'),
  description: optionalText,
  status: taskStatus.default('TODO'),
  priority: priority.default('MEDIUM'),
  projectId: z.string().trim().min(1).nullish().transform((v) => v ?? null),
  category: z.string().trim().max(60).nullish().transform((v) => (v ? v : null)),
  tags: z.array(z.string().trim().min(1).max(30)).max(12).default([]),
  dueDate: optionalDate,
  startDate: optionalDate,
  estimatedMinutes: z.coerce.number().int().min(0).max(24 * 60).nullish().transform((v) => v ?? null),
  recurrenceRule: z
    .enum(['DAILY', 'WEEKLY', 'MONTHLY', ''])
    .nullish()
    .transform((v) => (v ? v : null)),
  subtasks: z.array(z.object({ title: z.string().trim().min(1).max(200) })).max(30).optional(),
})

export const taskUpdateSchema = taskInputSchema.partial().extend({
  id: z.string().min(1),
})

export const bulkTaskSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, 'Select at least one task.'),
  action: z.enum(['complete', 'delete', 'status', 'priority']),
  status: taskStatus.optional(),
  priority: priority.optional(),
})

export const subtaskInputSchema = z.object({
  taskId: z.string().min(1),
  title: z.string().trim().min(1, 'Subtask needs a title.').max(200),
})

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(120),
  description: optionalText,
  status: projectStatus.default('ACTIVE'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Pick a valid colour.')
    .default('#6366F1'),
  startDate: optionalDate,
  dueDate: optionalDate,
})

export const milestoneInputSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(1, 'Milestone needs a title.').max(160),
  dueDate: optionalDate,
})

export const goalInputSchema = z.object({
  title: z.string().trim().min(1, 'Goal title is required.').max(140),
  description: optionalText,
  category: goalCategory.default('PERSONAL'),
  customCategory: z.string().trim().max(40).nullish().transform((v) => (v ? v : null)),
  targetDate: optionalDate,
  status: goalStatus.default('ACTIVE'),
})

export const goalMilestoneInputSchema = z.object({
  goalId: z.string().min(1),
  title: z.string().trim().min(1, 'Milestone needs a title.').max(160),
  targetDate: optionalDate,
})

export const noteInputSchema = z.object({
  title: z.string().trim().max(160).default('Untitled note'),
  content: z.string().max(500_000).default(''),
  plainText: z.string().max(200_000).default(''),
  folderId: z.string().trim().min(1).nullish().transform((v) => v ?? null),
  projectId: z.string().trim().min(1).nullish().transform((v) => v ?? null),
  tags: z.array(z.string().trim().min(1).max(30)).max(12).default([]),
  isPinned: z.boolean().default(false),
})

export const folderInputSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required.').max(60),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#6366F1'),
})

export const eventBaseSchema = z
  .object({
    title: z.string().trim().min(1, 'Event title is required.').max(160),
    description: optionalText,
    location: optionalText,
    startAt: optionalDate,
    endAt: optionalDate,
    allDay: z.boolean().default(false),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#6366F1'),
    category: z.string().trim().min(1).max(40).default('work'),
    recurrenceRule: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', '']).nullish().transform((v) => (v ? v : null)),
    reminderMinutes: z.coerce.number().int().min(0).max(10_080).nullish().transform((v) => v ?? null),
    taskId: z.string().trim().min(1).nullish().transform((v) => v ?? null),
  })

export const eventInputSchema = eventBaseSchema
  .refine((data) => data.startAt && data.endAt, { message: 'Start and end times are required.' })
  .refine((data) => !data.startAt || !data.endAt || data.endAt > data.startAt, {
    message: 'The end time must be after the start time.',
    path: ['endAt'],
  })

export const eventUpdateSchema = eventBaseSchema.partial()

export const automationInputSchema = z.object({
  name: z.string().trim().min(1, 'Name your automation.').max(100),
  description: optionalText,
  trigger: automationTrigger,
  triggerConfig: z
    .object({
      hoursBefore: z.coerce.number().int().min(1).max(720).optional(),
      daysBefore: z.coerce.number().int().min(1).max(90).optional(),
    })
    .passthrough()
    .default({}),
  action: automationAction,
  actionConfig: z
    .object({
      title: z.string().trim().max(160).optional(),
      body: z.string().trim().max(500).optional(),
      status: taskStatus.optional(),
      priority: priority.optional(),
      dueInDays: z.coerce.number().int().min(0).max(365).optional(),
      message: z.string().trim().max(500).optional(),
      notify: z.boolean().optional(),
    })
    .passthrough()
    .default({}),
  enabled: z.boolean().default(true),
})

export const settingsSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(80).optional(),
  email: z.string().trim().email('Enter a valid email address.').max(254).optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  accent: z.enum(['indigo', 'violet', 'emerald', 'amber']).optional(),
  timezone: z.string().trim().max(64).optional(),
  weekStartsOn: z.coerce.number().int().min(0).max(1).optional(),
  workingHoursStart: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM').optional(),
  workingHoursEnd: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM').optional(),
  focusSessionMinutes: z.coerce.number().int().min(15).max(180).optional(),
  dailyTaskGoal: z.coerce.number().int().min(1).max(50).optional(),
  notificationsEnabled: z.boolean().optional(),
  notifyDueSoon: z.boolean().optional(),
  notifyOverdue: z.boolean().optional(),
  notifyAutomations: z.boolean().optional(),
  emailDigest: z.boolean().optional(),
  aiTone: z.enum(['balanced', 'concise', 'supportive', 'direct']).optional(),
  aiVerbosity: z.enum(['concise', 'detailed']).optional(),
  aiAutoSuggest: z.boolean().optional(),
  aiDataAccess: z.boolean().optional(),
  aiModel: z.string().trim().max(80).optional(),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z.string().min(10, 'Use at least 10 characters.'),
})

export const searchQuerySchema = z.string().trim().min(1).max(80)
