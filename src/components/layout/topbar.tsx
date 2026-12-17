'use client'

import { Menu, Plus, Search, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { NotificationsMenu } from './notifications-menu'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'
import { useUiStore } from '@/lib/stores/ui-store'

export function Topbar({ user }: { user: { name: string; email: string; verified: boolean } }) {
  const setCommandOpen = useUiStore((state) => state.setCommandOpen)
  const setQuickTask = useUiStore((state) => state.setQuickTaskOpen)
  const setAiPanelOpen = useUiStore((state) => state.setAiPanelOpen)
  const setMobileNav = useUiStore((state) => state.setMobileNav)

  return (
    <header className="sticky top-0 z-30 border-b border-[rgb(var(--border)/0.08)] bg-[rgb(var(--background)/0.72)] backdrop-blur-xl">
      <div className="flex h-16 items-center gap-2 px-4 lg:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation">
          <Menu className="h-4 w-4" />
        </Button>

        <button
          onClick={() => setCommandOpen(true)}
          className="group flex h-9 flex-1 max-w-md items-center gap-2 rounded-lg border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--surface)/0.6)] px-3 text-left text-[13px] text-[rgb(var(--muted-foreground))] transition-colors hover:border-[rgb(var(--border)/0.24)]"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 truncate">Search workspace…</span>
          <kbd className="hidden rounded border border-[rgb(var(--border)/0.18)] bg-[rgb(var(--muted)/0.6)] px-1.5 py-0.5 font-mono text-[10px] sm:block">⌘K</kbd>
        </button>

        <div className="ml-auto flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="secondary" onClick={() => setQuickTask(true)} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New task</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Quick task capture</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={() => setAiPanelOpen(true)} aria-label="Open NEXUS Intelligence">
                <Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>NEXUS Intelligence</TooltipContent>
          </Tooltip>
          <NotificationsMenu />
          <ThemeToggle />
          <UserMenu name={user.name} email={user.email} verified={user.verified} />
        </div>
      </div>
    </header>
  )
}
