'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { ChevronsLeft, ChevronsRight, LogOut, Sparkles, X } from 'lucide-react'
import { NAV_ITEMS } from '@/lib/navigation'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { cn, initials } from '@/lib/utils'
import { useUiStore } from '@/lib/stores/ui-store'
import { logoutAction } from '@/app/actions/auth'

export function Sidebar({
  user,
  unread,
}: {
  user: { name: string; email: string }
  unread: number
}) {
  const pathname = usePathname()
  const collapsed = useUiStore((state) => state.sidebarCollapsed)
  const toggleSidebar = useUiStore((state) => state.toggleSidebar)
  const mobileOpen = useUiStore((state) => state.mobileNavOpen)
  const setMobileNav = useUiStore((state) => state.setMobileNav)
  const setCommandOpen = useUiStore((state) => state.setCommandOpen)
  const setAiPanelOpen = useUiStore((state) => state.setAiPanelOpen)

  const content = (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center px-4', collapsed ? 'justify-center' : 'justify-between')}>
        {collapsed ? (
          <Link href="/overview" aria-label="NEXUS home">
            <Brand compact />
          </Link>
        ) : (
          <Brand />
        )}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden lg:inline-flex"
            onClick={toggleSidebar}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileNav(false)} aria-label="Close navigation">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-2" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
          const link = (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileNav(false)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                active
                  ? 'bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--foreground))]'
                  : 'text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted)/0.6)] hover:text-[rgb(var(--foreground))]',
                collapsed && 'justify-center px-0',
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[rgb(var(--accent))] to-[rgb(var(--accent-2))]"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
              <item.icon className={cn('h-[17px] w-[17px] shrink-0', active && 'text-[rgb(var(--accent))]')} />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {!collapsed && item.label === 'AI Assistant' && (
                <span className="ml-auto rounded-full border border-[rgb(var(--accent-2)/0.35)] bg-[rgb(var(--accent-2)/0.15)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[rgb(var(--foreground))]">
                  AI
                </span>
              )}
              {!collapsed && item.label === 'Overview' && unread > 0 && (
                <span className="ml-auto rounded-full bg-[rgb(var(--error))] px-1.5 py-0.5 text-[10px] font-semibold text-white">{unread}</span>
              )}
            </Link>
          )

          return collapsed ? (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            link
          )
        })}
      </nav>

      <div className="space-y-2 border-t border-[rgb(var(--border)/0.1)] p-3">
        {!collapsed ? (
          <button
            type="button"
            onClick={() => setAiPanelOpen(true)}
            className="group flex w-full items-center gap-3 rounded-xl border border-[rgb(var(--accent)/0.25)] bg-gradient-to-r from-[rgb(var(--accent)/0.16)] to-[rgb(var(--accent-2)/0.12)] px-3 py-2.5 text-left transition-colors hover:border-[rgb(var(--accent)/0.45)]"
          >
            <Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" />
            <span className="flex-1">
              <span className="block text-[12.5px] font-medium">NEXUS Intelligence</span>
              <span className="block text-[11px] text-[rgb(var(--muted-foreground))]">Ask about your workspace</span>
            </span>
          </button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="w-full" onClick={() => setAiPanelOpen(true)} aria-label="Open AI panel">
                <Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">NEXUS Intelligence</TooltipContent>
          </Tooltip>
        )}

        <div className={cn('flex items-center gap-2 rounded-xl border border-[rgb(var(--border)/0.1)] bg-[rgb(var(--surface)/0.5)] p-2', collapsed && 'justify-center')}>
          <Avatar className="h-8 w-8">
            <AvatarFallback>{initials(user.name)}</AvatarFallback>
          </Avatar>
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium leading-tight">{user.name}</p>
                <p className="truncate text-[11px] text-[rgb(var(--muted-foreground))]">{user.email}</p>
              </div>
              <form action={logoutAction}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button type="submit" variant="ghost" size="icon-sm" aria-label="Log out">
                      <LogOut className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Log out</TooltipContent>
                </Tooltip>
              </form>
            </>
          )}
        </div>

        {!collapsed && (
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] text-[rgb(var(--muted-foreground))] transition-colors hover:text-[rgb(var(--foreground))]"
          >
            <span>Command palette</span>
            <kbd className="rounded border border-[rgb(var(--border)/0.18)] bg-[rgb(var(--muted)/0.7)] px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
          </button>
        )}
      </div>
    </div>
  )

  return (
    <>
      <aside
        className={cn(
          'fixed left-0 top-0 z-40 hidden h-screen border-r border-[rgb(var(--border)/0.1)] bg-[rgb(var(--background)/0.72)] backdrop-blur-xl transition-[width] duration-300 lg:block',
          collapsed ? 'w-[76px]' : 'w-[248px]',
        )}
      >
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileNav(false)} aria-label="Close navigation" />
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="absolute left-0 top-0 h-full w-[272px] border-r border-[rgb(var(--border)/0.12)] bg-[rgb(var(--background))]"
          >
            {content}
          </motion.aside>
        </div>
      )}
    </>
  )
}
