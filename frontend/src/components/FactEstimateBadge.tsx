import { DataKind } from '@/types/bidsure'
import { cn } from '@/lib/utils'

export function FactEstimateBadge({
  kind,
  className,
}: {
  kind: DataKind
  className?: string
}) {
  const isFact = kind === 'fact'
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
        isFact
          ? 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--status-renegotiate-border)] bg-[var(--status-renegotiate-bg)] text-[var(--status-renegotiate)]',
        className
      )}
    >
      {isFact ? 'Fact' : 'Estimate'}
    </span>
  )
}
