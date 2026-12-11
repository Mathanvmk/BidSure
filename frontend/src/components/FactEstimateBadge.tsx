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
          ? 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#22D3EE]'
          : 'border-[#A78BFA]/35 bg-[#A78BFA]/10 text-[#A78BFA]',
        className
      )}
    >
      {isFact ? 'Fact' : 'Estimate'}
    </span>
  )
}
