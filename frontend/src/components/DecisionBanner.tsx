import { CheckCircle2, AlertTriangle, XOctagon, RefreshCw } from 'lucide-react'
import { DecisionOutcome } from '@/types/bidsure'
import { StatusBadge } from './StatusBadge'
import { CurrencyText } from './CurrencyText'
import { cn } from '@/lib/utils'

const BANNER_META: Record<
  DecisionOutcome,
  {
    border: string
    bg: string
    iconColor: string
    title: string
    Icon: React.ComponentType<{ className?: string }>
  }
> = {
  PROCEED: {
    border: 'border-[#34D399]/40',
    bg: 'bg-gradient-to-r from-[#34D399]/15 via-[#121A3A] to-[#121A3A]',
    iconColor: 'text-[#34D399]',
    title: 'Proceed with Bid / LOA Acceptance',
    Icon: CheckCircle2,
  },
  REASSESS: {
    border: 'border-[#FBBF24]/45',
    bg: 'bg-gradient-to-r from-[#FBBF24]/15 via-[#121A3A] to-[#121A3A]',
    iconColor: 'text-[#FBBF24]',
    title: 'Reassess Working Capital & Payment Terms',
    Icon: AlertTriangle,
  },
  DEFER: {
    border: 'border-[#F87171]/45',
    bg: 'bg-gradient-to-r from-[#F87171]/15 via-[#121A3A] to-[#121A3A]',
    iconColor: 'text-[#F87171]',
    title: 'Defer — Funding Gap Exceeds Bank Limits',
    Icon: XOctagon,
  },
  RENEGOTIATE: {
    border: 'border-[#818CF8]/45',
    bg: 'bg-gradient-to-r from-[#818CF8]/15 via-[#121A3A] to-[#121A3A]',
    iconColor: 'text-[#818CF8]',
    title: 'Renegotiate Bank Guarantee Terms Before Signing',
    Icon: RefreshCw,
  },
}

export function DecisionBanner({
  outcome,
  headline,
  peakGap,
  bgHeadroom,
  ccOdHeadroom,
}: {
  outcome: DecisionOutcome
  headline?: string
  peakGap: number
  bgHeadroom: number
  ccOdHeadroom: number
}) {
  const meta = BANNER_META[outcome] ?? BANNER_META.REASSESS
  const Icon = meta.Icon

  return (
    <div
      className={cn(
        'rounded-xl border p-5 shadow-lg shadow-black/25',
        meta.border,
        meta.bg
      )}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#26305A] bg-[#0B1026]">
            <Icon className={cn('h-6 w-6', meta.iconColor)} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusBadge outcome={outcome} size="lg" />
              <h2 className="font-heading text-lg font-bold text-[#E8ECFF]">
                {meta.title}
              </h2>
            </div>
            <p className="mt-1.5 text-sm text-[#9AA6D1]">
              {headline ?? 'Evaluated against 13-week cash flow, CC/OD limit, and BG headroom.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#26305A] bg-[#0B1026]/80 px-4 py-3 text-xs">
          <div>
            <p className="text-[#9AA6D1]">Peak Gap</p>
            <p className="mt-0.5 font-heading text-sm font-semibold text-[#E8ECFF]">
              <CurrencyText value={peakGap} />
            </p>
          </div>
          <div>
            <p className="text-[#9AA6D1]">CC/OD Headroom</p>
            <p className="mt-0.5 font-heading text-sm font-semibold text-[#22D3EE]">
              <CurrencyText value={ccOdHeadroom} />
            </p>
          </div>
          <div>
            <p className="text-[#9AA6D1]">BG Headroom</p>
            <p
              className={cn(
                'mt-0.5 font-heading text-sm font-semibold',
                bgHeadroom < 0 ? 'text-[#F87171]' : 'text-[#34D399]'
              )}
            >
              <CurrencyText value={bgHeadroom} />
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
