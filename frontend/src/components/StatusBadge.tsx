import { DecisionOutcome } from '@/types/bidsure'
import { cn } from '@/lib/utils'

const OUTCOME_STYLES: Record<
  DecisionOutcome,
  { bg: string; text: string; border: string; dot: string }
> = {
  PROCEED: {
    bg: 'bg-[#34D399]/15',
    text: 'text-[#34D399]',
    border: 'border-[#34D399]/40',
    dot: 'bg-[#34D399]',
  },
  REASSESS: {
    bg: 'bg-[#FBBF24]/15',
    text: 'text-[#FBBF24]',
    border: 'border-[#FBBF24]/40',
    dot: 'bg-[#FBBF24]',
  },
  DEFER: {
    bg: 'bg-[#F87171]/15',
    text: 'text-[#F87171]',
    border: 'border-[#F87171]/40',
    dot: 'bg-[#F87171]',
  },
  RENEGOTIATE: {
    bg: 'bg-[#818CF8]/15',
    text: 'text-[#818CF8]',
    border: 'border-[#818CF8]/40',
    dot: 'bg-[#818CF8]',
  },
}

export function StatusBadge({
  outcome,
  size = 'md',
  className,
}: {
  outcome: DecisionOutcome
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const style = OUTCOME_STYLES[outcome] ?? OUTCOME_STYLES.REASSESS
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px]'
      : size === 'lg'
        ? 'px-3.5 py-1.5 text-sm'
        : 'px-2.5 py-1 text-xs'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-heading font-semibold tracking-wide',
        style.bg,
        style.text,
        style.border,
        sizeClass,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {outcome}
    </span>
  )
}
