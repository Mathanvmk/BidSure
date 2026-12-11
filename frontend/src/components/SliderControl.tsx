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
        <span className="text-sm font-medium text-[#E8ECFF]">{label}</span>
        <span className="tabular-nums rounded-md border border-[#26305A] bg-[#0B1026] px-2.5 py-0.5 text-xs font-semibold text-[#F7B04A]">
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
        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#0B1026] accent-[#F7B04A]"
      />
      <div className="flex items-center justify-between text-[11px] text-[#9AA6D1] tabular-nums">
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
