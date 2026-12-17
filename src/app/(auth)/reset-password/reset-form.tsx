'use client'

import { useActionState, useEffect } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { AlertCircle, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { resetPasswordAction, type AuthState } from '@/app/actions/auth'
import { AuthFormShell } from '@/components/auth-form-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function ResetPasswordForm() {
  const params = useSearchParams()
  const router = useRouter()
  const token = params.get('token') ?? ''
  const [state, action, pending] = useActionState<AuthState, FormData>(resetPasswordAction, null)

  useEffect(() => {
    if (state?.ok) {
      toast.success('Password updated')
      router.replace('/login?reset=1')
    }
  }, [state, router])

  return (
    <AuthFormShell
      title="Choose a new password"
      subtitle="Your other sessions will be signed out for security."
      footer={
        <Link href="/login" className="font-medium text-[rgb(var(--accent))] hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form action={action} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        {!token && (
          <div className="rounded-lg border border-[rgb(var(--warning)/0.3)] bg-[rgb(var(--warning)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--warning))]">
            This link is missing its token. Request a new reset email.
          </div>
        )}
        {state && !state.ok && (
          <div className="flex items-start gap-2 rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--error))]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
            <Input id="password" name="password" type="password" autoComplete="new-password" placeholder="At least 10 characters" className="pl-9" required />
          </div>
        </div>
        <Button type="submit" className="w-full" loading={pending} disabled={!token}>
          Update password
        </Button>
      </form>
    </AuthFormShell>
  )
}
