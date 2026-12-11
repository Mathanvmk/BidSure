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
      label: 'Bank Guarantee Used',
      before: metrics.bg_used_before,
      after: metrics.bg_used_after,
    },
    {
      label: 'CC/OD Peak Utilization',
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
        <CardTitle>Before vs After Taking This Project</CardTitle>
        <p className="text-xs text-[#9AA6D1]">
          Balance-sheet liquidity and facility impact across the 13-week horizon
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#26305A] bg-[#0B1026]/70 px-4 py-3"
          >
            <p className="text-xs font-medium text-[#9AA6D1]">{row.label}</p>
            <div className="flex items-center gap-2.5 text-sm font-semibold tabular-nums">
              <span className="text-[#9AA6D1]">
                <CurrencyText value={row.before} />
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#F7B04A]" />
              <span
                className={cn(
                  row.dangerWhenNegative && row.after < 0
                    ? 'text-[#F87171]'
                    : row.dangerWhenPositive && row.after > 0
                      ? 'text-[#FBBF24]'
                      : 'text-[#E8ECFF]'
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
