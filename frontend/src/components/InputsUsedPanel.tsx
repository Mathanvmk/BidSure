import { FolderKanban, ReceiptIndianRupee, Shield, Landmark } from 'lucide-react'
import { InputsUsedSummary } from '@/types/bidsure'
import { CurrencyText } from './CurrencyText'
import { Card, CardContent, CardHeader, CardTitle } from './ui/primitives'

export function InputsUsedPanel({ inputsUsed }: { inputsUsed: InputsUsedSummary }) {
  return (
    <Card data-testid="inputs-used-panel">
      <CardHeader className="pb-3">
        <CardTitle>Inputs used</CardTitle>
        <p className="text-xs text-[#9AA6D1]">
          Exact contractor portfolio records, receivables, and bank limits included in this 13-week run
        </p>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Ongoing Projects */}
        <div className="rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[#9AA6D1]">
            <span className="font-medium uppercase tracking-wider">Ongoing Projects</span>
            <FolderKanban className="h-4 w-4 text-[#F7B04A]" />
          </div>
          <p className="mt-1.5 font-heading text-lg font-bold text-[#E8ECFF] tabular-nums">
            {inputsUsed.ongoing_projects_count} of {inputsUsed.total_projects_count}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {inputsUsed.ongoing_project_names.length > 0 ? (
              inputsUsed.ongoing_project_names.map((name) => (
                <span
                  key={name}
                  className="rounded-md border border-[#26305A] bg-[#121A3A] px-2 py-0.5 text-[11px] text-[#E8ECFF]"
                >
                  {name}
                </span>
              ))
            ) : (
              <span className="text-xs text-[#9AA6D1]">None included</span>
            )}
          </div>
        </div>

        {/* RA Bills */}
        <div className="rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[#9AA6D1]">
            <span className="font-medium uppercase tracking-wider">RA Bills Included</span>
            <ReceiptIndianRupee className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-heading text-lg font-bold text-[#E8ECFF] tabular-nums">
              {inputsUsed.ra_bills_included_count} of {inputsUsed.total_ra_bills_count}
            </span>
            <span className="text-xs font-semibold text-[#22D3EE] tabular-nums">
              <CurrencyText value={inputsUsed.ra_bills_included_total} />
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {inputsUsed.included_ra_bill_numbers.length > 0 ? (
              inputsUsed.included_ra_bill_numbers.map((bill) => (
                <span
                  key={bill}
                  className="rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2 py-0.5 text-[11px] font-medium text-[#22D3EE]"
                >
                  {bill}
                </span>
              ))
            ) : (
              <span className="text-xs text-[#9AA6D1]">No near-term RA inflows</span>
            )}
          </div>
        </div>

        {/* Active BGs */}
        <div className="rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[#9AA6D1]">
            <span className="font-medium uppercase tracking-wider">Active BGs Included</span>
            <Shield className="h-4 w-4 text-[#A78BFA]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-heading text-lg font-bold text-[#E8ECFF] tabular-nums">
              {inputsUsed.bgs_included_count} of {inputsUsed.total_bgs_count}
            </span>
            <span className="text-xs font-semibold text-[#A78BFA] tabular-nums">
              <CurrencyText value={inputsUsed.bgs_included_total} />
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {inputsUsed.included_bg_numbers.length > 0 ? (
              inputsUsed.included_bg_numbers.map((bg) => (
                <span
                  key={bg}
                  className="rounded-md border border-[#A78BFA]/30 bg-[#A78BFA]/10 px-2 py-0.5 text-[11px] font-medium text-[#A78BFA]"
                >
                  {bg}
                </span>
              ))
            ) : (
              <span className="text-xs text-[#9AA6D1]">No active BGs</span>
            )}
          </div>
        </div>

        {/* Opening Cash & Bank Limits */}
        <div className="rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[#9AA6D1]">
            <span className="font-medium uppercase tracking-wider">Cash &amp; Bank Limits</span>
            <Landmark className="h-4 w-4 text-[#34D399]" />
          </div>
          <div className="mt-2 space-y-1.5 text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[#9AA6D1]">Opening Cash</span>
              <span className="font-semibold text-[#34D399]">
                <CurrencyText value={inputsUsed.opening_cash} />
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9AA6D1]">CC/OD Limit</span>
              <span className="font-semibold text-[#E8ECFF]">
                <CurrencyText value={inputsUsed.cc_od_limit} />
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9AA6D1]">CC/OD Headroom</span>
              <span className="font-semibold text-[#22D3EE]">
                <CurrencyText value={inputsUsed.cc_od_headroom} />
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9AA6D1]">BG Used / Limit</span>
              <span className="font-semibold text-[#E8ECFF]">
                <CurrencyText value={inputsUsed.bg_used} /> /{' '}
                <CurrencyText value={inputsUsed.bg_limit} />
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
