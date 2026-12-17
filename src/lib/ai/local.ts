/**
 * Offline / rules-based intelligence.
 *
 * NEXUS never fakes an LLM response. When no AI provider is configured these
 * deterministic helpers still produce genuinely useful output derived from the
 * user's stored data, and every surface labels it as "rules-based" so the user
 * is never misled about the source of an answer.
 */
import type { WorkspaceContext } from './context'
import type { Priority } from '@/lib/db/schema'

export type LocalTaskDraft = {
  title: string
  description: string | null
  dueDate: string | null
  priority: Priority
  category: string | null
  estimatedMinutes: number | null
  subtasks: string[]
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

const PRIORITY_KEYWORDS: { priority: Priority; words: string[] }[] = [
  { priority: 'URGENT', words: ['urgent', 'asap', 'critical', 'immediately', 'blocker'] },
  { priority: 'HIGH', words: ['important', 'high priority', 'must', 'priority', 'deadline', 'client', 'launch'] },
  { priority: 'LOW', words: ['someday', 'eventually', 'low priority', 'nice to have', 'optional'] },
]

const CATEGORY_KEYWORDS: { category: string; words: string[] }[] = [
  { category: 'Development', words: ['code', 'coding', 'develop', 'website', 'portfolio', 'bug', 'api', 'deploy', 'refactor', 'app'] },
  { category: 'Design', words: ['design', 'figma', 'mockup', 'wireframe', 'brand', 'ui', 'ux'] },
  { category: 'Marketing', words: ['marketing', 'campaign', 'newsletter', 'social', 'seo', 'content'] },
  { category: 'Writing', words: ['write', 'writing', 'blog', 'article', 'draft', 'essay', 'report'] },
  { category: 'Study', words: ['study', 'revise', 'exam', 'course', 'learn', 'reading', 'lecture'] },
  { category: 'Admin', words: ['invoice', 'email', 'admin', 'book', 'schedule', 'paperwork', 'tax'] },
  { category: 'Health', words: ['gym', 'workout', 'run', 'doctor', 'meditate', 'sleep'] },
  { category: 'Finance', words: ['budget', 'pay', 'bank', 'finance', 'invest'] },
  { category: 'Meetings', words: ['meeting', 'call', 'standup', 'sync', 'interview'] },
]

function startOfNextWeekday(name: string, from = new Date()) {
  const target = WEEKDAYS.indexOf(name.toLowerCase())
  if (target === -1) return null
  const date = new Date(from)
  date.setHours(17, 0, 0, 0)
  const delta = (target - date.getDay() + 7) % 7 || 7
  date.setDate(date.getDate() + delta)
  return date
}

/** Deterministic natural-language parsing used for task composer previews. */
export function parseTaskLocally(text: string): LocalTaskDraft {
  const input = text.trim()
  const lower = input.toLowerCase()
  const now = new Date()
  let dueDate: Date | null = null

  if (/\btoday\b/.test(lower)) {
    dueDate = new Date(now)
    dueDate.setHours(17, 0, 0, 0)
  } else if (/\btomorrow\b/.test(lower)) {
    dueDate = new Date(now)
    dueDate.setDate(dueDate.getDate() + 1)
    dueDate.setHours(17, 0, 0, 0)
  } else if (/\bnext week\b/.test(lower)) {
    dueDate = startOfNextWeekday('monday', now)
  } else {
    const weekday = lower.match(/\b(?:by|before|on|due)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/)
    if (weekday) dueDate = startOfNextWeekday(weekday[1], now)
  }

  if (!dueDate) {
    const iso = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/)
    if (iso) {
      const parsed = new Date(`${iso[1]}T17:00:00`)
      if (!Number.isNaN(parsed.getTime())) dueDate = parsed
    } else {
      const inDays = lower.match(/\bin (\d{1,2}) days?\b/)
      if (inDays) {
        dueDate = new Date(now)
        dueDate.setDate(dueDate.getDate() + Number(inDays[1]))
        dueDate.setHours(17, 0, 0, 0)
      }
    }
  }

  let priority: Priority = 'MEDIUM'
  for (const entry of PRIORITY_KEYWORDS) {
    if (entry.words.some((word) => lower.includes(word))) {
      priority = entry.priority
      break
    }
  }
  if (!dueDate && priority === 'MEDIUM' && /\b(?:asap|today|tonight)\b/.test(lower)) priority = 'HIGH'

  let category: string | null = null
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.words.some((word) => lower.includes(word))) {
      category = entry.category
      break
    }
  }

  let estimatedMinutes: number | null = null
  const hours = lower.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/)
  const minutes = lower.match(/(\d+)\s*(?:minutes?|mins?)\b/)
  if (hours) estimatedMinutes = Math.round(Number(hours[1]) * 60)
  else if (minutes) estimatedMinutes = Number(minutes[1])

  let title = input
    .replace(/\b(?:by|before|on|due|for)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow|next week)\b/gi, '')
    .replace(/\b(in \d{1,2} days?)\b/gi, '')
    .replace(/\b(\d{4}-\d{2}-\d{2})\b/g, '')
    .replace(/\b(?:asap|urgent|high priority|low priority)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[.,;]+\s*$/, '')
    .trim()

  if (!title) title = input
  title = title.charAt(0).toUpperCase() + title.slice(1)

  const subtasks: string[] = []
  const inlineList = input.match(/:([^:]+)$/)
  if (inlineList && /,/.test(inlineList[1])) {
    subtasks.push(
      ...inlineList[1]
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 8),
    )
  }

  return {
    title: title.slice(0, 200),
    description: null,
    dueDate: dueDate ? dueDate.toISOString() : null,
    priority,
    category,
    estimatedMinutes,
    subtasks,
  }
}

