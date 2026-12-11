import { cn } from '@/lib/utils'
import { DecisionOutcome } from '@/types/bidsure'

type BadgePalette = { bg: string; text: string; border: string; dot: string }

const PALETTE: Record<string, BadgePalette> = {
  PROCEED: {
    bg: 'bg-[var(--status-proceed-bg)]',
    text: 'text-[var(--status-proceed)]',
    border: 'border-[var(--status-proceed-border)]',
    dot: 'bg-[var(--status-proceed)]',
  },
  REASSESS: {
    bg: 'bg-[var(--status-reassess-bg)]',
    text: 'text-[var(--status-reassess)]',
    border: 'border-[var(--status-reassess-border)]',
    dot: 'bg-[var(--status-reassess)]',
  },
  DEFER: {
    bg: 'bg-[var(--status-defer-bg)]',
    text: 'text-[var(--status-defer)]',
    border: 'border-[var(--status-defer-border)]',
    dot: 'bg-[var(--status-defer)]',
  },
  RENEGOTIATE: {
    bg: 'bg-[var(--status-renegotiate-bg)]',
    text: 'text-[var(--status-renegotiate)]',
    border: 'border-[var(--status-renegotiate-border)]',
    dot: 'bg-[var(--status-renegotiate)]',
  },
  INCOMPLETE: {
    bg: 'bg-[var(--status-incomplete-bg)]',
    text: 'text-[var(--status-incomplete)]',
    border: 'border-[var(--status-incomplete-border)]',
    dot: 'bg-[var(--status-incomplete)]',
  },
}

function resolvePalette(label: string): BadgePalette {
  const upper = label.trim().toUpperCase()
  if (PALETTE[upper]) return PALETTE[upper]
  if (['VERIFIED', 'PAID', 'ACTIVE', 'COMPLETED', 'PROVIDED'].includes(upper)) {
    return PALETTE.PROCEED
  }
  if (['ONGOING'].includes(upper)) {
    return PALETTE.RENEGOTIATE
  }
  if (['NEEDS REVIEW', 'PENDING', 'EXPIRING SOON'].includes(upper)) {
    return PALETTE.REASSESS
  }
  if (['CRITICAL', 'OVERDUE', 'MISSING'].includes(upper)) {
    return PALETTE.DEFER
  }
  return PALETTE.INCOMPLETE
}

export function StatusBadge({
  outcome,
  status,
  size = 'md',
  className,
}: {
  outcome?: DecisionOutcome
  status?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const label = outcome ?? status ?? 'UNKNOWN'
  const style = resolvePalette(label)
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px]'
      : size === 'lg'
      ? 'px-3.5 py-1.5 text-sm'
      : 'px-2.5 py-1 text-xs'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide',
        style.bg,
        style.text,
        style.border,
        sizeClass,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {label}
    </span>
  )
}
