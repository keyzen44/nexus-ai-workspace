'use client'

import { create } from 'zustand'

type UiState = {
  sidebarCollapsed: boolean
  mobileNavOpen: boolean
  commandOpen: boolean
  quickTaskOpen: boolean
  aiPanelOpen: boolean
  toggleSidebar: () => void
  setMobileNav: (open: boolean) => void
  setCommandOpen: (open: boolean) => void
  setQuickTaskOpen: (open: boolean) => void
  setAiPanelOpen: (open: boolean) => void
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  mobileNavOpen: false,
  commandOpen: false,
  quickTaskOpen: false,
  aiPanelOpen: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileNav: (open) => set({ mobileNavOpen: open }),
  setCommandOpen: (open) => set({ commandOpen: open }),
  setQuickTaskOpen: (open) => set({ quickTaskOpen: open }),
  setAiPanelOpen: (open) => set({ aiPanelOpen: open }),
}))
