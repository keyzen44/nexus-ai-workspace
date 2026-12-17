'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { MailWarning, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { resendVerificationAction } from '@/app/actions/auth'

export function VerifyEmailBanner({ verified }: { verified: boolean }) {
  const [dismissed, setDismissed] = useState(false)
  const [devLink, setDevLink] = useState<string | undefined>()
  const [pending, startTransition] = useTransition()

  if (verified || dismissed) return null

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[rgb(var(--warning)/0.28)] bg-[rgb(var(--warning)/0.08)] px-3 py-2 text-[12.5px] text-[rgb(var(--warning))]">
      <MailWarning className="h-4 w-4 shrink-0" />
      <span className="flex-1">Verify your email address to secure your workspace.</span>
      {devLink && (
        <Link href={devLink} className="underline">
          Open verification link (dev)
        </Link>
      )}
      <Button
        size="sm"
        variant="secondary"
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await resendVerificationAction()
            if (!result?.ok) {
              toast.error(result?.error ?? 'Could not send email.')
              return
            }
            setDevLink(result.data?.devLink)
            toast.success(result.data?.message ?? 'Verification email sent.')
          })
        }
      >
        Resend email
      </Button>
      <button onClick={() => setDismissed(true)} aria-label="Dismiss" className="rounded p-1 hover:bg-[rgb(var(--warning)/0.15)]">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
