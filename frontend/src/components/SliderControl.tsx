import { cn } from '@/lib/utils'

export function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  helperText,
  onChange,
  className,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  helperText?: string
  onChange: (next: number) => void
  className?: string
}) {
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--text-primary)]">{label}</span>
        <span className="tabular-nums rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--bg-subtle)] accent-[var(--accent)]"
      />
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
        <span>
          {min}
          {unit}
        </span>
        {helperText && <span>{helperText}</span>}
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  )
}
