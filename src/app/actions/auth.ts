'use server'

import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users, userSettings } from '@/lib/db/schema'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { createSession, destroyAllSessions, destroySession, getCurrentUser } from '@/lib/auth/session'
import { consumeToken, issueToken } from '@/lib/auth/tokens'
import { absoluteUrl, resetEmail, sendEmail, verificationEmail } from '@/lib/email'
import { rateLimit } from '@/lib/rate-limit'
import { ensureDefaultAutomations } from '@/lib/services/automations'
import { logActivity } from '@/lib/services/activity'
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from '@/lib/validation/auth'
import { clientIp, fail, handleError, ok, userAgent, type ActionResult } from './helpers'

export type AuthState = ActionResult<{ devLink?: string; message?: string }> | null

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  try {
    const ip = await clientIp()
    rateLimit(`register:${ip}`, 8, 10 * 60_000)

    const parsed = registerSchema.parse({
      name: formData.get('name'),
      email: formData.get('email'),
      password: formData.get('password'),
    })

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, parsed.email)).limit(1)
    if (existing.length > 0) {
      return fail('An account with this email already exists. Try signing in instead.', {
        fieldErrors: { email: ['This email is already registered.'] },
      })
    }

    const passwordHash = await hashPassword(parsed.password)
    const [user] = await db
      .insert(users)
      .values({ email: parsed.email, name: parsed.name, passwordHash })
      .returning()

    await db.insert(userSettings).values({ userId: user.id })
    await ensureDefaultAutomations(user.id)
    await logActivity({ userId: user.id, entityType: 'settings', action: 'account_created', summary: 'Workspace created' })

    const { token } = await issueToken(user.id, 'EMAIL_VERIFICATION')
    const link = absoluteUrl(`/verify-email?token=${token}`)
    const email = verificationEmail(user.name, link)
    const delivery = await sendEmail({ to: user.email, ...email })

    await createSession(user.id, { ip, userAgent: await userAgent() })
    return ok({ devLink: delivery.preview ? link : undefined, message: 'Account created.' })
  } catch (error) {
    return handleError(error)
  }
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  try {
    const ip = await clientIp()
    const parsed = loginSchema.parse({
      email: formData.get('email'),
      password: formData.get('password'),
    })
    // Per-IP bucket stops credential spraying across many accounts; the
    // per-email bucket stops targeted brute force from rotating IPs.
    rateLimit(`login-ip:${ip}`, 30, 10 * 60_000)
    rateLimit(`login:${ip}:${parsed.email}`, 8, 10 * 60_000)

    const [user] = await db.select().from(users).where(eq(users.email, parsed.email)).limit(1)
    // Constant-ish work whether or not the account exists.
    const valid = user ? await verifyPassword(parsed.password, user.passwordHash) : await verifyPassword(parsed.password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv')
    if (!user || !valid) {
      return fail('Incorrect email or password.', { code: 'INVALID_CREDENTIALS' })
    }

    // Rotate any session already present in this browser (prevents session
    // fixation and stale cookies) before issuing a fresh token.
    await destroySession()
    await createSession(user.id, { ip, userAgent: await userAgent() })
    return ok({ message: 'Signed in.' })
  } catch (error) {
    return handleError(error)
  }
}

export async function logoutAction() {
  await destroySession()
  redirect('/login')
}

export async function forgotPasswordAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  try {
    const ip = await clientIp()
    rateLimit(`forgot:${ip}`, 5, 15 * 60_000)
    const { email } = forgotPasswordSchema.parse({ email: formData.get('email') })

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
    // Always return the same response to avoid account enumeration.
    if (!user) {
      return ok({ message: 'If an account exists for that email, a reset link is on its way.' })
    }

    const { token } = await issueToken(user.id, 'PASSWORD_RESET')
    const link = absoluteUrl(`/reset-password?token=${token}`)
    const delivery = await sendEmail({ to: user.email, ...resetEmail(user.name, link) })

    return ok({
      message: 'If an account exists for that email, a reset link is on its way.',
      devLink: delivery.preview ? link : undefined,
    })
  } catch (error) {
    return handleError(error)
  }
}

