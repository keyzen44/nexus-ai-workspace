'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  activityLog,
  automations,
  calendarEvents,
  conversations,
  goals,
  noteFolders,
  notes,
  notifications,
  projects,
  tasks,
  userSettings,
  users,
} from '@/lib/db/schema'
import { createSession, destroyAllSessions, getSettings } from '@/lib/auth/session'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { issueToken } from '@/lib/auth/tokens'
import { absoluteUrl, sendEmail, verificationEmail } from '@/lib/email'
import { logActivity } from '@/lib/services/activity'
import { changePasswordSchema, settingsSchema } from '@/lib/validation/workspace'
import { z } from 'zod'
import { fail, ok, withUser } from './helpers'

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(254).transform((value) => value.toLowerCase()),
  // Required only when the address actually changes; a stolen session alone
  // must not be enough to move the account to another mailbox.
  currentPassword: z.string().max(200).optional(),
})

export async function updateProfileAction(input: unknown) {
  return withUser(async (user) => {
    const data = profileSchema.parse(input)
    let emailChanged = false

    if (data.email !== user.email) {
      if (!data.currentPassword) {
        return fail('Enter your current password to change your email address.', {
          fieldErrors: { currentPassword: ['Current password is required to change your email address.'] },
        })
      }
      const [account] = await db
        .select({ passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1)
      if (!account || !(await verifyPassword(data.currentPassword, account.passwordHash))) {
        return fail('Your current password is incorrect.', {
          fieldErrors: { currentPassword: ['Current password is incorrect.'] },
        })
      }
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email)).limit(1)
      if (existing.length > 0) {
        return fail('That email is already in use.', { fieldErrors: { email: ['That email is already in use.'] } })
      }
      emailChanged = true
    }

    const updated = await db
      .update(users)
      .set({
        name: data.name,
        email: data.email,
        ...(emailChanged ? { emailVerified: null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning({ id: users.id })
      .catch((error: unknown) => {
        if (typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === '23505') return []
        throw error
      })

    if (updated.length === 0) {
      // Unique-index race: another account claimed the address first.
      return fail('That email is already in use.', { fieldErrors: { email: ['That email is already in use.'] } })
    }

    let devLink: string | undefined
    if (emailChanged) {
      const { token } = await issueToken(user.id, 'EMAIL_VERIFICATION')
      const link = absoluteUrl(`/verify-email?token=${token}`)
      const delivery = await sendEmail({ to: data.email, ...verificationEmail(data.name, link) })
      devLink = delivery.preview ? link : undefined
    }

    await logActivity({ userId: user.id, entityType: 'settings', action: 'profile_updated', summary: 'Updated profile details' })
    revalidatePath('/settings')
    revalidatePath('/overview')
    return ok({
      message: emailChanged ? 'Profile updated. Confirm your new email address to verify it.' : 'Profile updated.',
      devLink,
    })
  })
}

export async function updateSettingsAction(input: unknown) {
  return withUser(async (user) => {
    const data = settingsSchema.parse(input)
    const { name, email, ...preferences } = data
    await getSettings(user.id)
    if (Object.keys(preferences).length > 0) {
      await db
        .update(userSettings)
        .set({ ...preferences, updatedAt: new Date() })
        .where(eq(userSettings.userId, user.id))
    }
    if (name || email) {
      const profile: { name?: string; email?: string; emailVerified?: Date | null } = {}
      if (name) profile.name = name
      let emailChanged = false
      if (email && email !== user.email) {
        const taken = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
        if (taken.length > 0) return fail('That email is already in use.')
        profile.email = email
        // A changed address must be re-verified — never inherit the old flag.
        profile.emailVerified = null
        emailChanged = true
      }
      if (Object.keys(profile).length > 0) {
        await db.update(users).set({ ...profile, updatedAt: new Date() }).where(eq(users.id, user.id))
      }
      if (emailChanged && profile.email) {
        const { token } = await issueToken(user.id, 'EMAIL_VERIFICATION')
        const link = absoluteUrl(`/verify-email?token=${token}`)
        await sendEmail({ to: profile.email, ...verificationEmail(name ?? user.name, link) })
      }
    }
    revalidatePath('/settings')
    revalidatePath('/overview')
    return ok({ message: 'Settings saved.' })
  })
}

export async function changePasswordAction(input: unknown) {
  return withUser(async (user) => {
    const data = changePasswordSchema.parse(input)
    const [row] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1)
    if (!row || !(await verifyPassword(data.currentPassword, row.passwordHash))) {
      return fail('Your current password is incorrect.', { fieldErrors: { currentPassword: ['Incorrect password.'] } })
    }
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(data.newPassword), updatedAt: new Date() })
      .where(eq(users.id, user.id))
    // Sign out every other device, then keep the current browser signed in.
    await destroyAllSessions(user.id)
    await createSession(user.id)
    await logActivity({ userId: user.id, entityType: 'settings', action: 'password_changed', summary: 'Changed account password' })
    return ok({ message: 'Password changed. Other devices were signed out.' })
  })
}

