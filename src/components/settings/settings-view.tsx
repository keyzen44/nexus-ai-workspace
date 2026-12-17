'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  BadgeCheck,
  Bot,
  Database,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Moon,
  Palette,
  Save,
  ShieldAlert,
  Sun,
  Trash2,
  UserCog,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  changePasswordAction,
  deleteAllWorkspaceDataAction,
  exportWorkspaceAction,
  updateProfileAction,
  updateSettingsAction,
} from '@/app/actions/settings'
import { deleteAccountAction, revokeOtherSessionsAction } from '@/app/actions/auth'
import { cn, formatDate } from '@/lib/utils'

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80),
  email: z.string().trim().email('Enter a valid email.').max(254),
  currentPassword: z.string().max(200).optional(),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z.string().min(10, 'Use at least 10 characters.'),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })

export type SettingsValues = {
  theme: string
  accent: string
  timezone: string
  weekStartsOn: number
  workingHoursStart: string
  workingHoursEnd: string
  focusSessionMinutes: number
  dailyTaskGoal: number
  notificationsEnabled: boolean
  notifyDueSoon: boolean
  notifyOverdue: boolean
  notifyAutomations: boolean
  emailDigest: boolean
  aiTone: string
  aiVerbosity: string
  aiAutoSuggest: boolean
  aiDataAccess: boolean
  aiModel: string | null
}

const ACCENTS = [
  { value: 'indigo', label: 'Indigo', swatch: '#6366F1' },
  { value: 'violet', label: 'Violet', swatch: '#8B5CF6' },
  { value: 'emerald', label: 'Emerald', swatch: '#10B981' },
  { value: 'amber', label: 'Amber', swatch: '#F59E0B' },
]

