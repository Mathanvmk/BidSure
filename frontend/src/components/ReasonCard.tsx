import { useState } from 'react'
import { HelpCircle, X } from 'lucide-react'
import { ReasonItem } from '@/types/bidsure'
import { FactEstimateBadge } from './FactEstimateBadge'

export function ReasonCard({ reason, index }: { reason: ReasonItem; index: number }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="relative rounded-xl border border-[#26305A] bg-[#121A3A] p-4 shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F7B04A]/15 text-xs font-bold text-[#F7B04A] border border-[#F7B04A]/35 tabular-nums">
            {index + 1}
          </span>
          <div>
            <h4 className="font-heading text-sm font-semibold text-[#E8ECFF]">
              {reason.title}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-[#9AA6D1]">
              {reason.summary}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#26305A] bg-[#0B1026] px-2.5 py-1 text-xs font-medium text-[#22D3EE] hover:border-[#22D3EE]/50 cursor-pointer"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          why?
        </button>
      </div>

      {open && (
        <div className="mt-3 rounded-xl border border-[#22D3EE]/35 bg-[#0B1026] p-3.5 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-[#26305A]">
            <span className="font-heading font-semibold text-[#22D3EE]">
              Inputs &amp; Source Evidence
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[#9AA6D1] hover:text-[#E8ECFF]"
              aria-label="Close popover"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {Object.entries(reason.inputs ?? {}).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between rounded-lg bg-[#121A3A] px-2.5 py-1.5"
              >
                <span className="text-[#9AA6D1]">{k}</span>
                <span className="font-semibold text-[#E8ECFF] tabular-nums">
                  {String(v)}
                </span>
              </div>
            ))}
          </div>

          {reason.source_refs && reason.source_refs.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA6D1]">
                Source References
              </p>
              {reason.source_refs.map((ref, idx) => {
                const isEstimate = ref.toLowerCase().includes('estimate')
                return (
                  <div
                    key={`${ref}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#26305A]/70 bg-[#121A3A]/70 px-2.5 py-1.5"
                  >
                    <span className="text-[#E8ECFF]">{ref}</span>
                    <FactEstimateBadge kind={isEstimate ? 'estimate' : 'fact'} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
