import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/session'
import { listGoals } from '@/lib/services/goals'
import { db } from '@/lib/db'
import { goalMilestones } from '@/lib/db/schema'
import { inArray, asc } from 'drizzle-orm'
import { PageHeader } from '@/components/page-header'
import { GoalsView, type ClientGoal } from '@/components/goals/goals-view'

export const metadata: Metadata = { title: 'Goals' }
export const dynamic = 'force-dynamic'

export default async function GoalsPage() {
  const user = await requireUser()
  const goals = await listGoals(user.id)
  const milestones =
    goals.length > 0
      ? await db
          .select()
          .from(goalMilestones)
          .where(inArray(goalMilestones.goalId, goals.map((goal) => goal.id)))
          .orderBy(asc(goalMilestones.position))
      : []

  const clientGoals: ClientGoal[] = goals.map((goal) => ({
    id: goal.id,
    title: goal.title,
    description: goal.description,
    category: goal.category,
    progress: goal.progress,
    status: goal.status,
    targetDate: goal.targetDate ? goal.targetDate.toISOString() : null,
    milestones: milestones
      .filter((milestone) => milestone.goalId === goal.id)
      .map((milestone) => ({
        id: milestone.id,
        title: milestone.title,
        targetDate: milestone.targetDate ? milestone.targetDate.toISOString() : null,
        completed: milestone.completed,
      })),
  }))

  return (
    <div>
      <PageHeader
        eyebrow="Outcomes"
        title="Goals"
        description="Long-term outcomes broken into milestones, with progress you can trust."
      />
      <GoalsView goals={clientGoals} />
    </div>
  )
}
