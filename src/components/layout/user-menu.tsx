'use client'

import Link from 'next/link'
import { BarChart3, LogOut, Settings, Sparkles, UserRound } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { initials } from '@/lib/utils'
import { logoutAction } from '@/app/actions/auth'

export function UserMenu({ name, email, verified }: { name: string; email: string; verified: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--accent)/0.5)]" aria-label="Account menu">
          <Avatar>
            <AvatarFallback>{initials(name)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Signed in</DropdownMenuLabel>
        <div className="px-2.5 pb-2">
          <p className="truncate text-[13px] font-medium">{name}</p>
          <p className="truncate text-[11.5px] text-[rgb(var(--muted-foreground))]">{email}</p>
          <p className="mt-1 text-[10.5px] text-[rgb(var(--muted-foreground))]">
            {verified ? '✓ Email verified' : 'Email not verified'}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings"><UserRound /> Profile</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=appearance"><Settings /> Appearance</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/assistant"><Sparkles /> AI Assistant</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/analytics"><BarChart3 /> Analytics</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={logoutAction}>
          <DropdownMenuItem asChild destructive>
            <button type="submit" className="w-full">
              <LogOut /> Log out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
