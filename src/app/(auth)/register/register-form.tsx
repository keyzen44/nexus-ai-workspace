'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, ArrowRight, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { registerAction, type AuthState } from '@/app/actions/auth'
import { AuthFormShell } from '@/components/auth-form-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { passwordIssues } from '@/lib/auth/password'

const initialState: AuthState = null

export function RegisterForm() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [state, action, pending] = useActionState(registerAction, initialState)
  const issues = password ? passwordIssues(password) : []

  useEffect(() => {
    if (state?.ok) {
      toast.success('Workspace created — welcome to NEXUS')
      router.replace('/overview')
      router.refresh()
    }
  }, [state, router])

  return (
    <AuthFormShell
      title="Create your workspace"
      subtitle="One account for tasks, projects, notes, goals, calendar and your AI assistant."
      footer={
        <p>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-[rgb(var(--accent))] hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <form action={action} className="space-y-4" noValidate>
        {state && !state.ok && (
          <div className="flex items-start gap-2 rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.1)] px-3 py-2 text-[12.5px] text-[rgb(var(--error))]" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" name="name" autoComplete="name" placeholder="Alex Morgan" required />
          {state && !state.ok && state.fieldErrors?.name && (
            <p className="text-[12px] text-[rgb(var(--error))]">{state.fieldErrors.name[0]}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@workspace.com" required />
          {state && !state.ok && state.fieldErrors?.email && (
            <p className="text-[12px] text-[rgb(var(--error))]">{state.fieldErrors.email[0]}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 10 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <ul className="grid grid-cols-1 gap-1 pt-1 text-[11.5px] sm:grid-cols-2">
            {[
              { ok: password.length >= 10, label: '10+ characters' },
              { ok: /[a-zA-Z]/.test(password), label: 'A letter' },
              { ok: /[0-9]/.test(password), label: 'A number' },
              { ok: password.length > 0 && issues.length === 0, label: 'Not a common password' },
            ].map((rule) => (
              <li key={rule.label} className={rule.ok ? 'flex items-center gap-1.5 text-[rgb(var(--success))]' : 'flex items-center gap-1.5 text-[rgb(var(--muted-foreground))]'}>
                {rule.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                {rule.label}
              </li>
            ))}
          </ul>
        </div>
        <Button type="submit" className="w-full" loading={pending} disabled={issues.length > 0}>
          Create workspace <ArrowRight className="h-4 w-4" />
        </Button>
        <p className="text-center text-[11px] leading-relaxed text-[rgb(var(--muted-foreground))]">
          By creating an account you agree to keep your workspace data accurate — every AI insight is generated from it.
        </p>
      </form>
    </AuthFormShell>
  )
}
