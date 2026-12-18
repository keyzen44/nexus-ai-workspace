'use client'

import { useEffect, useState } from 'react'

export function Greeting({ name }: { name: string }) {
  const [greeting, setGreeting] = useState('Welcome back')

  useEffect(() => {
    const hour = new Date().getHours()
    setGreeting(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening')
  }, [])

  return (
    <span>
      {greeting}, {name.split(' ')[0]} <span aria-hidden>👋</span>
    </span>
  )
}
