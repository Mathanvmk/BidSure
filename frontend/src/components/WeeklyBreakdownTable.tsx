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
            tone === 'inflow' ? 'text-[#22D3EE]' : 'text-[#9AA6D1]'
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
        <CardTitle>13-Week Cash Breakdown (Per-Week Contributions)</CardTitle>
        <p className="text-xs text-[#9AA6D1]">
          Week-by-week cash bridge (with new project): Opening + RA Receipts + Retention Released + New Project Inflows − Ongoing Costs − Vendor Dues − New Project Outflows = Closing Cash
        </p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto border-t border-[#26305A]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#26305A] bg-[#0B1026]/80 text-[11px] uppercase tracking-wider text-[#9AA6D1]">
                <th className="px-3 py-3 font-semibold">Week</th>
                <th className="px-3 py-3 text-right font-semibold">Opening</th>
                <th className="px-3 py-3 text-right font-semibold">RA Receipts</th>
                <th className="px-3 py-3 text-right font-semibold">Retention Rel.</th>
                <th className="px-3 py-3 text-right font-semibold">Ongoing Costs</th>
                <th className="px-3 py-3 text-right font-semibold">Vendor Dues</th>
                <th className="px-3 py-3 text-right font-semibold">New Proj. In</th>
                <th className="px-3 py-3 text-right font-semibold">New Proj. Out</th>
                <th className="px-3 py-3 text-right font-semibold">Closing Cash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26305A]/60">
              {weeks.map((w) => {
                const opening = w.opening_cash ?? 0
                const raTotal = w.ra_receipts_total ?? 0
                const retRel = w.retention_released ?? 0
                const costsTotal = w.project_costs_total ?? 0
                const vendorDues = w.vendor_dues ?? 0
                const newIn = w.new_project_inflows ?? 0
                const newOut = w.new_project_outflows ?? 0
                const closing = w.closing_cash ?? w.with_project_cash

                return (
                  <tr
                    key={w.week}
                    className="align-top transition-colors hover:bg-[#172149]/50"
                  >
                    <td className="px-3 py-2.5 font-heading font-semibold text-[#F7B04A] tabular-nums">
                      {w.label}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#E8ECFF] tabular-nums">
                      <CurrencyText value={opening} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          'font-medium',
                          raTotal > 0 ? 'text-[#34D399]' : 'text-[#9AA6D1]/60'
                        )}
                      >
                        <CurrencyText value={raTotal} />
                      </span>
                      <ProjectBreakdownPills
                        byProject={w.ra_receipts_by_project}
                        tone="inflow"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          retRel > 0 ? 'font-medium text-[#34D399]' : 'text-[#9AA6D1]/60'
                        )}
                      >
                        <CurrencyText value={retRel} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span className="font-medium text-[#E8ECFF]">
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
                          vendorDues > 0 ? 'font-medium text-[#FBBF24]' : 'text-[#9AA6D1]/60'
                        )}
                      >
                        <CurrencyText value={vendorDues} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          newIn > 0 ? 'font-medium text-[#34D399]' : 'text-[#9AA6D1]/60'
                        )}
                      >
                        <CurrencyText value={newIn} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span
                        className={cn(
                          newOut > 0 ? 'font-medium text-[#F87171]' : 'text-[#9AA6D1]/60'
                        )}
                      >
                        <CurrencyText value={newOut} />
                      </span>
                    </td>
                    <td
                      className={cn(
                        'px-3 py-2.5 text-right font-heading font-semibold tabular-nums',
                        closing < 0 ? 'text-[#F87171]' : 'text-[#34D399]'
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
