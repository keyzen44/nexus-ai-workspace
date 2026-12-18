'use client'

import { useActionState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, ArrowRight, Mail, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { loginAction, type AuthState } from '@/app/actions/auth'
import { AuthFormShell } from '@/components/auth-form-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { safeNextPath } from '@/lib/safe-path'

const initialState: AuthState = null

export function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextPath = safeNextPath(searchParams.get('next'))
  const resetDone = searchParams.get('reset') === '1'
  const [state, action, pending] = useActionState(loginAction, initialState)

  useEffect(() => {
    if (state?.ok) {
      toast.success('Welcome back')
      router.replace(nextPath)
      router.refresh()
    }
  }, [state, router, nextPath])

  return (
    <AuthFormShell
      title="Sign in to NEXUS"
      subtitle="Continue where you left off — your tasks, schedule and AI briefing are waiting."
      footer={
        <div className="flex flex-col gap-2">
          <p>
            New here?{' '}
            <Link href="/register" className="font-medium text-[rgb(var(--accent))] hover:underline">
              Create an account
            </Link>
          </p>
          <div className="rounded-lg border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--surface)/0.6)] px-3 py-2 text-[12px]">
            <span className="font-medium text-[rgb(var(--foreground))]">Demo workspace</span> — email{' '}
            <span className="font-mono">demo@nexus.ai</span> · password <span className="font-mono">nexus-demo-2026</span>
          </div>
        </div>
      }
    >
      <form action={action} className="space-y-4" noValidate>
        {resetDone && (
          <div className="flex items-center gap-2 rounded-lg border border-[rgb(var(--success)/0.3)] bg-[rgb(var(--success)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--success))]">
            Password updated — sign in with your new password.
          </div>
        )}
        {state && !state.ok && (
          <div className="flex items-start gap-2 rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--error))]" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
            <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@workspace.com" className="pl-9" required />
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-[12px] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--accent))]">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
            <Input id="password" name="password" type="password" autoComplete="current-password" placeholder="••••••••••" className="pl-9" required />
          </div>
        </div>
        <Button type="submit" className="w-full" loading={pending}>
          Sign in <ArrowRight className="h-4 w-4" />
        </Button>
      </form>
    </AuthFormShell>
  )
}
