import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  FolderKanban,
  FilePlus2,
  Activity,
  BellRing,
  BrainCircuit,
  Briefcase,
  Users,
  Settings,
  ShieldCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: number
}

const COMING_SOON_ITEMS = [
  { label: 'Contractor Memory', icon: BrainCircuit },
  { label: 'CA Workspace', icon: Briefcase },
  { label: 'Team & Permissions', icon: Users },
  { label: 'Settings', icon: Settings },
]

export function Sidebar({ alertsCount = 0 }: { alertsCount?: number }) {
  const navItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects & Data', icon: FolderKanban },
    { to: '/new-project', label: 'New Project', icon: FilePlus2 },
    { to: '/results', label: 'Results', icon: Activity },
    { to: '/alerts', label: 'Alerts', icon: BellRing, badge: alertsCount },
  ]

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-[#26305A] bg-[#0B1026]">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2.5 border-b border-[#26305A] px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F7B04A]/15 border border-[#F7B04A]/40">
          <ShieldCheck className="h-5 w-5 text-[#F7B04A]" />
        </div>
        <div>
          <span className="font-heading text-xl font-bold tracking-tight text-[#E8ECFF]">
            Bid<span className="text-[#F7B04A]">Sure</span>
          </span>
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#9AA6D1]">
            Decision Engine
          </p>
        </div>
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#9AA6D1]/70">
          Workspace
        </p>
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-[#121A3A] text-[#F7B04A] border border-[#26305A] shadow-sm'
                    : 'text-[#9AA6D1] hover:bg-[#121A3A]/60 hover:text-[#E8ECFF]'
                )
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="tabular-nums rounded-full bg-[#F87171]/20 px-2 py-0.5 text-[11px] font-semibold text-[#F87171] border border-[#F87171]/30">
                  {item.badge}
                </span>
              )}
            </NavLink>
          )
        })}

        {/* Coming Soon */}
        <div className="pt-6">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#9AA6D1]/50">
            Roadmap
          </p>
          <div className="space-y-1">
            {COMING_SOON_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.label}
                  className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-sm text-[#9AA6D1]/40"
                  title="Coming soon"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="rounded bg-[#121A3A] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#9AA6D1]/50 border border-[#26305A]/50">
                    Soon
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </nav>

      {/* Footer note */}
      <div className="border-t border-[#26305A] p-4">
        <div className="rounded-lg bg-[#121A3A]/80 p-3 border border-[#26305A]">
          <p className="text-[11px] font-medium text-[#E8ECFF]">Deterministic Engine</p>
          <p className="mt-0.5 text-[11px] text-[#9AA6D1]">
            13-week cash &amp; BG stress model. Zero AI math.
          </p>
        </div>
      </div>
    </aside>
  )
}
