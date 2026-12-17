'use server'

import { revalidatePath } from 'next/cache'
import * as notificationService from '@/lib/services/notifications'
import { ok, withUser } from './helpers'

export async function markNotificationsReadAction(ids: string[]) {
  return withUser(async (user) => {
    await notificationService.markRead(user.id, ids)
    revalidatePath('/overview')
    return ok()
  })
}

export async function markAllNotificationsReadAction() {
  return withUser(async (user) => {
    await notificationService.markAllRead(user.id)
    revalidatePath('/overview')
    return ok()
  })
}

export async function deleteNotificationAction(id: string) {
  return withUser(async (user) => {
    const deleted = await notificationService.deleteNotification(user.id, id)
    revalidatePath('/overview')
    return deleted ? ok() : ok()
  })
}
