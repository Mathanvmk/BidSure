import { Building2, Sparkles, BellRing } from 'lucide-react'
import { Link } from 'react-router-dom'
import { USE_MOCK } from '@/api/client'

export function Topbar({ alertsCount = 0 }: { alertsCount?: number }) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#26305A] bg-[#0B1026]/95 px-6 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-[#26305A] bg-[#121A3A] px-3 py-1.5">
          <Building2 className="h-4 w-4 text-[#F7B04A]" />
          <span className="font-heading text-sm font-semibold text-[#E8ECFF]">
            Sharma Constructions
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F7B04A]/40 bg-[#F7B04A]/10 px-2.5 py-1 text-xs font-semibold text-[#F7B04A]">
          <Sparkles className="h-3 w-3" />
          Demo mode{USE_MOCK ? ' (Mock)' : ''}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <Link
          to="/alerts"
          className="inline-flex items-center gap-2 rounded-lg border border-[#26305A] bg-[#121A3A] px-3 py-1.5 text-xs font-medium text-[#9AA6D1] transition-colors hover:border-[#F7B04A]/50 hover:text-[#E8ECFF]"
        >
          <BellRing className="h-3.5 w-3.5 text-[#FBBF24]" />
          <span>Alerts</span>
          {alertsCount > 0 && (
            <span className="tabular-nums rounded-full bg-[#F87171]/20 px-1.5 py-0.2 text-[11px] font-semibold text-[#F87171]">
              {alertsCount}
            </span>
          )}
        </Link>
      </div>
    </header>
  )
}
