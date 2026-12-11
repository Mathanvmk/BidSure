import { formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'

export function CurrencyText({
  value,
  compact = true,
  className,
}: {
  value: number | null | undefined
  compact?: boolean
  className?: string
}) {
  const full = formatINR(value, { compact: false })
  const display = formatINR(value, { compact })

  return (
    <span className={cn('tabular-nums', className)} title={full}>
      {display}
    </span>
  )
}