export function SettingsView({
  user,
  settings,
  aiConfigured,
  envModel,
}: {
  user: { name: string; email: string; emailVerified: string | null; createdAt: string; isDemo: boolean }
  settings: SettingsValues
  aiConfigured: boolean
  envModel: string
}) {
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const [prefs, setPrefs] = useState(settings)
  const [saving, startSaving] = useTransition()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [dataOpen, setDataOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deletePassword, setDeletePassword] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.accent = settings.accent
  }, [settings.accent])

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, email: user.email },
  })
  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const persist = (patch: Partial<SettingsValues>, successMessage = 'Preferences saved') => {
    setPrefs((current) => ({ ...current, ...patch }))
    startSaving(async () => {
      const result = await updateSettingsAction(patch)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(successMessage)
      router.refresh()
    })
  }

  const applyTheme = (next: 'dark' | 'light' | 'system') => {
    setTheme(next)
    persist({ theme: next }, `Theme set to ${next}`)
  }

  const applyAccent = (accent: string) => {
    document.documentElement.dataset.accent = accent
    persist({ accent }, `Accent set to ${accent}`)
  }

  const saveProfile = profileForm.handleSubmit(async (values) => {
    const result = await updateProfileAction(values)
    if (!result.ok) {
      toast.error(result.error)
      if (result.fieldErrors?.email) profileForm.setError('email', { message: result.fieldErrors.email[0] })
      if (result.fieldErrors?.currentPassword) profileForm.setError('currentPassword', { message: result.fieldErrors.currentPassword[0] })
      return
    }
    profileForm.resetField('currentPassword')
    toast.success(result.data.message)
    router.refresh()
  })

  const savePassword = passwordForm.handleSubmit(async (values) => {
    const result = await changePasswordAction({ currentPassword: values.currentPassword, newPassword: values.newPassword })
    if (!result.ok) {
      toast.error(result.error)
      if (result.fieldErrors?.currentPassword) passwordForm.setError('currentPassword', { message: result.fieldErrors.currentPassword[0] })
      return
    }
    toast.success('Password changed')
    passwordForm.reset()
  })

  const exportData = async () => {
    const result = await exportWorkspaceAction()
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    const blob = new Blob([result.data.json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `nexus-workspace-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    toast.success('Workspace exported')
  }

  const deleteWorkspace = async () => {
    setDeleting(true)
    const result = await deleteAllWorkspaceDataAction(confirmText)
    setDeleting(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Workspace data deleted')
    setDataOpen(false)
    setConfirmText('')
    router.refresh()
  }

  const deleteAccount = async () => {
    setDeleting(true)
    const formData = new FormData()
    formData.set('confirm', confirmText)
    formData.set('password', deletePassword)
    const outcome = (await deleteAccountAction(undefined as never, formData)) as { ok: boolean; error?: string } | null
    setDeleting(false)
    if (!outcome?.ok) {
      toast.error(outcome?.error ?? 'Could not delete your account.')
      return
    }
    toast.success('Your account has been deleted.')
    router.push('/login')
  }

  const revokeSessions = async () => {
    const result = await revokeOtherSessionsAction()
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('All other sessions signed out')
  }

  return (
    <Tabs defaultValue="profile" className="space-y-4">
      <TabsList className="flex h-auto flex-wrap gap-1">
        <TabsTrigger value="profile"><UserCog className="mr-1.5 h-3.5 w-3.5" /> Profile</TabsTrigger>
        <TabsTrigger value="account"><KeyRound className="mr-1.5 h-3.5 w-3.5" /> Account</TabsTrigger>
        <TabsTrigger value="appearance"><Palette className="mr-1.5 h-3.5 w-3.5" /> Appearance</TabsTrigger>
        <TabsTrigger value="notifications">Notifications</TabsTrigger>
        <TabsTrigger value="ai"><Bot className="mr-1.5 h-3.5 w-3.5" /> AI</TabsTrigger>
        <TabsTrigger value="data"><Database className="mr-1.5 h-3.5 w-3.5" /> Data</TabsTrigger>
      </TabsList>

      <TabsContent value="profile">
        <Card className="max-w-2xl p-5">
          <h3 className="text-sm font-semibold">Profile</h3>
          <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">This is how you appear across your workspace.</p>
          <form onSubmit={saveProfile} className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Full name</Label>
              <Input id="profile-name" {...profileForm.register('name')} />
              {profileForm.formState.errors.name && <p className="text-[11px] text-[rgb(var(--error))]">{profileForm.formState.errors.name.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email</Label>
              <Input id="profile-email" type="email" {...profileForm.register('email')} />
              {profileForm.formState.errors.email && <p className="text-[11px] text-[rgb(var(--error))]">{profileForm.formState.errors.email.message}</p>}
              <p className="text-[11px] text-[rgb(var(--muted-foreground))]">
                {user.emailVerified
                  ? <span className="inline-flex items-center gap-1 text-[rgb(var(--success))]"><BadgeCheck className="h-3.5 w-3.5" /> Verified on {formatDate(user.emailVerified)}</span>
                  : 'Not verified yet — changing your email sends a fresh verification link.'}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-current-password">Current password</Label>
              <Input
                id="profile-current-password"
                type="password"
                autoComplete="current-password"
                placeholder="Required only when changing your email"
                {...profileForm.register('currentPassword')}
              />
              {profileForm.formState.errors.currentPassword && <p className="text-[11px] text-[rgb(var(--error))]">{profileForm.formState.errors.currentPassword.message}</p>}
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                {profileForm.formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save profile
              </Button>
              {user.isDemo && <Badge variant="violet">Demo account</Badge>}
            </div>
          </form>
          <Separator className="my-5" />
          <div className="grid gap-3 text-[12px] text-[rgb(var(--muted-foreground))] sm:grid-cols-2">
            <p>Account created<span className="mt-0.5 block text-[13px] text-[rgb(var(--foreground))]">{formatDate(user.createdAt)}</span></p>
            <p>Timezone<span className="mt-0.5 block text-[13px] text-[rgb(var(--foreground))]">{prefs.timezone}</span></p>
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="account">
        <div className="max-w-2xl space-y-4">
          <Card className="p-5">
            <h3 className="text-sm font-semibold">Change password</h3>
            <form onSubmit={savePassword} className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current password</Label>
                <Input id="current-password" type="password" autoComplete="current-password" {...passwordForm.register('currentPassword')} />
                {passwordForm.formState.errors.currentPassword && <p className="text-[11px] text-[rgb(var(--error))]">{passwordForm.formState.errors.currentPassword.message}</p>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-password">New password</Label>
                  <Input id="new-password" type="password" autoComplete="new-password" {...passwordForm.register('newPassword')} />
                  {passwordForm.formState.errors.newPassword && <p className="text-[11px] text-[rgb(var(--error))]">{passwordForm.formState.errors.newPassword.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password">Confirm password</Label>
                  <Input id="confirm-password" type="password" autoComplete="new-password" {...passwordForm.register('confirmPassword')} />
                  {passwordForm.formState.errors.confirmPassword && <p className="text-[11px] text-[rgb(var(--error))]">{passwordForm.formState.errors.confirmPassword.message}</p>}
                </div>
              </div>
              <Button type="submit" disabled={passwordForm.formState.isSubmitting}>Update password</Button>
            </form>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold">Sessions</h3>
            <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">Sign out every other device. Your current session stays active.</p>
            <Button variant="secondary" className="mt-3" onClick={revokeSessions}><LogOut className="h-4 w-4" /> Sign out other sessions</Button>
          </Card>

          <Card className="border-[rgb(var(--error)/0.3)] p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[rgb(var(--error))]"><ShieldAlert className="h-4 w-4" /> Delete account</h3>
            <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">
              Permanently removes your account, tasks, projects, notes, goals, events and conversations. This cannot be undone.
            </p>
            <Button variant="destructive" className="mt-3" onClick={() => setDeleteOpen(true)} disabled={user.isDemo}>
              <Trash2 className="h-4 w-4" /> Delete account
            </Button>
            {user.isDemo && <p className="mt-2 text-[11px] text-[rgb(var(--muted-foreground))]">The shared demo account cannot be deleted. Register your own account to try destructive actions.</p>}
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="appearance">
        <Card className="max-w-2xl p-5">
          <h3 className="text-sm font-semibold">Theme</h3>
          <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">Dark is the default NEXUS look; light mode is fully supported.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {([
              { value: 'dark', label: 'Dark', icon: Moon },
              { value: 'light', label: 'Light', icon: Sun },
              { value: 'system', label: 'System', icon: Laptop },
            ] as const).map((option) => (
              <button
                key={option.value}
                onClick={() => applyTheme(option.value)}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[12.5px] transition-colors',
                  (theme ?? settings.theme) === option.value
                    ? 'border-[rgb(var(--accent)/0.5)] bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--foreground))]'
                    : 'border-[rgb(var(--border)/0.14)] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]',
                )}
              >
                <option.icon className="h-4 w-4" /> {option.label}
              </button>
            ))}
          </div>

          <Separator className="my-5" />

          <h3 className="text-sm font-semibold">Accent colour</h3>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {ACCENTS.map((accent) => (
              <button
                key={accent.value}
                onClick={() => applyAccent(accent.value)}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] transition-colors',
                  prefs.accent === accent.value ? 'border-[rgb(var(--accent)/0.5)]' : 'border-[rgb(var(--border)/0.14)] text-[rgb(var(--muted-foreground))]',
                )}
              >
                <span className="h-3 w-3 rounded-full" style={{ background: accent.swatch }} /> {accent.label}
              </button>
            ))}
          </div>

          <Separator className="my-5" />

          <h3 className="text-sm font-semibold">Week & working hours</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Week starts on</Label>
              <Select value={String(prefs.weekStartsOn)} onValueChange={(value) => persist({ weekStartsOn: Number(value) })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Sunday</SelectItem>
                  <SelectItem value="1">Monday</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Daily task goal</Label>
              <Input
                type="number"
                min={1}
                max={50}
                value={prefs.dailyTaskGoal}
                onChange={(event) => setPrefs({ ...prefs, dailyTaskGoal: Number(event.target.value) })}
                onBlur={() => persist({ dailyTaskGoal: Math.max(1, Math.min(50, prefs.dailyTaskGoal)) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Default focus block (minutes)</Label>
              <Input
                type="number"
                min={15}
                max={180}
                value={prefs.focusSessionMinutes}
                onChange={(event) => setPrefs({ ...prefs, focusSessionMinutes: Number(event.target.value) })}
                onBlur={() => persist({ focusSessionMinutes: Math.max(15, Math.min(180, prefs.focusSessionMinutes)) })}
              />
              <p className="text-[11px] text-[rgb(var(--muted-foreground))]">Used by AI scheduling when you don&apos;t specify a duration.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Working hours start</Label>
              <Input type="time" value={prefs.workingHoursStart} onChange={(event) => setPrefs({ ...prefs, workingHoursStart: event.target.value })} onBlur={() => persist({ workingHoursStart: prefs.workingHoursStart })} />
            </div>
            <div className="space-y-1.5">
              <Label>Working hours end</Label>
              <Input type="time" value={prefs.workingHoursEnd} onChange={(event) => setPrefs({ ...prefs, workingHoursEnd: event.target.value })} onBlur={() => persist({ workingHoursEnd: prefs.workingHoursEnd })} />
            </div>
          </div>
          {saving && <p className="mt-3 inline-flex items-center gap-1 text-[11px] text-[rgb(var(--muted-foreground))]"><Loader2 className="h-3 w-3 animate-spin" /> Saving…</p>}
        </Card>
      </TabsContent>

      <TabsContent value="notifications">
        <Card className="max-w-2xl divide-y divide-[rgb(var(--border)/0.1)] p-5">
          <div className="pb-3">
            <h3 className="text-sm font-semibold">Notification preferences</h3>
            <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">Control what lands in your notification centre. Changes save immediately.</p>
          </div>
          {[
            { key: 'notificationsEnabled' as const, label: 'In-app notifications', description: 'Master switch for the notification centre.' },
            { key: 'notifyDueSoon' as const, label: 'Tasks due soon', description: 'Notify when a task is close to its deadline.' },
            { key: 'notifyOverdue' as const, label: 'Overdue tasks', description: 'Notify when a task passes its due date.' },
            { key: 'notifyAutomations' as const, label: 'Automation activity', description: 'Notify when an automation performs an action.' },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-[13px] font-medium">{item.label}</p>
                <p className="text-[11.5px] text-[rgb(var(--muted-foreground))]">{item.description}</p>
              </div>
              <Switch
                checked={Boolean(prefs[item.key])}
                onCheckedChange={(checked) => persist({ [item.key]: checked })}
                disabled={item.key !== 'notificationsEnabled' && !prefs.notificationsEnabled}
              />
            </div>
          ))}
        </Card>
      </TabsContent>

      <TabsContent value="ai">
        <Card className="max-w-2xl p-5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">AI preferences</h3>
            <Badge variant={aiConfigured ? 'success' : 'secondary'}>{aiConfigured ? 'Provider connected' : 'Rules engine only'}</Badge>
          </div>
          <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">
            {aiConfigured
              ? `Requests go to the provider configured on the server (${prefs.aiModel || envModel}).`
              : 'No AI provider is configured, so AI features run on the deterministic rules engine. Set AI_API_KEY on the server to enable a model.'}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tone</Label>
              <Select value={prefs.aiTone} onValueChange={(value) => persist({ aiTone: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="balanced">Balanced</SelectItem>
                  <SelectItem value="concise">Concise</SelectItem>
                  <SelectItem value="supportive">Supportive</SelectItem>
                  <SelectItem value="direct">Direct</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Verbosity</Label>
              <Select value={prefs.aiVerbosity} onValueChange={(value) => persist({ aiVerbosity: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="concise">Concise</SelectItem>
                  <SelectItem value="detailed">Detailed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Model override (optional)</Label>
              <Input
                value={prefs.aiModel ?? ''}
                placeholder={envModel}
                onChange={(event) => setPrefs({ ...prefs, aiModel: event.target.value })}
                onBlur={() => persist({ aiModel: prefs.aiModel ?? '' })}
              />
              <p className="text-[11px] text-[rgb(var(--muted-foreground))]">Sent as the model name to your OpenAI-compatible endpoint. Leave blank to use the server default.</p>
            </div>
          </div>
          <Separator className="my-5" />
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium">Allow workspace context</p>
                <p className="text-[11.5px] text-[rgb(var(--muted-foreground))]">Let the assistant read your tasks, projects, notes and goals when answering. Disable to keep chat generic.</p>
              </div>
              <Switch checked={prefs.aiDataAccess} onCheckedChange={(checked) => persist({ aiDataAccess: checked })} />
            </div>
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="data">
        <div className="max-w-2xl space-y-4">
          <Card className="p-5">
            <h3 className="text-sm font-semibold">Export workspace</h3>
            <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">Download a JSON snapshot of every record you own — tasks, projects, notes, goals, events, conversations, settings and automations.</p>
            <Button variant="secondary" className="mt-3" onClick={exportData}><Download className="h-4 w-4" /> Export JSON</Button>
          </Card>
          <Card className="border-[rgb(var(--error)/0.3)] p-5">
            <h3 className="text-sm font-semibold text-[rgb(var(--error))]">Delete workspace data</h3>
            <p className="mt-1 text-[12px] text-[rgb(var(--muted-foreground))]">Removes all tasks, projects, notes, goals, events, conversations, notifications and automations, keeping your account.</p>
            <Button variant="destructive" className="mt-3" onClick={() => setDataOpen(true)}>Delete all data</Button>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-semibold">Privacy</h3>
            <ul className="mt-2 space-y-1.5 text-[12px] text-[rgb(var(--muted-foreground))]">
              <li>• All workspace queries are scoped to your user id on the server.</li>
              <li>• Session tokens are stored hashed (SHA-256) in the database.</li>
              <li>• AI requests only include the workspace context you allow above.</li>
              <li>• AI output is treated as untrusted text and never executed automatically.</li>
            </ul>
          </Card>
        </div>
      </TabsContent>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>This permanently deletes your account and all workspace data. Type DELETE and confirm your password.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm">Type DELETE</Label>
              <Input id="delete-confirm" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder="DELETE" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="delete-password">Password</Label>
              <Input id="delete-password" type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={deleteAccount} disabled={deleting || confirmText !== 'DELETE' || !deletePassword}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dataOpen} onOpenChange={setDataOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all workspace data?</DialogTitle>
            <DialogDescription>Your account stays, but every task, project, note, goal, event and automation is removed.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="data-confirm">Type DELETE ALL DATA</Label>
            <Input id="data-confirm" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder="DELETE ALL DATA" />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDataOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={deleteWorkspace} disabled={deleting || confirmText !== 'DELETE ALL DATA'}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  )
}
