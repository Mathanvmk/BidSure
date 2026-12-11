import { FolderKanban, ReceiptIndianRupee, Shield, Landmark } from 'lucide-react'
import { InputsUsedSummary } from '@/types/bidsure'
import { CurrencyText } from './CurrencyText'
import { Card, CardContent, CardHeader, CardTitle } from './ui/primitives'

export function InputsUsedPanel({ inputsUsed }: { inputsUsed: InputsUsedSummary }) {
  return (
    <Card data-testid="inputs-used-panel">
      <CardHeader className="pb-3">
        <CardTitle>Inputs Used</CardTitle>
        <p className="text-xs text-[var(--text-secondary)]">
          Portfolio records, receivables, and bank limits included in this forecast.
        </p>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-medium">Ongoing Projects</span>
            <FolderKanban className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <p className="mt-1.5 font-heading text-lg font-bold text-[var(--text-primary)] tabular-nums">
            {inputsUsed.ongoing_projects_count} of {inputsUsed.total_projects_count}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {inputsUsed.ongoing_project_names.length > 0 ? (
              inputsUsed.ongoing_project_names.map((name) => (
                <span
                  key={name}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]"
                >
                  {name}
                </span>
              ))
            ) : (
              <span className="text-xs text-[var(--text-muted)]">None included</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-medium">RA Bills Included</span>
            <ReceiptIndianRupee className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-heading text-lg font-bold text-[var(--text-primary)] tabular-nums">
              {inputsUsed.ra_bills_included_count} of {inputsUsed.total_ra_bills_count}
            </span>
            <span className="text-xs font-semibold text-[var(--accent)] tabular-nums">
              <CurrencyText value={inputsUsed.ra_bills_included_total} />
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {inputsUsed.included_ra_bill_numbers.length > 0 ? (
              inputsUsed.included_ra_bill_numbers.map((bill) => (
                <span
                  key={bill}
                  className="rounded-md border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                >
                  {bill}
                </span>
              ))
            ) : (
              <span className="text-xs text-[var(--text-muted)]">No near-term inflows</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-medium">Active BGs Included</span>
            <Shield className="h-4 w-4 text-[var(--status-renegotiate)]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-heading text-lg font-bold text-[var(--text-primary)] tabular-nums">
              {inputsUsed.bgs_included_count} of {inputsUsed.total_bgs_count}
            </span>
            <span className="text-xs font-semibold text-[var(--status-renegotiate)] tabular-nums">
              <CurrencyText value={inputsUsed.bgs_included_total} />
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {inputsUsed.included_bg_numbers.length > 0 ? (
              inputsUsed.included_bg_numbers.map((bg) => (
                <span
                  key={bg}
                  className="rounded-md border border-[var(--status-renegotiate-border)] bg-[var(--status-renegotiate-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-renegotiate)]"
                >
                  {bg}
                </span>
              ))
            ) : (
              <span className="text-xs text-[var(--text-muted)]">No active BGs</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-medium">Cash &amp; Bank Limits</span>
            <Landmark className="h-4 w-4 text-[var(--status-proceed)]" />
          </div>
          <div className="mt-2 space-y-1.5 text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Opening Cash</span>
              <span className="font-semibold text-[var(--status-proceed)]">
                <CurrencyText value={inputsUsed.opening_cash} />
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">CC/OD Limit</span>
              <span className="font-semibold text-[var(--text-primary)]">
                <CurrencyText value={inputsUsed.cc_od_limit} />
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Unused CC/OD</span>
              <span className="font-semibold text-[var(--accent)]">
                <CurrencyText value={inputsUsed.cc_od_headroom} />
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">BG Used / Limit</span>
              <span className="font-semibold text-[var(--text-primary)]">
                <CurrencyText value={inputsUsed.bg_used} /> /{' '}
                {inputsUsed.bg_limit_provided === false ? (
                  'Not provided'
                ) : (
                  <CurrencyText value={inputsUsed.bg_limit} />
                )}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
