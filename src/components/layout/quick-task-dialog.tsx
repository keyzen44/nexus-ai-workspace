'use client'

import { useRouter } from 'next/navigation'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { TaskForm } from '@/components/tasks/task-form'
import { useUiStore } from '@/lib/stores/ui-store'

export function QuickTaskDialog({ projects }: { projects: { id: string; name: string; color: string }[] }) {
  const open = useUiStore((state) => state.quickTaskOpen)
  const setOpen = useUiStore((state) => state.setQuickTaskOpen)
  const router = useRouter()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a task</DialogTitle>
          <DialogDescription>Capture work instantly. Use natural language and review the extracted fields before saving.</DialogDescription>
        </DialogHeader>
        <TaskForm
          projects={projects}
          onSuccess={() => {
            setOpen(false)
            router.refresh()
          }}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
