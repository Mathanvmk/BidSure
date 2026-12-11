import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Loader({
  label = 'Loading...',
  sublabel,
  className,
}: {
  label?: string
  sublabel?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center',
        className
      )}
    >
      <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
      <p className="mt-3 font-heading text-sm font-semibold text-[var(--text-primary)]">
        {label}
      </p>
      {sublabel && <p className="mt-1 text-xs text-[var(--text-secondary)]">{sublabel}</p>}
      <div className="mt-6 grid w-full max-w-md grid-cols-3 gap-2">
        <div className="h-2 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
        <div className="h-2 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
        <div className="h-2 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
      </div>
    </div>
  )
}
