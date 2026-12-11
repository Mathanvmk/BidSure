import { WeeklyCashPoint } from '@/types/bidsure'
import { formatINRCompact } from '@/lib/format'
import { CurrencyText } from './CurrencyText'
import { Card, CardContent, CardHeader, CardTitle } from './ui/primitives'
import { cn } from '@/lib/utils'

function ProjectBreakdownPills({
  byProject,
  tone,
}: {
  byProject?: Record<string, number>
  tone: 'inflow' | 'outflow'
}) {
  const entries = Object.entries(byProject ?? {}).filter(([, val]) => val > 0)
  if (entries.length === 0) return null

  return (
    <div className="mt-1 flex flex-col gap-0.5">
      {entries.map(([projName, amount]) => (
        <span
          key={projName}
          className={cn(
            'text-[10px] leading-tight tabular-nums',
            tone === 'inflow' ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
          )}
          title={`${projName}: ${formatINRCompact(amount)}`}
        >
          {projName.split(' ').slice(0, 2).join(' ')}: {formatINRCompact(amount)}
        </span>
      ))}
    </div>
  )
}

export function WeeklyBreakdownTable({ weeks }: { weeks: WeeklyCashPoint[] }) {
  if (!weeks || weeks.length === 0) return null

  return (
    <Card data-testid="weekly-breakdown-table">
      <CardHeader>
        <CardTitle>13-Week Cash Breakdown</CardTitle>
        <p className="text-xs text-[var(--text-secondary)]">
          Weekly inflows and outflows with the new project included.
        </p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto border-t border-[var(--border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                <th className="px-3 py-3">Week</th>
                <th className="px-3 py-3 text-right">Opening</th>
                <th className="px-3 py-3 text-right">RA Receipts</th>
                <th className="px-3 py-3 text-right">Overdue</th>
                <th className="px-3 py-3 text-right">Retention Rel.</th>
                <th className="px-3 py-3 text-right">Ongoing Costs</th>
                <th className="px-3 py-3 text-right">Vendor Dues</th>
                <th className="px-3 py-3 text-right">New Proj. In</th>
                <th className="px-3 py-3 text-right">New Proj. Out</th>
                <th className="px-3 py-3 text-right">Closing Cash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {weeks.map((w) => {
                const opening = w.opening_cash ?? 0
                const raTotal = w.ra_receipts_total ?? 0
                const overdueRec = w.overdue_receipts ?? 0
                const retRel = w.retention_released ?? 0
                const costsTotal = w.project_costs_total ?? 0
                const vendorDues = w.vendor_dues ?? 0
                const newIn = w.new_project_inflows ?? 0
                const newOut = w.new_project_outflows ?? 0
                const closing = w.closing_cash ?? w.with_project_cash

                return (
                  <tr key={w.week} className="align-top transition-colors hover:bg-[var(--bg-hover)]/60">
                    <td className="px-3 py-2.5 font-semibold text-[var(--accent)] tabular-nums">
                      {w.label}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--text-primary)] tabular-nums">
                      <CurrencyText value={opening} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          'font-medium',
                          raTotal > 0 ? 'text-[var(--status-proceed)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <CurrencyText value={raTotal} />
                      </span>
                      <ProjectBreakdownPills byProject={w.ra_receipts_by_project} tone="inflow" />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          overdueRec > 0 ? 'font-medium text-[var(--accent)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <CurrencyText value={overdueRec} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          retRel > 0 ? 'font-medium text-[var(--status-proceed)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <CurrencyText value={retRel} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span className="font-medium text-[var(--text-primary)]">
                        <CurrencyText value={costsTotal} />
                      </span>
                      <ProjectBreakdownPills
                        byProject={w.project_costs_by_project}
                        tone="outflow"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          vendorDues > 0 ? 'font-medium text-[var(--status-reassess)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <CurrencyText value={vendorDues} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          newIn > 0 ? 'font-medium text-[var(--status-proceed)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <CurrencyText value={newIn} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          newOut > 0 ? 'font-medium text-[var(--status-defer)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <CurrencyText value={newOut} />
                      </span>
                    </td>
                    <td
                      className={cn(
                        'px-3 py-2.5 text-right font-semibold tabular-nums',
                        closing < 0 ? 'text-[var(--status-defer)]' : 'text-[var(--status-proceed)]'
                      )}
                    >
                      <CurrencyText value={closing} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
