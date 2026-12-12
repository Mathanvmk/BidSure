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
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between px-5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="font-heading text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
            BidSure
          </span>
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
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3" aria-label="Main">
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
                  'relative flex items-center justify-between rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                )
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-[18px] w-[18px] shrink-0 opacity-80" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="tabular-nums min-w-[20px] rounded-full bg-[var(--status-defer)] px-1.5 py-px text-center text-[11px] font-semibold text-white">
                  {item.badge}
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-[var(--border-subtle)] px-5 py-4">
        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
          AI reads the contract. A deterministic engine does the math.
        </p>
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
