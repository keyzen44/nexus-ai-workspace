'use client'

import { useEffect } from 'react'
import { useTheme } from 'next-themes'

/**
 * Applies the theme and accent colour stored in the database for this user.
 * next-themes keeps the instant no-flash value in localStorage; this keeps a
 * signed-in user's choice consistent across browsers and devices.
 */
export function ThemeSync({ theme, accent }: { theme: string; accent: string }) {
  const { setTheme } = useTheme()

  useEffect(() => {
    if (theme === 'light' || theme === 'dark' || theme === 'system') setTheme(theme)
  }, [theme, setTheme])

  useEffect(() => {
    document.documentElement.dataset.accent = accent
  }, [accent])

  return null
}
