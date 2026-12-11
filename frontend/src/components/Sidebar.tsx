import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  FolderKanban,
  FilePlus2,
  BookmarkCheck,
  BellRing,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: number
}

export function Sidebar({
  alertsCount = 0,
  mobileOpen = false,
  onCloseMobile,
}: {
  alertsCount?: number
  mobileOpen?: boolean
  onCloseMobile?: () => void
}) {
  const navItems: NavItem[] = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects & Data', icon: FolderKanban },
    { to: '/new-project', label: 'New Evaluation', icon: FilePlus2 },
    { to: '/decisions', label: 'Decisions', icon: BookmarkCheck },
    { to: '/alerts', label: 'Alerts', icon: BellRing, badge: alertsCount },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const sidebarContent = (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="font-heading text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Bid<span className="text-[var(--accent)]">Sure</span>
            </span>
            <p className="text-[11px] text-[var(--text-muted)]">Commit with clarity</p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                )
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="tabular-nums rounded-full bg-[var(--status-defer-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-defer)]">
                  {item.badge}
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-[var(--border-subtle)] p-4">
        <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
          <p className="text-xs font-semibold text-[var(--text-primary)]">Deterministic Engine</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            AI extracts clauses. Python runs the math.
          </p>
        </div>
      </div>
    </aside>
  )

  return (
    <>
      <div className="hidden h-screen lg:block">{sidebarContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
