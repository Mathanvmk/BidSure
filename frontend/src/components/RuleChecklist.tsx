import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react'
import { RuleResult } from '@/types/bidsure'
import { Card, CardHeader, CardTitle, CardContent } from './ui/primitives'
import { formatINRCompact } from '@/lib/format'
import { cn } from '@/lib/utils'

function formatRuleMetric(value: number, unit: string): string {
  if (unit === 'INR') return formatINRCompact(value)
  if (unit === '%') return `${value.toFixed(1)}%`
  if (unit === 'days') return `${Math.round(value)} days`
  return `${value} ${unit}`.trim()
}

export function RuleChecklist({ rules }: { rules: RuleResult[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Key Financial Checkpoints</CardTitle>
        <p className="text-xs text-[var(--text-secondary)]">
          Rule-by-rule verification against your bank limits.
        </p>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {rules.map((rule) => {
          const isWarn = !rule.passed && rule.rule_id.includes('stress')
          const Icon = rule.passed
            ? CheckCircle2
            : isWarn
              ? AlertTriangle
              : XCircle
          const color = rule.passed
            ? 'text-[var(--status-proceed)]'
            : isWarn
              ? 'text-[var(--status-reassess)]'
              : 'text-[var(--status-defer)]'
          const border = rule.passed
            ? 'border-[var(--status-proceed-border)]'
            : isWarn
              ? 'border-[var(--status-reassess-border)]'
              : 'border-[var(--status-defer-border)]'

          return (
            <div
              key={rule.rule_id}
              className={cn('rounded-xl border bg-[var(--bg-subtle)]/60 p-3.5', border)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', color)} />
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {rule.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {rule.detail}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className={cn('text-xs font-semibold', color)}>
                    {formatRuleMetric(rule.actual_value, rule.unit)}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Target: {formatRuleMetric(rule.threshold_value, rule.unit)}
                  </p>
                </div>
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
