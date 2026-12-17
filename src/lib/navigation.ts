import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  NotebookPen,
  Settings,
  Sparkles,
  Target,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  description: string
  shortcut?: string
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/overview', icon: LayoutDashboard, description: 'Your workspace at a glance', shortcut: 'G O' },
  { label: 'My Tasks', href: '/tasks', icon: CheckSquare, description: 'Plan, prioritise and complete work', shortcut: 'G T' },
  { label: 'Projects', href: '/projects', icon: FolderKanban, description: 'Milestones and delivery tracking', shortcut: 'G P' },
  { label: 'AI Assistant', href: '/assistant', icon: Sparkles, description: 'NEXUS Intelligence chat', shortcut: 'G A' },
  { label: 'Smart Calendar', href: '/calendar', icon: CalendarDays, description: 'Schedule, events and focus blocks', shortcut: 'G C' },
  { label: 'Notes', href: '/notes', icon: NotebookPen, description: 'Rich-text knowledge base', shortcut: 'G N' },
  { label: 'Goals', href: '/goals', icon: Target, description: 'Long-term outcomes and milestones', shortcut: 'G G' },
  { label: 'Analytics', href: '/analytics', icon: BarChart3, description: 'Measured productivity trends', shortcut: 'G X' },
  { label: 'Automations', href: '/automations', icon: Workflow, description: 'Server-side workflow rules', shortcut: 'G W' },
  { label: 'Settings', href: '/settings', icon: Settings, description: 'Profile, preferences and data', shortcut: 'G S' },
]