export async function exportWorkspaceAction() {
  return withUser(async (user) => {
    const [taskRows, projectRows, noteRows, folderRows, goalRows, eventRows, conversationRows, notificationRows, automationRows, settingsRows] =
      await Promise.all([
        db.select().from(tasks).where(eq(tasks.userId, user.id)),
        db.select().from(projects).where(eq(projects.userId, user.id)),
        db.select().from(notes).where(eq(notes.userId, user.id)),
        db.select().from(noteFolders).where(eq(noteFolders.userId, user.id)),
        db.select().from(goals).where(eq(goals.userId, user.id)),
        db.select().from(calendarEvents).where(eq(calendarEvents.userId, user.id)),
        db.select().from(conversations).where(eq(conversations.userId, user.id)),
        db.select().from(notifications).where(eq(notifications.userId, user.id)),
        db.select().from(automations).where(eq(automations.userId, user.id)),
        db.select().from(userSettings).where(eq(userSettings.userId, user.id)),
      ])

    const payload = {
      exportedAt: new Date().toISOString(),
      account: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
      settings: settingsRows[0] ?? null,
      tasks: taskRows,
      projects: projectRows,
      notes: noteRows,
      noteFolders: folderRows,
      goals: goalRows,
      calendarEvents: eventRows,
      conversations: conversationRows,
      notifications: notificationRows,
      automations: automationRows,
    }
    return ok({ json: JSON.stringify(payload, null, 2) })
  })
}

export async function deleteAllWorkspaceDataAction(confirmation: string) {
  return withUser(async (user) => {
    if (confirmation !== 'DELETE ALL DATA') {
      return fail('Type "DELETE ALL DATA" to confirm.')
    }
    await db.delete(tasks).where(eq(tasks.userId, user.id))
    await db.delete(projects).where(eq(projects.userId, user.id))
    await db.delete(notes).where(eq(notes.userId, user.id))
    await db.delete(noteFolders).where(eq(noteFolders.userId, user.id))
    await db.delete(goals).where(eq(goals.userId, user.id))
    await db.delete(calendarEvents).where(eq(calendarEvents.userId, user.id))
    await db.delete(conversations).where(eq(conversations.userId, user.id))
    await db.delete(notifications).where(eq(notifications.userId, user.id))
    await db.delete(automations).where(eq(automations.userId, user.id))
    await db.delete(activityLog).where(eq(activityLog.userId, user.id))
    for (const path of ['/overview', '/tasks', '/projects', '/notes', '/goals', '/calendar', '/analytics', '/automations']) {
      revalidatePath(path)
    }
    return ok({ message: 'All workspace data deleted.' })
  })
}

export async function setThemeAction(theme: 'dark' | 'light' | 'system') {
  return withUser(async (user) => {
    const parsed = z.enum(['dark', 'light', 'system']).parse(theme)
    await getSettings(user.id)
    await db.update(userSettings).set({ theme: parsed, updatedAt: new Date() }).where(eq(userSettings.userId, user.id))
    return ok()
  })
}

export async function markNotificationsReadForUser(userId: string) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId)))
}
