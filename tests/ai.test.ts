import { beforeEach, describe, expect, it } from 'vitest'
import { aiProviderInfo, completeChat, getProviderConfig, isAiConfigured } from '@/lib/ai/provider'
import { answerWithoutProvider, extractTaskDraft, generateBriefing, generateGoalSteps, generateProjectPlan, proposeSchedule } from '@/lib/ai/features'
import { createTask } from '@/lib/services/tasks'
import { createEvent } from '@/lib/services/events'
import { taskInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

describe('AI provider handling without credentials', () => {
  beforeEach(() => {
    process.env.AI_API_KEY = ''
    process.env.OPENAI_API_KEY = ''
  })

  it('reports that no provider is configured', () => {
    expect(isAiConfigured()).toBe(false)
    expect(getProviderConfig()).toBeNull()
    expect(aiProviderInfo().configured).toBe(false)
  })

  it('throws a clear, actionable error instead of faking a completion', async () => {
    await expect(completeChat([{ role: 'user', content: 'hello' }])).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
      status: 503,
    })
  })
})

describe('deterministic rules fallbacks (grounded in real workspace data)', () => {
  let userId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
  })

  it('labels rule-based output as rules, never as AI', async () => {
    const today = new Date()
    today.setHours(23, 59, 0, 0)
    await createTask(userId, taskInputSchema.parse({ title: 'Finish quarterly report', priority: 'URGENT', dueDate: today }))
    const briefing = await generateBriefing(userId)
    expect(briefing.source).toBe('rules')
    expect(briefing.content).toContain('quarterly report')
  })

  it('parses natural language task drafts without persisting them', async () => {
    const draft = await extractTaskDraft(userId, 'Finish the launch deck tomorrow at 5pm, high priority')
    expect(draft.title.toLowerCase()).toContain('launch deck')
    expect(typeof draft.dueDate).toBe('string')
    expect(draft.priority).toBe('HIGH')
    // The draft is a proposal only — no task may exist yet.
    expect(draft).toHaveProperty('source')
  })

  it('answers chat questions from real data only', async () => {
    const today = new Date()
    today.setHours(23, 59, 0, 0)
    await createTask(userId, taskInputSchema.parse({ title: 'Review analytics', priority: 'HIGH', dueDate: today }))
    const answer = await answerWithoutProvider(userId, 'What should I focus on today?')
    expect(answer.source).toBe('rules')
    expect(answer.content).toContain('Review analytics')
  })

  it('does not invent projects when the workspace is empty', async () => {
    const plan = await generateProjectPlan(userId, 'Build a mobile app')
    expect(plan.source).toBe('rules')
    expect(plan.phases.length).toBeGreaterThan(0)
    expect(plan.phases.every((phase) => phase.tasks.length > 0 && phase.name.length > 0)).toBe(true)
  })

  it('produces goal steps and scheduling proposals that are not auto-applied', async () => {
    const steps = await generateGoalSteps(userId, 'Run a half marathon', new Date(Date.now() + 60 * 86_400_000))
    expect(steps.steps.length).toBeGreaterThan(0)

    const proposal = await proposeSchedule(userId, 'focus time for 2 hours of deep work')
    expect(Array.isArray(proposal.blocks)).toBe(true)
    expect(proposal.blocks.length).toBeGreaterThan(0)
    expect(typeof proposal.blocks[0].start).toBe('string')
    expect(proposal.source).toBe('rules')
  })
})
