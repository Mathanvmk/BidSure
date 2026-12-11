import { Building2, BellRing, Menu, LogOut, Sun, Moon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { useAuth } from '@/lib/auth'
import { applyTheme, getSavedAccent, getSavedTheme } from '@/lib/theme'
import { useState } from 'react'

export function Topbar({
  alertsCount = 0,
  onOpenMobileNav,
}: {
  alertsCount?: number
  onOpenMobileNav?: () => void
}) {
  const { user, contractor, logout } = useAuth()
  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiClient.getSettings(),
  })
  const companyName = settings?.company_name || contractor?.name || 'My Company'
  const [theme, setTheme] = useState(() => getSavedTheme())

  const toggleQuickTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next, getSavedAccent())
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-3">
        {onOpenMobileNav && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5">
          <Building2 className="h-4 w-4 text-[var(--accent)]" />
          <span className="font-heading text-sm font-semibold text-[var(--text-primary)]">
            {companyName}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-3">
        <button
          type="button"
          onClick={toggleQuickTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <Link
          to="/alerts"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <BellRing className="h-3.5 w-3.5 text-[var(--status-reassess)]" />
          <span className="hidden sm:inline">Alerts</span>
          {alertsCount > 0 && (
            <span className="tabular-nums rounded-full bg-[var(--status-defer-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--status-defer)]">
              {alertsCount}
            </span>
          )}
        </Link>

        {user && (
          <button
            type="button"
            onClick={() => logout()}
            title="Sign out"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        )}
      </div>
    </header>
  )
}
