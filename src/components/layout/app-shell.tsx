'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Sidebar } from './sidebar'
import { Topbar } from './topbar'
import { CommandPalette } from './command-palette'
import { QuickTaskDialog } from './quick-task-dialog'
import { AiPanel } from './ai-panel'
import { useUiStore } from '@/lib/stores/ui-store'

export function AppShell({
  user,
  unread,
  projects,
  aiConfigured,
  children,
}: {
  user: { name: string; email: string; verified: boolean }
  unread: number
  projects: { id: string; name: string; color: string }[]
  aiConfigured: boolean
  children: React.ReactNode
}) {
  const collapsed = useUiStore((state) => state.sidebarCollapsed)
  const setCommandOpen = useUiStore((state) => state.setCommandOpen)
  const router = useRouter()

  // G-prefixed navigation shortcuts (⌘K opens the palette).
  useEffect(() => {
    let pendingG = false
    let timer: ReturnType<typeof setTimeout>

    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (target?.isContentEditable) return

      if (event.key.toLowerCase() === 'g') {
        pendingG = true
        clearTimeout(timer)
        timer = setTimeout(() => (pendingG = false), 900)
        return
      }
      if (pendingG) {
        const routes: Record<string, string> = {
          o: '/overview',
          t: '/tasks',
          p: '/projects',
          a: '/assistant',
          c: '/calendar',
          n: '/notes',
          g: '/goals',
          x: '/analytics',
          w: '/automations',
          s: '/settings',
        }
        const destination = routes[event.key.toLowerCase()]
        pendingG = false
        if (destination) {
          event.preventDefault()
          router.push(destination)
        }
      }
    }

    window.addEventListener('keydown', handler)
    return () => {
      window.removeEventListener('keydown', handler)
      clearTimeout(timer)
    }
  }, [router, setCommandOpen])

  return (
    <div className="relative min-h-screen">
      <div className="app-gradient pointer-events-none fixed inset-0 -z-10" />
      <Sidebar user={user} unread={unread} />
      <div className={collapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]'} style={{ transition: 'padding-left 300ms' }}>
        <Topbar user={user} />
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 lg:px-6">{children}</main>
      </div>
      <CommandPalette />
      <QuickTaskDialog projects={projects} />
      <AiPanel aiConfigured={aiConfigured} userName={user.name} />
    </div>
  )
}
