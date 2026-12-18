import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { isDatabaseConfigured } from '@/lib/env'
import { SetupNotice } from '@/components/setup-notice'

export default async function Home() {
  if (!isDatabaseConfigured()) return <SetupNotice reason="DATABASE_URL is not configured." />
  const user = await getCurrentUser()
  redirect(user ? '/overview' : '/login')
}
