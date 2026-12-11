import React from 'react'
import { Card, ProgressBar } from './ui/primitives'
import { cn } from '@/lib/utils'

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  accentColor = 'text-[var(--text-primary)]',
  progress,
  progressColor = 'bg-[var(--accent)]',
  className,
}: {
  title: string
  value: React.ReactNode
  subtitle?: string
  icon?: React.ReactNode
  accentColor?: string
  progress?: { value: number; max: number; label?: string }
  progressColor?: string
  className?: string
}) {
  return (
    <Card
      className={cn(
        'p-5 hover:border-[var(--border-strong)] hover:-translate-y-0.5',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-muted)]">{title}</p>
          <div
            className={cn(
              'mt-2 font-heading text-2xl font-bold tracking-tight tabular-nums',
              accentColor
            )}
          >
            {value}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {subtitle}
            </p>
          )}
        </div>
        {icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--accent)]">
            {icon}
          </div>
        )}
      </div>

      {progress && (
        <div className="mt-4 space-y-1.5">
          <ProgressBar
            value={progress.value}
            max={progress.max}
            colorClass={progressColor}
          />
          {progress.label && (
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {progress.label}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