export async function resetPasswordAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  try {
    const ip = await clientIp()
    rateLimit(`reset:${ip}`, 10, 15 * 60_000)
    const parsed = resetPasswordSchema.parse({
      token: formData.get('token'),
      password: formData.get('password'),
    })

    const record = await consumeToken(parsed.token, 'PASSWORD_RESET')
    if (!record) return fail('This reset link is invalid or has expired. Request a new one.', { code: 'INVALID_TOKEN' })

    await db
      .update(users)
      .set({ passwordHash: await hashPassword(parsed.password), updatedAt: new Date() })
      .where(eq(users.id, record.userId))
    await destroyAllSessions(record.userId)
    await logActivity({ userId: record.userId, entityType: 'settings', action: 'password_reset', summary: 'Password reset completed' })

    return ok({ message: 'Password updated. You can sign in now.' })
  } catch (error) {
    return handleError(error)
  }
}

export async function verifyEmailAction(token: string): Promise<ActionResult> {
  try {
    rateLimit(`verify:${token.slice(0, 12)}`, 10, 60_000)
    const record = await consumeToken(token, 'EMAIL_VERIFICATION')
    if (!record) return fail('This verification link is invalid or has expired.')
    await db.update(users).set({ emailVerified: new Date(), updatedAt: new Date() }).where(eq(users.id, record.userId))
    return ok()
  } catch (error) {
    return handleError(error)
  }
}

export async function resendVerificationAction(): Promise<AuthState> {
  try {
    const user = await getCurrentUser()
    if (!user) return fail('Sign in first.', { code: 'UNAUTHORIZED' })
    if (user.emailVerified) return ok({ message: 'Your email is already verified.' })
    rateLimit(`resend-verify:${user.id}`, 3, 15 * 60_000)

    const { token } = await issueToken(user.id, 'EMAIL_VERIFICATION')
    const link = absoluteUrl(`/verify-email?token=${token}`)
    const delivery = await sendEmail({ to: user.email, ...verificationEmail(user.name, link) })
    return ok({ message: 'Verification email sent.', devLink: delivery.preview ? link : undefined })
  } catch (error) {
    return handleError(error)
  }
}

export async function completeOnboardingAction() {
  const user = await getCurrentUser()
  if (!user) return fail('Sign in first.')
  await logActivity({ userId: user.id, entityType: 'settings', action: 'onboarding', summary: 'Reviewed onboarding' })
  return ok()
}

export async function deleteAccountAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  try {
    const user = await getCurrentUser()
    if (!user) return fail('Sign in first.', { code: 'UNAUTHORIZED' })
    if (formData.get('confirm') !== 'DELETE') {
      return fail('Type DELETE to confirm account removal.')
    }
    const password = String(formData.get('password') ?? '')
    const [row] = await db.select().from(users).where(eq(users.id, user.id)).limit(1)
    if (!row || !(await verifyPassword(password, row.passwordHash))) {
      return fail('Password is incorrect.')
    }
    if (row.isDemo) return fail('The shared demo account cannot be deleted.')
    await db.delete(users).where(eq(users.id, user.id))
    await destroySession()
    return ok({ message: 'Account deleted.' })
  } catch (error) {
    return handleError(error)
  }
}

export async function revokeOtherSessionsAction() {
  try {
    const user = await getCurrentUser()
    if (!user) return fail('Sign in first.', { code: 'UNAUTHORIZED' })
    await destroyAllSessions(user.id)
    await createSession(user.id, { ip: await clientIp(), userAgent: await userAgent() })
    return ok({ message: 'All other sessions signed out.' })
  } catch (error) {
    return handleError(error)
  }
}

export async function checkEmailAvailable(email: string) {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email.toLowerCase())))
    .limit(1)
  return !row
}
