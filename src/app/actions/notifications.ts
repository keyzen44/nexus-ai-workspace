'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import * as notificationService from '@/lib/services/notifications'
import { fail, ok, withUser } from './helpers'

const idsSchema = z.array(z.string().min(1).max(64)).min(1).max(100)

export async function markNotificationsReadAction(ids: string[]) {
  return withUser(async (user) => {
    const parsed = idsSchema.safeParse(ids)
    if (!parsed.success) return ok()
    await notificationService.markRead(user.id, parsed.data)
    revalidatePath('/overview')
    return ok()
  })
}

export async function markAllNotificationsReadAction() {
  return withUser(async (user) => {
    await notificationService.markAllRead(user.id)
    revalidatePath('/overview')
    revalidatePath('/notifications')
    return ok()
  })
}

export async function deleteNotificationAction(id: string) {
  return withUser(async (user) => {
    const parsed = z.string().min(1).max(64).safeParse(id)
    if (!parsed.success) return fail('Invalid notification.')
    const deleted = await notificationService.deleteNotification(user.id, parsed.data)
    revalidatePath('/overview')
    revalidatePath('/notifications')
    if (!deleted) return fail('That notification no longer exists.')
    return ok()
  })
}
