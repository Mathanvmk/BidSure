import { CheckCircle2, AlertTriangle, XOctagon, RefreshCw, HelpCircle } from 'lucide-react'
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
    border: 'border-[var(--status-proceed-border)]',
    bg: 'bg-[var(--bg-surface)]',
    iconColor: 'text-[var(--status-proceed)]',
    title: 'Proceed with Bid / LOA Acceptance',
    Icon: CheckCircle2,
  },
  REASSESS: {
    border: 'border-[var(--status-reassess-border)]',
    bg: 'bg-[var(--bg-surface)]',
    iconColor: 'text-[var(--status-reassess)]',
    title: 'Reassess Working Capital & Terms',
    Icon: AlertTriangle,
  },
  DEFER: {
    border: 'border-[var(--status-defer-border)]',
    bg: 'bg-[var(--bg-surface)]',
    iconColor: 'text-[var(--status-defer)]',
    title: 'Defer — Bank Limits Exceeded',
    Icon: XOctagon,
  },
  RENEGOTIATE: {
    border: 'border-[var(--status-renegotiate-border)]',
    bg: 'bg-[var(--bg-surface)]',
    iconColor: 'text-[var(--status-renegotiate)]',
    title: 'Renegotiate Bank Guarantee Terms',
    Icon: RefreshCw,
  },
  INCOMPLETE: {
    border: 'border-[var(--status-incomplete-border)]',
    bg: 'bg-[var(--bg-surface)]',
    iconColor: 'text-[var(--status-incomplete)]',
    title: 'Assessment Incomplete — Missing Bank Limits',
    Icon: HelpCircle,
  },
}

export function DecisionBanner({
  outcome,
  headline,
  subheadline,
  peakGap,
  bgHeadroom,
  bgLimitProvided = true,
  ccOdHeadroom,
}: {
  outcome: DecisionOutcome
  headline?: string
  subheadline?: string
  peakGap: number
  bgHeadroom: number
  bgLimitProvided?: boolean
  ccOdHeadroom: number
}) {
  const meta = BANNER_META[outcome] ?? BANNER_META.REASSESS
  const Icon = meta.Icon

  return (
    <div
      style={{ boxShadow: 'var(--shadow-card)' }}
      className={cn('rounded-2xl border p-6', meta.border, meta.bg)}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-subtle)]">
            <Icon className={cn('h-6 w-6', meta.iconColor)} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusBadge outcome={outcome} size="lg" />
              <h2 className="font-heading text-xl font-bold text-[var(--text-primary)]">
                {headline || meta.title}
              </h2>
            </div>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {subheadline || 'Evaluated across 13-week cash flow, CC/OD limit, and BG headroom.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs">
          <div>
            <p className="text-[var(--text-muted)]">Peak gap</p>
            <p className="mt-0.5 font-heading text-sm font-semibold text-[var(--text-primary)]">
              <CurrencyText value={peakGap} />
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">CC/OD headroom</p>
            <p className="mt-0.5 font-heading text-sm font-semibold text-[var(--accent)]">
              <CurrencyText value={ccOdHeadroom} />
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">BG headroom</p>
            <p
              className={cn(
                'mt-0.5 font-heading text-sm font-semibold',
                !bgLimitProvided
                  ? 'text-[var(--status-reassess)]'
                  : bgHeadroom < 0
                    ? 'text-[var(--status-defer)]'
                    : 'text-[var(--status-proceed)]'
              )}
            >
              {!bgLimitProvided ? 'Not provided' : <CurrencyText value={bgHeadroom} />}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
