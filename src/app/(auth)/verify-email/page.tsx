'use client'

import { Suspense, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { BadgeCheck, Loader2, MailWarning } from 'lucide-react'
import { verifyEmailAction } from '@/app/actions/auth'
import { AuthFormShell } from '@/components/auth-form-shell'
import { Button } from '@/components/ui/button'

function VerifyEmailInner() {
  const params = useSearchParams()
  const token = params.get('token') ?? ''
  const [status, setStatus] = useState<'idle' | 'checking' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [pending, startTransition] = useTransition()
  const startedRef = useRef(false)

  useEffect(() => {
    // React strict mode runs effects twice in development; a verification token
    // is single-use, so make sure it is only submitted once.
    if (startedRef.current) return
    startedRef.current = true
    if (!token) {
      setStatus('error')
      setMessage('This verification link is missing its token.')
      return
    }
    setStatus('checking')
    startTransition(async () => {
      const result = await verifyEmailAction(token)
      if (result.ok) {
        setStatus('success')
      } else {
        setStatus('error')
        setMessage(result.error)
      }
    })
  }, [token])

  return (
    <AuthFormShell
      title="Email verification"
      subtitle="Confirming the address linked to your NEXUS workspace."
      footer={
        <Link href="/login" className="font-medium text-[rgb(var(--accent))] hover:underline">
          Continue to sign in
        </Link>
      }
    >
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        {status === 'checking' || pending ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--accent))]" />
            <p className="text-[13px] text-[rgb(var(--muted-foreground))]">Verifying your email…</p>
          </>
        ) : status === 'success' ? (
          <>
            <BadgeCheck className="h-8 w-8 text-[rgb(var(--success))]" />
            <p className="text-sm font-medium">Email verified</p>
            <p className="text-[13px] text-[rgb(var(--muted-foreground))]">Your account is fully activated.</p>
            <Button asChild variant="secondary" size="sm">
              <Link href="/overview">Go to workspace</Link>
            </Button>
          </>
        ) : (
          <>
            <MailWarning className="h-8 w-8 text-[rgb(var(--warning))]" />
            <p className="text-sm font-medium">We could not verify this link</p>
            <p className="text-[13px] text-[rgb(var(--muted-foreground))]">{message}</p>
            <Button asChild variant="secondary" size="sm">
              <Link href="/settings">Resend from settings</Link>
            </Button>
          </>
        )}
      </div>
    </AuthFormShell>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  )
}
