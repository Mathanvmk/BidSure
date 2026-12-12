import { Bell, Menu, LogOut, Sun, Moon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { useAuth } from '@/lib/auth'
import { applyTheme, getSavedAccent, getSavedTheme, resolveThemeMode } from '@/lib/theme'
import { useState } from 'react'

const iconBtn =
  'relative inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer'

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
  // Resolve "system" to the actual theme so the toggle always flips what the user sees.
  const [theme, setTheme] = useState<'light' | 'dark'>(() => resolveThemeMode(getSavedTheme()))

  const toggleQuickTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next, getSavedAccent())
  }

  const initials = (user?.full_name || companyName)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 md:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {onOpenMobileNav && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            className={`${iconBtn} lg:hidden`}
            aria-label="Open navigation"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>
        )}
        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
          {companyName}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={toggleQuickTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className={iconBtn}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>

        <Link to="/alerts" className={iconBtn} aria-label={`Alerts (${alertsCount})`} title="Alerts">
          <Bell className="h-[18px] w-[18px]" />
          {alertsCount > 0 && (
            <span className="absolute right-1 top-1 min-w-[16px] rounded-full bg-[var(--status-defer)] px-1 text-center text-[10px] font-semibold leading-4 text-white tabular-nums">
              {alertsCount}
            </span>
          )}
        </Link>

        {user && (
          <>
            <span className="mx-2 hidden h-6 w-px bg-[var(--border-subtle)] sm:block" />
            <span
              className="hidden h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)] sm:inline-flex"
              title={user.full_name}
            >
              {initials || 'U'}
            </span>
            <button
              type="button"
              onClick={() => logout()}
              title="Sign out"
              aria-label="Sign out"
              className={iconBtn}
            >
              <LogOut className="h-[18px] w-[18px]" />
            </button>
          </>
        )}
      </div>
    </header>
  )
}
