import { SlidersHorizontal, RotateCcw } from 'lucide-react'
import { Assumptions } from '@/types/bidsure'
import { Card, CardHeader, CardTitle, CardContent, Input, Button } from './ui/primitives'
import { FactEstimateBadge } from './FactEstimateBadge'

interface AssumptionFieldMeta {
  key: keyof Omit<Assumptions, 'kinds'>
  label: string
  step: string
  unit: string
}

const ASSUMPTION_FIELDS: AssumptionFieldMeta[] = [
  { key: 'client_payment_lag_days', label: 'Client Payment Lag', step: '1', unit: 'days' },
  { key: 'overdue_collection_days', label: 'Overdue Bill Collection', step: '1', unit: 'days' },
  { key: 'retention_release_months', label: 'Retention Release', step: '1', unit: 'months' },
  { key: 'monthly_cost_pct', label: 'Monthly Project Cost Ratio', step: '0.5', unit: '%' },
  { key: 'bg_margin_pct', label: 'BG Cash Margin Blocked', step: '1', unit: '%' },
  { key: 'bg_commission_pct', label: 'BG Annual Commission', step: '0.1', unit: '%' },
  { key: 'min_cash_buffer_pct', label: 'Minimum Cash Buffer', step: '0.5', unit: '%' },
]

export function AssumptionsPanel({
  assumptions,
  onChange,
  onReset,
  onApply,
  loading = false,
  bgMarginSource,
  effectiveBgMarginPct,
  derivedNotes,
}: {
  assumptions: Assumptions
  onChange: (next: Assumptions) => void
  onReset: () => void
  onApply: () => void
  loading?: boolean
  bgMarginSource?: string
  effectiveBgMarginPct?: number
  derivedNotes?: Record<string, string>
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />
            Financial Assumptions
          </CardTitle>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Contract facts and working estimates used by the simulation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onReset} type="button">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
          <Button size="sm" onClick={onApply} disabled={loading} type="button">
            {loading ? 'Updating...' : 'Apply'}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ASSUMPTION_FIELDS.map((meta) => {
          const isBgFromRegister =
            meta.key === 'bg_margin_pct' && bgMarginSource === 'from uploaded BG register'
          const rawVal =
            isBgFromRegister && effectiveBgMarginPct !== undefined
              ? effectiveBgMarginPct
              : (assumptions[meta.key] ?? 0)
          const kind = isBgFromRegister
            ? 'fact'
            : (assumptions.kinds?.[meta.key] ?? 'estimate')
          const note = derivedNotes?.[meta.key]

          return (
            <div
              key={meta.key}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)]">{meta.label}</span>
                <FactEstimateBadge kind={kind} />
              </div>
              {isBgFromRegister && (
                <p className="mt-1 text-[10px] font-medium text-[var(--accent)]">
                  from uploaded BG register
                </p>
              )}
              {note && (
                <p className="mt-1 text-[10px] font-medium text-[var(--text-secondary)]">{note}</p>
              )}
              <div className="mt-2 flex items-center gap-2">
                <Input
                  type="number"
                  step={meta.step}
                  value={rawVal}
                  onChange={(e) => {
                    const num = Number(e.target.value)
                    onChange({
                      ...assumptions,
                      [meta.key]: Number.isNaN(num) ? 0 : num,
                    })
                  }}
                  className="tabular-nums"
                />
                <span className="shrink-0 text-xs text-[var(--text-muted)]">{meta.unit}</span>
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
