import { headers } from 'next/headers'
import { ZodError } from 'zod'
import { AppError, UnauthorizedError } from '@/lib/env'
import { getCurrentUser, type SessionUser } from '@/lib/auth/session'

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string; code?: string; fieldErrors?: Record<string, string[]> }

export function ok(): ActionResult<undefined>
export function ok<T>(data: T): ActionResult<T>
export function ok<T>(data?: T): ActionResult<T> {
  return { ok: true, data } as ActionResult<T>
}

export function fail(error: string, options: { code?: string; fieldErrors?: Record<string, string[]> } = {}): ActionResult<never> {
  return { ok: false, error, ...options }
}

export function toFieldErrors(error: ZodError) {
  const fieldErrors: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form'
    fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message]
  }
  return fieldErrors
}

export function handleError(error: unknown): ActionResult<never> {
  if (error instanceof ZodError) {
    return fail('Please check the highlighted fields.', { fieldErrors: toFieldErrors(error) })
  }
  if (error instanceof AppError) {
    return fail(error.message, { code: error.code })
  }
  if (error instanceof Error && error.message !== 'UNAUTHORIZED') {
    // Never log raw messages: database errors embed query parameters (emails,
    // password hashes) and provider errors can embed prompts. Log the class and
    // driver code only — enough to correlate with the request log.
    const code = (error as { code?: unknown }).code
    console.error('[action]', error.name || 'Error', typeof code === 'string' ? code : '')
  }
  return fail('Something went wrong. Please try again.')
}

export async function requireSession(): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) throw new UnauthorizedError()
  return user
}

/** Wraps a mutation: authenticates, executes, and maps errors to a serialisable result. */
export async function withUser<T>(fn: (user: SessionUser) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    const user = await requireSession()
    return await fn(user)
  } catch (error) {
    return handleError(error)
  }
}

export async function clientIp() {
  const headerList = await headers()
  return (
    headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headerList.get('x-real-ip') ||
    'local'
  )
}

export async function userAgent() {
  const headerList = await headers()
  return headerList.get('user-agent')?.slice(0, 255) ?? null
}

export function formValue(formData: FormData, key: string) {
  const value = formData.get(key)
  return typeof value === 'string' ? value : ''
}

export function formBoolean(formData: FormData, key: string) {
  return formData.get(key) === 'on' || formData.get(key) === 'true'
}
