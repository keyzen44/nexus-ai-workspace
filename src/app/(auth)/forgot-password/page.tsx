'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, Mail } from 'lucide-react'
import { forgotPasswordAction, type AuthState } from '@/app/actions/auth'
import { AuthFormShell } from '@/components/auth-form-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<AuthState, FormData>(forgotPasswordAction, null)

  return (
    <AuthFormShell
      title="Reset your password"
      subtitle="We'll email you a secure link that expires in one hour."
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 font-medium text-[rgb(var(--accent))] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      }
    >
      <form action={action} className="space-y-4">
        {state && !state.ok && (
          <div className="flex items-start gap-2 rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--error))]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
          </div>
        )}
        {state?.ok && (
          <div className="space-y-2 rounded-lg border border-[rgb(var(--success)/0.3)] bg-[rgb(var(--success)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--success))]">
            <p>{state.data?.message}</p>
            {state.data?.devLink && (
              <p className="break-all text-[rgb(var(--muted-foreground))]">
                Development mode (no email provider configured) — open:{' '}
                <Link href={state.data.devLink} className="text-[rgb(var(--accent))] underline">
                  reset link
                </Link>
              </p>
            )}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Account email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
            <Input id="email" name="email" type="email" placeholder="you@workspace.com" className="pl-9" required />
          </div>
        </div>
        <Button type="submit" className="w-full" loading={pending}>
          Send reset link
        </Button>
      </form>
    </AuthFormShell>
  )
}
