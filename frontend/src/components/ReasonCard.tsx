import { useState } from 'react'
import { HelpCircle, X } from 'lucide-react'
import { ReasonItem } from '@/types/bidsure'
import { FactEstimateBadge } from './FactEstimateBadge'

export function ReasonCard({ reason, index }: { reason: ReasonItem; index: number }) {
  const [open, setOpen] = useState(false)

  return (
    <div
      style={{ boxShadow: 'var(--shadow-card)' }}
      className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--accent)] tabular-nums">
            {index + 1}
          </span>
          <div>
            <h4 className="font-heading text-sm font-semibold text-[var(--text-primary)]">
              {reason.title}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {reason.summary}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)]/40 cursor-pointer"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          Why?
        </button>
      </div>

      {open && (
        <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 text-xs">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <span className="font-heading font-semibold text-[var(--accent)]">
              Inputs &amp; Source Evidence
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Close popover"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {Object.entries(reason.inputs ?? {}).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5"
              >
                <span className="text-[var(--text-muted)]">{k}</span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {String(v)}
                </span>
              </div>
            ))}
          </div>

          {reason.source_refs && reason.source_refs.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Source References
              </p>
              {reason.source_refs.map((ref, idx) => {
                const isEstimate = ref.toLowerCase().includes('estimate')
                return (
                  <div
                    key={`${ref}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  >
                    <span className="text-[var(--text-primary)]">{ref}</span>
                    <FactEstimateBadge kind={isEstimate ? 'estimate' : 'fact'} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
