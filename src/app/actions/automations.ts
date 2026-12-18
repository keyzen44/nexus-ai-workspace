'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { automations } from '@/lib/db/schema'
import { ensureDefaultAutomations, listAutomations, runAutomationsForUser } from '@/lib/services/automations'
import { NotFoundError } from '@/lib/env'
import { z } from 'zod'
import { automationInputSchema } from '@/lib/validation/workspace'
import { rateLimit } from '@/lib/rate-limit'
import { ok, withUser } from './helpers'

export async function createAutomationAction(input: unknown) {
  return withUser(async (user) => {
    const data = automationInputSchema.parse(input)
    const [row] = await db
      .insert(automations)
      .values({
        userId: user.id,
        name: data.name,
        description: data.description,
        trigger: data.trigger,
        triggerConfig: data.triggerConfig,
        action: data.action,
        actionConfig: data.actionConfig,
        enabled: data.enabled,
      })
      .returning()
    revalidatePath('/automations')
    return ok(row)
  })
}

export async function updateAutomationAction(id: string, input: unknown) {
  return withUser(async (user) => {
    const data = automationInputSchema.partial().parse(input)
    const [row] = await db
      .update(automations)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(automations.id, id), eq(automations.userId, user.id)))
      .returning()
    if (!row) throw new NotFoundError('Automation not found.')
    revalidatePath('/automations')
    return ok(row)
  })
}

export async function toggleAutomationAction(id: string, enabled: boolean) {
  return withUser(async (user) => {
    const parsedId = z.string().min(1).max(64).parse(id)
    const parsedEnabled = z.boolean().parse(enabled)
    const [row] = await db
      .update(automations)
      .set({ enabled: parsedEnabled, updatedAt: new Date() })
      .where(and(eq(automations.id, parsedId), eq(automations.userId, user.id)))
      .returning()
    if (!row) throw new NotFoundError('Automation not found.')
    revalidatePath('/automations')
    return ok(row)
  })
}

export async function deleteAutomationAction(id: string) {
  return withUser(async (user) => {
    const parsedId = z.string().min(1).max(64).parse(id)
    await db.delete(automations).where(and(eq(automations.id, parsedId), eq(automations.userId, user.id)))
    revalidatePath('/automations')
    return ok()
  })
}

export async function runAutomationsAction() {
  return withUser(async (user) => {
    rateLimit(`automations:run:${user.id}`, 10, 5 * 60_000)
    const summary = await runAutomationsForUser(user.id)
    revalidatePath('/automations')
    revalidatePath('/notifications')
    return ok(summary)
  })
}

export async function restoreDefaultAutomationsAction() {
  return withUser(async (user) => {
    const existing = await listAutomations(user.id)
    if (existing.length > 0) return ok({ created: 0 })
    await ensureDefaultAutomations(user.id)
    revalidatePath('/automations')
    return ok({ created: 4 })
  })
}
