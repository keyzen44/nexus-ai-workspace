'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createProjectAction, updateProjectAction } from '@/app/actions/projects'

const formSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(120),
  description: z.string().trim().max(4000).optional(),
  status: z.enum(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
})

type FormValues = z.infer<typeof formSchema>

const COLORS = ['#6366F1', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#38BDF8', '#F472B6']

export function ProjectForm({
  project,
  onSuccess,
  onCancel,
}: {
  project?: { id: string; name: string; description: string | null; status: FormValues['status']; color: string; startDate: string | null; dueDate: string | null }
  onSuccess: (id?: string) => void
  onCancel: () => void
}) {
  const [pending, startTransition] = useTransition()
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: project?.name ?? '',
      description: project?.description ?? '',
      status: project?.status ?? 'ACTIVE',
      color: project?.color ?? '#6366F1',
      startDate: project?.startDate ? project.startDate.slice(0, 10) : '',
      dueDate: project?.dueDate ? project.dueDate.slice(0, 10) : '',
    },
  })

  const color = watch('color')
  const status = watch('status')

  const onSubmit = (values: FormValues) => {
    startTransition(async () => {
      const payload = {
        name: values.name,
        description: values.description || null,
        status: values.status,
        color: values.color,
        startDate: values.startDate ? new Date(`${values.startDate}T09:00:00`).toISOString() : null,
        dueDate: values.dueDate ? new Date(`${values.dueDate}T17:00:00`).toISOString() : null,
      }
      const result = project ? await updateProjectAction(project.id, payload) : await createProjectAction(payload)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(project ? 'Project updated' : 'Project created')
      onSuccess(result.data?.id)
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="project-name">Name</Label>
        <Input id="project-name" {...register('name')} placeholder="Portfolio redesign" />
        {errors.name && <p className="text-[12px] text-[rgb(var(--error))]">{errors.name.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="project-description">Description</Label>
        <Textarea id="project-description" {...register('description')} placeholder="What does success look like?" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Status</Label>
          <Select value={status} onValueChange={(value) => setValue('status', value as FormValues['status'])}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((value) => (
                <SelectItem key={value} value={value}>{value.replace('_', ' ').toLowerCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Colour</Label>
          <div className="flex h-10 items-center gap-1.5">
            {COLORS.map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`Colour ${value}`}
                onClick={() => setValue('color', value)}
                className="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110"
                style={{ background: value, borderColor: color === value ? 'rgb(var(--foreground))' : 'transparent' }}
              />
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-start">Start date</Label>
          <Input id="project-start" type="date" {...register('startDate')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-due">Due date</Label>
          <Input id="project-due" type="date" {...register('dueDate')} />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>Cancel</Button>
        <Button type="submit" loading={pending}>{project ? 'Save changes' : 'Create project'}</Button>
      </div>
    </form>
  )
}
