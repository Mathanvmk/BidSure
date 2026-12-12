import { ArrowRight } from 'lucide-react'
import { BeforeAfterSummary } from '@/types/bidsure'
import { Card, CardHeader, CardTitle, CardContent } from './ui/primitives'
import { CurrencyText } from './CurrencyText'
import { cn } from '@/lib/utils'

export function BeforeAfterCard({ metrics }: { metrics: BeforeAfterSummary }) {
  const rows = [
    {
      label: `Lowest Cash Point (W${metrics.lowest_cash_week})`,
      before: metrics.baseline_lowest_cash_point,
      after: metrics.lowest_cash_point,
      dangerWhenNegative: true,
    },
    {
      label: 'BG Used',
      before: metrics.bg_used_before,
      after: metrics.bg_used_after,
    },
    {
      label: 'CC/OD Peak Used',
      before: metrics.cc_od_used_before,
      after: metrics.cc_od_used_after,
    },
    {
      label: 'Peak Funding Gap',
      before: metrics.peak_funding_gap_before,
      after: metrics.peak_funding_gap,
      dangerWhenPositive: true,
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>Before vs After</CardTitle>
        <p className="text-xs text-[var(--text-secondary)]">
          Liquidity and facility usage over 13 weeks.
        </p>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-4 py-3"
          >
            <p className="text-xs font-medium text-[var(--text-secondary)]">{row.label}</p>
            <div className="flex items-center gap-2 text-sm font-semibold tabular-nums">
              <span className="text-[var(--text-muted)]">
                <CurrencyText value={row.before} />
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span
                className={cn(
                  row.dangerWhenNegative && row.after < 0
                    ? 'text-[var(--status-defer)]'
                    : row.dangerWhenPositive && row.after > 0
                      ? 'text-[var(--status-reassess)]'
                      : 'text-[var(--text-primary)]'
                )}
              >
                <CurrencyText value={row.after} />
              </span>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
