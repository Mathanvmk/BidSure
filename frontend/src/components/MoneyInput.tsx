import { useEffect, useState } from 'react'
import { formatINR, formatINRCompact } from '@/lib/format'
import { cn } from '@/lib/utils'

export type MoneyUnit = 'INR' | 'L' | 'Cr'

const UNIT_FACTORS: Record<MoneyUnit, number> = {
  INR: 1,
  L: 1e5,
  Cr: 1e7,
}

function pickInitialUnit(value: number, fallback: MoneyUnit): MoneyUnit {
  const abs = Math.abs(value || 0)
  if (abs >= 1e7) return 'Cr'
  if (abs >= 1e5) return 'L'
  if (abs > 0 && abs < 1e5) return 'INR'
  return fallback
}

function formatScaled(value: number, unit: MoneyUnit): string {
  if (!value) return '0'
  const scaled = value / UNIT_FACTORS[unit]
  if (unit === 'INR') return String(Math.round(scaled))
  return Number(scaled.toFixed(4)).toString()
}

export function MoneyInput({
  label,
  value,
  onChange,
  defaultUnit = 'L',
  required = false,
  className,
}: {
  label: string
  value: number
  onChange: (inrValue: number) => void
  defaultUnit?: MoneyUnit
  required?: boolean
  className?: string
}) {
  const [unit, setUnit] = useState<MoneyUnit>(() => pickInitialUnit(value, defaultUnit))
  const [draft, setDraft] = useState<string>(() => formatScaled(value, pickInitialUnit(value, defaultUnit)))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) {
      setDraft(formatScaled(value, unit))
    }
  }, [value, unit, focused])

  const switchUnit = (nextUnit: MoneyUnit) => {
    setUnit(nextUnit)
    setDraft(formatScaled(value, nextUnit))
  }

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)] tabular-nums">
          {formatINRCompact(value)}
        </span>
      </div>

      <div className="flex h-9 items-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
        <input
          type="number"
          min={0}
          step="any"
          required={required}
          value={draft}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            setDraft(formatScaled(value, unit))
          }}
          onChange={(e) => {
            const raw = e.target.value
            setDraft(raw)
            if (raw === '') {
              onChange(0)
              return
            }
            const parsed = Number(raw)
            if (!Number.isNaN(parsed) && parsed >= 0) {
              onChange(Math.round(parsed * UNIT_FACTORS[unit]))
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-[var(--text-primary)] tabular-nums focus:outline-none"
        />

        <div className="flex h-full shrink-0 items-center border-l border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
          {(['INR', 'L', 'Cr'] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => switchUnit(u)}
              className={cn(
                'h-full rounded-lg px-2 font-mono text-[10px] font-semibold transition-colors cursor-pointer',
                unit === u
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
              title={u === 'INR' ? 'Exact Rupees' : u === 'L' ? 'Lakhs' : 'Crores'}
            >
              {u === 'INR' ? '₹' : u}
            </button>
          ))}
        </div>
      </div>

      <p className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
        Exact: {formatINR(value)}
      </p>
    </div>
  )
}
