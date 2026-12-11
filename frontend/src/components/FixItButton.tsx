import { Sparkles, ArrowRight, Loader2 } from 'lucide-react'
import { FixItSuggestion } from '@/types/bidsure'
import { StatusBadge } from './StatusBadge'
import { cn } from '@/lib/utils'

export function FixItButton({
  suggestion,
  active = false,
  loading = false,
  onClick,
}: {
  suggestion: FixItSuggestion
  active?: boolean
  loading?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={cn(
        'flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
        active
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 hover:border-[var(--accent)]/50 hover:bg-[var(--bg-hover)]'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
          ) : (
            <Sparkles className="h-4 w-4 text-[var(--accent)]" />
          )}
          {suggestion.label}
        </span>
        <div className="flex items-center gap-1.5">
          {suggestion.flipped && (
            <span className="rounded border border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--status-proceed)]">
              Flips Decision
            </span>
          )}
          <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-[11px] text-[var(--text-muted)]">Projected outcome:</span>
        <StatusBadge outcome={suggestion.new_outcome} size="sm" />
      </div>
    </button>
  )
}
