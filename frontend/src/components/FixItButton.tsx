import { Sparkles, ArrowRight, Loader2 } from 'lucide-react'
import { FixItSuggestion } from '@/types/bidsure'
import { StatusBadge } from './StatusBadge'
import { cn } from '@/lib/utils'

export function FixItButton({
  suggestion,
  active = false,
  loading = false,
  onClick,
}: {
  suggestion: FixItSuggestion
  active?: boolean
  loading?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={cn(
        'flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
        active
          ? 'border-[#F7B04A] bg-[#F7B04A]/10 shadow-md shadow-[#F7B04A]/10'
          : 'border-[#26305A] bg-[#0B1026]/80 hover:border-[#F7B04A]/60 hover:bg-[#172149]'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-[#E8ECFF]">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#F7B04A]" />
          ) : (
            <Sparkles className="h-4 w-4 text-[#F7B04A]" />
          )}
          {suggestion.label}
        </span>
        <div className="flex items-center gap-1.5">
          {suggestion.flipped && (
            <span className="rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#34D399] border border-[#34D399]/30">
              Flips Decision
            </span>
          )}
          <ArrowRight className="h-3.5 w-3.5 text-[#9AA6D1]" />
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-[11px] text-[#9AA6D1]">Projected outcome:</span>
        <StatusBadge outcome={suggestion.new_outcome} size="sm" />
      </div>
    </button>
  )
}
