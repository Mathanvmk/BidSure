import { useEffect, useRef, useState } from 'react'
import {
  BellRing,
  ChevronDown,
  FolderKanban,
  LogOut,
  Menu,
  Moon,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { useAuth } from '@/lib/auth'
import { applyTheme, getSavedAccent, getSavedTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'MC'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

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
  const contractorType = settings?.contractor_type || contractor?.contractor_type || 'Contractor Workspace'
  const city = settings?.city || contractor?.city || ''

  const [theme, setTheme] = useState(() => getSavedTheme())
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const toggleQuickTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next, getSavedAccent())
  }

  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-3">
        {onOpenMobileNav && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}

        {/* Interactive Workspace Switcher / Profile Pill */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={cn(
              'group flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-150',
              menuOpen
                ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-sm'
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)]'
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#0F62FE] to-[#00A87E] font-mono text-[11px] font-semibold text-white shadow-xs">
              {getInitials(companyName)}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="max-w-[180px] truncate text-xs font-semibold text-[var(--text-primary)] sm:max-w-[240px]">
                  {companyName}
                </span>
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-proceed)]"
                  title="Active workspace"
                />
              </div>
              <p className="hidden truncate font-mono text-[10px] text-[var(--text-muted)] sm:block">
                {contractorType}
                {city ? ` · ${city}` : ''}
              </p>
            </div>
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:text-[var(--text-primary)]',
                menuOpen && 'rotate-180 text-[var(--accent)]'
              )}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute left-0 mt-2 w-72 origin-top-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-xl animate-page-in"
            >
              <div className="border-b border-[var(--border-subtle)] px-3 py-2.5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{companyName}</p>
                <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                  {user?.full_name} · {user?.email}
                </p>
              </div>
              <div className="py-1.5 space-y-0.5">
                <Link
                  to="/settings"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <Settings className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Edit Company Profile &amp; Theme</span>
                </Link>
                <Link
                  to="/projects?tab=bank"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <FolderKanban className="h-3.5 w-3.5 text-[var(--status-proceed)]" />
                  <span>Manage Bank Limits &amp; Projects</span>
                </Link>
                <Link
                  to="/onboarding"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Guided Readiness Setup</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleQuickTheme}
          title={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <Link
          to="/alerts"
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <BellRing className="h-3.5 w-3.5 text-[var(--status-reassess)]" />
          <span className="hidden sm:inline">Alerts</span>
          {alertsCount > 0 && (
            <span className="font-mono tabular-nums rounded-full bg-[var(--status-defer-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--status-defer)]">
              {alertsCount}
            </span>
          )}
        </Link>

        {user && (
          <button
            type="button"
            onClick={() => logout()}
            title="Sign out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        )}
      </div>
    </header>
  )
}
