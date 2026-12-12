import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  LogOut,
  Palette,
  Save,
  Trash2,
  User,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { apiClient } from '@/api/client'
import { EmptyState } from '@/components/EmptyState'
import { Loader } from '@/components/Loader'
import { useToast } from '@/components/Toast'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Input,
} from '@/components/ui/primitives'
import { useAuth } from '@/lib/auth'
import {
  AccentChoice,
  applyTheme,
  getSavedAccent,
  getSavedTheme,
  ThemeMode,
} from '@/lib/theme'
import { cn } from '@/lib/utils'

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

const ACCENT_OPTIONS: Array<{ value: AccentChoice; label: string; swatch: string }> = [
  { value: 'blue', label: 'Blue', swatch: '#0F62FE' },
  { value: 'emerald', label: 'Green', swatch: '#0F9D68' },
  { value: 'cyan', label: 'Cyan', swatch: '#0891B2' },
  { value: 'purple', label: 'Purple', swatch: '#5B4FE0' },
  { value: 'gold', label: 'Gold', swatch: '#C87A10' },
]

export function SettingsPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, logout, refreshAuth } = useAuth()

  const { data: settings, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiClient.getSettings(),
  })

  const [companyName, setCompanyName] = useState('')
  const [contractorType, setContractorType] = useState('')
  const [city, setCity] = useState('')
  const [gstin, setGstin] = useState('')
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getSavedTheme())
  const [accent, setAccent] = useState<AccentChoice>(() => getSavedAccent())
  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [resetConfirmText, setResetConfirmText] = useState('')

  useEffect(() => {
    if (!settings) return
    setCompanyName(settings.company_name || '')
    setContractorType(settings.contractor_type || '')
    setCity(settings.city || '')
    setGstin(settings.gstin || '')
  }, [settings])

  const handleThemeChange = (nextMode: ThemeMode, nextAccent: AccentChoice) => {
    setThemeMode(nextMode)
    setAccent(nextAccent)
    applyTheme(nextMode, nextAccent)
  }

  const saveCompanyMutation = useMutation({
    mutationFn: () =>
      apiClient.updateSettings({
        company_name: companyName.trim(),
        contractor_type: contractorType.trim(),
        city: city.trim(),
        gstin: gstin.trim(),
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['settings'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      await refreshAuth()
      toast({
        type: 'success',
        title: 'Company profile updated',
        description: `Saved profile for "${res.company_name}".`,
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Failed to save settings',
        description: err.message,
      })
    },
  })

  const resetMutation = useMutation({
    mutationFn: () => apiClient.resetAllData(),
    onSuccess: async () => {
      localStorage.removeItem('bidsure:lastTenderId')
      setResetDialogOpen(false)
      setResetConfirmText('')
      await queryClient.invalidateQueries()
      await refreshAuth()
      toast({
        type: 'success',
        title: 'All data reset',
        description: 'Projects, RA bills, facilities, BGs, tenders, and saved decisions were cleared.',
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Reset failed',
        description: err.message,
      })
    },
  })

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  if (isLoading) {
    return <Loader label="Loading settings..." />
  }

  if (isError) {
    return (
      <EmptyState
        title="Unable to load settings"
        description={error instanceof Error ? error.message : 'Backend error'}
        action={<Button onClick={() => refetch()}>Retry</Button>}
      />
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Manage your company profile, theme preferences, account, and workspace data.
        </p>
      </div>

      {/* Company Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[var(--accent)]" />
            Company Profile
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)]">
            Shown in your workspace header and exported PDF reports.
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="company-name-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Company name
            </label>
            <Input
              id="company-name-input"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="My Company"
            />
          </div>
          <div>
            <label
              htmlFor="contractor-type-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Contractor type
            </label>
            <Input
              id="contractor-type-input"
              value={contractorType}
              onChange={(e) => setContractorType(e.target.value)}
              placeholder="Roads & Highways, Civil..."
            />
          </div>
          <div>
            <label
              htmlFor="company-city-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              City
            </label>
            <Input
              id="company-city-input"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Pune"
            />
          </div>
          <div>
            <label
              htmlFor="company-gstin-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              GSTIN
            </label>
            <Input
              id="company-gstin-input"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <Button
              disabled={!companyName.trim() || saveCompanyMutation.isPending}
              onClick={() => saveCompanyMutation.mutate()}
            >
              <Save className="h-4 w-4" />
              {saveCompanyMutation.isPending ? 'Saving...' : 'Save Company Profile'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Theme Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            Appearance
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)]">
            Choose Light (default), Dark, or follow your device setting.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Theme</p>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleThemeChange(opt.value, accent)}
                  className={cn(
                    'rounded-lg px-4 py-1.5 text-xs font-medium transition-colors',
                    themeMode === opt.value
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Accent color</p>
            <div className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleThemeChange(themeMode, opt.value)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                    accent === opt.value
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  )}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: opt.swatch }}
                  />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Account */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-[var(--accent)]" />
            Account
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {user?.full_name || settings?.full_name || 'Signed in user'}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {user?.email || settings?.email}
            </p>
          </div>
          <Button variant="outline" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </CardContent>
      </Card>

      {/* Data Management */}
      <Card className="border-[var(--status-defer-border)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-[var(--status-defer)]">
            <Trash2 className="h-4 w-4" />
            Data Management
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)]">
            Permanently clear all projects, RA bills, bank limits, BGs, tenders, and saved decisions.
          </p>
        </CardHeader>
        <CardContent>
          <Button
            variant="danger"
            onClick={() => {
              setResetConfirmText('')
              setResetDialogOpen(true)
            }}
          >
            <Trash2 className="h-4 w-4" />
            Reset all data
          </Button>
        </CardContent>
      </Card>

      <Dialog
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        title="Reset all workspace data?"
        description="This permanently deletes your portfolio, tenders, and saved decisions. Type RESET to confirm."
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={resetConfirmText !== 'RESET' || resetMutation.isPending}
              onClick={() => resetMutation.mutate()}
            >
              {resetMutation.isPending ? 'Resetting...' : 'Confirm Reset'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-[var(--status-defer-border)] bg-[var(--status-defer-bg)] p-3 text-xs text-[var(--status-defer)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>This action cannot be undone.</span>
          </div>
          <div className="space-y-1.5">
            <label
              className="text-xs font-medium text-[var(--text-secondary)]"
              htmlFor="reset-confirm-input"
            >
              Type <strong className="text-[var(--text-primary)]">RESET</strong> to proceed
            </label>
            <Input
              id="reset-confirm-input"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET"
            />
          </div>
        </div>
      </Dialog>
    </div>
  )
}
