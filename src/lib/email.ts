import { serverEnv } from '@/lib/env'
import { escapeHtml } from '@/lib/security'

type EmailInput = { to: string; subject: string; html: string; text: string }

/**
 * Transactional email. Uses Resend when RESEND_API_KEY is configured.
 * Without a provider the message is written to the server log and — in
 * development — the actionable link is returned so the flow stays testable.
 * Email is never silently "sent".
 */
export async function sendEmail(input: EmailInput): Promise<{ delivered: boolean; preview?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  const isProduction = process.env.NODE_ENV === 'production'
  if (!apiKey) {
    // Action links contain single-use tokens: never write them to production
    // logs, and never return them to the browser outside development.
    console.info(`[email:not-configured] "${input.subject}" → ${input.to}`)
    if (!isProduction) console.info(input.text)
    return { delivered: false, preview: isProduction ? undefined : input.text }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? 'NEXUS AI <noreply@nexus.ai>',
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    })
    if (!res.ok) {
      console.error('[email] provider rejected message', res.status)
      return { delivered: false }
    }
    return { delivered: true }
  } catch (error) {
    console.error('[email] delivery failed', error instanceof Error ? error.message : error)
    return { delivered: false }
  }
}

export function verificationEmail(name: string, url: string) {
  const safeName = escapeHtml(name)
  return {
    subject: 'Verify your NEXUS AI email address',
    text: `Hi ${name}, confirm your email to activate NEXUS AI Workspace: ${url}`,
    html: `<p>Hi ${safeName},</p><p>Confirm your email to activate NEXUS AI Workspace:</p><p><a href="${url}">Verify email</a></p><p>This link expires in 24 hours.</p>`,
  }
}

export function resetEmail(name: string, url: string) {
  const safeName = escapeHtml(name)
  return {
    subject: 'Reset your NEXUS AI password',
    text: `Hi ${name}, reset your password here: ${url} (valid for 1 hour).`,
    html: `<p>Hi ${safeName},</p><p>Reset your password:</p><p><a href="${url}">Choose a new password</a></p><p>This link expires in 1 hour. If you didn't request it, ignore this email.</p>`,
  }
}

export function absoluteUrl(path: string) {
  return `${serverEnv.appUrl}${path}`
}
