import { CheckCircle2, AlertTriangle, Play, Sparkles } from 'lucide-react'
import { CloseGapLever, CloseGapResult } from '@/types/bidsure'
import { StatusBadge } from './StatusBadge'
import { Button, Card, CardContent, CardHeader, CardTitle } from './ui/primitives'
import { cn } from '@/lib/utils'

export function CloseGapCard({
  closeGap,
  activeLeverId,
  onApplyLever,
  applying = false,
}: {
  closeGap: CloseGapResult
  activeLeverId?: string | null
  onApplyLever: (lever: CloseGapLever) => void
  applying?: boolean
}) {
  if (!closeGap.needed || closeGap.levers.length === 0) return null

  return (
    <Card className="border-[var(--accent)]/30" data-testid="close-gap-card">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-[var(--accent)]">
              <Sparkles className="h-4 w-4" />
              How to close the gap
            </CardTitle>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Levers computed by re-running the financial engine.
            </p>
            {closeGap.blocking_rule && (
              <p
                className="mt-1.5 text-xs font-semibold text-[var(--status-defer)]"
                data-testid="close-gap-blocking-rule"
              >
                Blocking rule: {closeGap.blocking_rule}
              </p>
            )}
          </div>
          <StatusBadge outcome={closeGap.baseline_outcome} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {closeGap.levers.map((lever) => {
          const isActive = activeLeverId === lever.id
          return (
            <div
              key={lever.id}
              data-testid={`close-gap-row-${lever.id}`}
              className={cn(
                'flex flex-col gap-3 rounded-xl border p-4 transition-all lg:flex-row lg:items-center lg:justify-between',
                isActive
                  ? 'border-[var(--status-proceed)] bg-[var(--status-proceed-bg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)]'
              )}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-sm font-semibold text-[var(--text-primary)]">
                    {lever.lever}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                      lever.sufficient
                        ? 'border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] text-[var(--status-proceed)]'
                        : 'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] text-[var(--status-reassess)]'
                    )}
                  >
                    {lever.sufficient ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    {lever.status_label ||
                      (lever.sufficient ? 'sufficient on its own' : 'not enough on its own')}
                  </span>
                  <StatusBadge outcome={lever.resulting_outcome} size="sm" />
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span>
                    Current: <strong className="text-[var(--text-primary)]">{lever.current_display}</strong>
                  </span>
                  <span>→</span>
                  <span>
                    Required: <strong className="text-[var(--accent)]">{lever.required_display}</strong>
                  </span>
                </div>

                <p className="text-[11px] text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text-secondary)]">Risks that remain:</span>{' '}
                  {lever.risks_that_remain}
                </p>
              </div>

              <div className="shrink-0">
                <Button
                  size="sm"
                  variant={isActive ? 'secondary' : 'primary'}
                  disabled={applying}
                  onClick={() => onApplyLever(lever)}
                >
                  <Play className="h-3.5 w-3.5" />
                  {isActive ? 'Applied' : 'Apply and re-run'}
                </Button>
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
