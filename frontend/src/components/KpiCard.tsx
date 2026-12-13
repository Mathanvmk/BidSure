import React from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, ProgressBar } from './ui/primitives'
import { cn } from '@/lib/utils'

export function KpiCard({
  title,
  value,
  subtitle,
  badge,
  badgeTone = 'neutral',
  icon,
  to,
  accentColor,
  progress,
  progressColor = 'bg-[var(--accent)]',
  className,
}: {
  title: string
  value: React.ReactNode
  subtitle?: string
  badge?: string
  badgeTone?: 'proceed' | 'reassess' | 'defer' | 'accent' | 'neutral'
  icon?: React.ReactNode
  to?: string
  accentColor?: string
  progress?: { value: number; max: number; label?: string }
  progressColor?: string
  className?: string
}) {
  const dotClass =
    badgeTone === 'proceed'
      ? 'bg-[var(--status-proceed)]'
      : badgeTone === 'reassess'
      ? 'bg-[var(--status-reassess)]'
      : badgeTone === 'defer'
      ? 'bg-[var(--status-defer)]'
      : badgeTone === 'accent'
      ? 'bg-[var(--accent)]'
      : 'bg-[var(--text-muted)]'

  const cardInner = (
    <Card
      className={cn(
        'aura-card group relative flex h-full flex-col justify-between p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-md',
        to && 'cursor-pointer',
        className
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
            {title}
          </p>
          <div className="flex items-center gap-1">
            {icon && (
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors group-hover:border-[var(--accent)]/40 group-hover:text-[var(--accent)]">
                {icon}
              </span>
            )}
            {to && (
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)] group-hover:opacity-100" />
            )}
          </div>
        </div>

        <div
          className={cn(
            'mt-3 font-heading text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] tabular-nums',
            accentColor
          )}
        >
          {value}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {(badge || subtitle) && (
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
            {badge && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClass)} />}
            <span className="truncate">{subtitle ?? badge}</span>
          </div>
        )}

        {progress && (
          <div className="space-y-1">
            <ProgressBar
              value={progress.value}
              max={progress.max}
              colorClass={progressColor}
            />
            {progress.label && (
              <p className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                {progress.label}
              </p>
            )}
          </div>
        )}
      </div>
    </Card>
  )

  if (to) {
    return (
      <Link to={to} className="block h-full focus-visible:outline-none">
        {cardInner}
      </Link>
    )
  }

  return cardInner
}