export function localBreakdown(title: string): string[] {
  const lower = title.toLowerCase()
  if (/portfolio|website|app|project|feature/.test(lower)) {
    return [
      'Define the goal, audience and success criteria',
      'Collect references and content assets',
      'Draft the structure / information architecture',
      'Build the first version',
      'Review, test and fix issues',
      'Publish and collect feedback',
    ]
  }
  if (/write|blog|report|article|essay/.test(lower)) {
    return ['Outline the key points', 'Draft the first version', 'Edit for clarity and accuracy', 'Add references and visuals', 'Final review and publish']
  }
  if (/study|exam|revise|course/.test(lower)) {
    return ['Split the syllabus into topics', 'Block study sessions in the calendar', 'Create practice questions', 'Review weak areas', 'Do a timed mock test']
  }
  return [`Clarify what “done” means for ${title}`, 'Gather the inputs you need', 'Complete the main work in one focus session', 'Review the result', 'Wrap up and record next steps']
}

export function localBriefing(context: WorkspaceContext): string {
  const today = context.today
  const highPriority = today.filter((task) => task.priority === 'HIGH' || task.priority === 'URGENT')
  const nextEvent = context.events.find((event) => new Date(event.start) >= new Date())
  const nearest = [...context.overdue, ...context.upcomingDeadlines].slice(0, 3)

  if (context.counts.tasks === 0) {
    return [
      '**Your workspace is empty.**',
      'Create your first task, project or note and NEXUS will start building your daily briefing from real workspace data.',
    ].join('\n\n')
  }

  const lines: string[] = []
  lines.push(
    `You have **${today.length}** ${today.length === 1 ? 'task' : 'tasks'} on today's schedule and **${context.counts.overdue}** overdue. Of today's work, **${highPriority.length}** ${highPriority.length === 1 ? 'is' : 'are'} high priority.`,
  )

  if (highPriority.length) {
    lines.push(`Start with: ${highPriority.map((task) => `**${task.title}**`).join(', ')}.`)
  } else if (today.length) {
    lines.push(`Start with **${today[0].title}** — it is your next due item today.`)
  }

  if (context.overdue.length) {
    lines.push(
      `⚠️ Clear the backlog first: ${context.overdue.slice(0, 3).map((task) => `**${task.title}** (due ${new Date(task.due).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`).join(', ')}.`,
    )
  }

  if (nextEvent) {
    lines.push(
      `Next on your calendar: **${nextEvent.title}** at ${new Date(nextEvent.start).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.`,
    )
  } else if (nearest.length === 0) {
    lines.push('No upcoming deadlines in the next week — good time to pull work forward from your backlog.')
  }

  if (context.goals.length) {
    lines.push(`Goal focus: **${context.goals[0].title}** is ${context.goals[0].progress}% complete.`)
  }

  return lines.join('\n\n')
}

type LocalAnswer = { content: string; source: 'rules' }

export function localAssistantAnswer(question: string, context: WorkspaceContext): LocalAnswer {
  const q = question.toLowerCase()
  const lines: string[] = []

  const header = '_Offline rules engine — generated deterministically from your workspace data (no LLM configured)._'

  const fmtDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'no due date'

  if (/(focus|today|now|priorit)/.test(q)) {
    const ranked = [...context.today].sort((a, b) => {
      const weight = (priority: string) => (priority === 'URGENT' ? 4 : priority === 'HIGH' ? 3 : priority === 'MEDIUM' ? 2 : 1)
      return weight(b.priority) - weight(a.priority)
    })
    lines.push('### Where to focus now')
    if (context.overdue.length) {
      lines.push(`**${context.overdue.length} overdue** item${context.overdue.length === 1 ? '' : 's'} deserve first attention:`)
      lines.push(context.overdue.slice(0, 4).map((task) => `1. **${task.title}** — was due ${fmtDate(task.due)} (${task.priority})`).join('\n'))
    }
    if (ranked.length) {
      lines.push(`**Due today (${ranked.length}):**`)
      lines.push(ranked.slice(0, 5).map((task) => `- **${task.title}** · ${task.priority.toLowerCase()} priority`).join('\n'))
    }
    if (!context.overdue.length && !ranked.length) lines.push('Nothing is due today and nothing is overdue — a good moment to pull forward your next deadline.')
    if (context.events.length) {
      const next = context.events[0]
      lines.push(`Your next calendar block is **${next.title}** at ${new Date(next.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`)
    }
  } else if (/(week|plan)/.test(q)) {
    lines.push('### Plan for the week')
    const groups = new Map<string, typeof context.upcomingDeadlines>()
    for (const task of context.upcomingDeadlines) {
      const key = new Date(task.due).toLocaleDateString('en-US', { weekday: 'long' })
      groups.set(key, [...(groups.get(key) ?? []), task])
    }
    if (groups.size === 0) lines.push('No dated tasks in the next week. Add due dates so NEXUS can build a plan.')
    for (const [day, tasks] of groups) {
      lines.push(`**${day}**`)
      lines.push(tasks.slice(0, 4).map((task) => `- ${task.title} (${task.priority})`).join('\n'))
    }
    if (context.events.length) {
      lines.push('**Fixed calendar commitments**')
      lines.push(context.events.slice(0, 6).map((event) => `- ${new Date(event.start).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} — ${event.title}`).join('\n'))
    }
  } else if (/(deadline|due|overdue)/.test(q)) {
    lines.push('### Deadline triage')
    if (context.overdue.length) lines.push(`**Overdue (${context.overdue.length})**\n${context.overdue.slice(0, 6).map((task) => `- ${task.title} — due ${fmtDate(task.due)}`).join('\n')}`)
    if (context.upcomingDeadlines.length) lines.push(`**Coming up**\n${context.upcomingDeadlines.slice(0, 8).map((task) => `- ${task.title} — ${fmtDate(task.due)} (${task.priority})`).join('\n')}`)
    if (!context.overdue.length && !context.upcomingDeadlines.length) lines.push('No overdue or upcoming dated tasks.')
  } else if (/(note|summar)/.test(q)) {
    lines.push('### Recent notes')
    if (context.notes.length === 0) lines.push('You have no notes yet.')
    for (const note of context.notes.slice(0, 5)) {
      lines.push(`**${note.title}** (updated ${fmtDate(note.updatedAt)})\n> ${note.excerpt.replace(/\s+/g, ' ').slice(0, 220) || '(empty note)'}`)
    }
  } else if (/(project)/.test(q)) {
    lines.push('### Projects')
    if (context.projects.length === 0) lines.push('No projects yet.')
    for (const project of context.projects) {
      lines.push(`- **${project.name}** — ${project.progress}% complete · ${project.status.toLowerCase()}${project.due ? ` · due ${fmtDate(project.due)}` : ''}`)
    }
  } else if (/(goal)/.test(q)) {
    lines.push('### Goals')
    if (context.goals.length === 0) lines.push('No active goals yet.')
    for (const goal of context.goals) {
      lines.push(`- **${goal.title}** — ${goal.progress}% · ${goal.category.toLowerCase()}${goal.target ? ` · target ${fmtDate(goal.target)}` : ''}`)
    }
  } else if (/(break|split|steps|subtask)/.test(q)) {
    lines.push('### Breaking work into steps')
    const target = context.today[0]?.title ?? context.upcomingDeadlines[0]?.title
    if (!target) lines.push('Tell me which task to break down — or add a task first.')
    else {
      lines.push(`For **${target}**:`)
      lines.push(localBreakdown(target).map((step, index) => `${index + 1}. ${step}`).join('\n'))
    }
  } else {
    lines.push('### Workspace snapshot')
    lines.push(localBriefing(context))
    lines.push('Ask me about today\'s focus, your week, deadlines, projects, goals or notes.')
  }

  lines.push(header)
  return { content: lines.join('\n\n'), source: 'rules' }
}

/** Extractive summary + action-item detection, used when no provider is set. */
export function localNoteSummary(text: string) {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter((sentence) => sentence.length > 20)
  const scored = sentences
    .map((sentence, index) => ({ sentence, index, score: sentence.length / 40 + (index < 3 ? 1.5 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .sort((a, b) => a.index - b.index)
  const summary = scored.map((entry) => entry.sentence).join(' ')
  const actionLines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s*\[\s*\]/.test(line) || /^(todo|action|next step|follow up)/i.test(line))
    .map((line) => line.replace(/^[-*]\s*\[\s*\]\s*/, '').replace(/^(todo|action|next step)[:\s-]+/i, '').trim())
    .filter(Boolean)

  const titleWords = cleaned.split(' ').slice(0, 7).join(' ')
  return {
    summary: summary || cleaned.slice(0, 400) || 'This note is empty.',
    actionItems: actionLines.slice(0, 12),
    title: titleWords ? titleWords.replace(/[.,;:]$/, '') : 'Untitled note',
  }
}
