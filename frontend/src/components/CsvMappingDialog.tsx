import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { CsvMappingResponse } from '@/types/bidsure'
import { Button, Dialog, Select } from './ui/primitives'
import { cn } from '@/lib/utils'

const TARGET_FIELDS_BY_ENTITY: Record<string, string[]> = {
  projects: [
    'id',
    'name',
    'client_name',
    'contract_value',
    'total_cost',
    'monthly_burn',
    'retention_pct',
    'retention_held',
    'vendor_dues',
    'start_date',
    'end_date',
    'status',
  ],
  ra_bills: [
    'id',
    'project_id',
    'project_name',
    'bill_number',
    'amount',
    'retention_pct',
    'raised_date',
    'due_date',
    'paid_date',
    'status',
  ],
  bank_facilities: [
    'id',
    'bank_name',
    'facility_type',
    'limit_amount',
    'used_amount',
    'cash_in_hand',
    'interest_rate_pct',
  ],
  bank_guarantees: [
    'id',
    'project_id',
    'project_name',
    'bg_number',
    'bank_name',
    'amount',
    'margin_pct',
    'margin_amount',
    'issue_date',
    'expiry_date',
    'status',
  ],
}

export function CsvMappingDialog({
  open,
  mappingData,
  confirming = false,
  onClose,
  onConfirm,
}: {
  open: boolean
  mappingData: CsvMappingResponse | null
  confirming?: boolean
  onClose: () => void
  onConfirm: (columnMap: Record<string, string>) => void
}) {
  const [columnMap, setColumnMap] = useState<Record<string, string>>({})
  const [confirmedLowScores, setConfirmedLowScores] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!mappingData) return
    const nextMap: Record<string, string> = {}
    const nextConfirm: Record<string, boolean> = {}
    for (const m of mappingData.mappings) {
      nextMap[m.source_column] = m.target_field ?? ''
      if (!m.needs_confirmation) {
        nextConfirm[m.source_column] = true
      }
    }
    setColumnMap(nextMap)
    setConfirmedLowScores(nextConfirm)
  }, [mappingData])

  if (!mappingData) return null

  const targetOptions =
    mappingData.available_target_fields ??
    TARGET_FIELDS_BY_ENTITY[mappingData.entity_type] ??
    []

  const lowConfidenceItems = mappingData.mappings.filter((m) => m.needs_confirmation)
  const allLowConfirmed = lowConfidenceItems.every(
    (m) => confirmedLowScores[m.source_column] === true
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Confirm Column Mapping — ${mappingData.filename}`}
      description={`Detected ${mappingData.row_count} rows for ${mappingData.entity_type}.`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="space-y-2.5">
          {mappingData.mappings.map((m) => {
            const isLow = m.needs_confirmation
            return (
              <div
                key={m.source_column}
                className={cn(
                  'rounded-xl border p-3.5',
                  isLow
                    ? 'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60'
                )}
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_200px_110px] sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-heading text-sm font-semibold text-[var(--text-primary)]">
                        {m.source_column}
                      </span>
                      {isLow ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-reassess-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-reassess)]">
                          <AlertTriangle className="h-3 w-3" />
                          Confirm
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-proceed-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-proceed)]">
                          <CheckCircle2 className="h-3 w-3" />
                          Matched
                        </span>
                      )}
                    </div>
                    {m.sample_values && m.sample_values.length > 0 && (
                      <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                        Samples: {m.sample_values.slice(0, 2).join(', ')}
                      </p>
                    )}
                  </div>

                  <Select
                    value={columnMap[m.source_column] ?? m.target_field ?? ''}
                    onChange={(e) =>
                      setColumnMap((prev) => ({
                        ...prev,
                        [m.source_column]: e.target.value,
                      }))
                    }
                  >
                    <option value="">-- Ignore Column --</option>
                    {targetOptions.map((tf) => (
                      <option key={tf} value={tf}>
                        {tf}
                      </option>
                    ))}
                  </Select>

                  <div className="text-right tabular-nums">
                    <span
                      className={cn(
                        'text-xs font-semibold',
                        m.confidence >= 80
                          ? 'text-[var(--status-proceed)]'
                          : m.confidence >= 60
                            ? 'text-[var(--status-reassess)]'
                            : 'text-[var(--status-defer)]'
                      )}
                    >
                      {Math.round(m.confidence)}% match
                    </span>
                  </div>
                </div>

                {isLow && (
                  <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-[var(--status-reassess)]">
                    <input
                      type="checkbox"
                      checked={confirmedLowScores[m.source_column] ?? false}
                      onChange={(e) =>
                        setConfirmedLowScores((prev) => ({
                          ...prev,
                          [m.source_column]: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-[var(--accent)]"
                    />
                    <span>Confirm mapping &ldquo;{m.source_column}&rdquo; to target field</span>
                  </label>
                )}
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
          <Button variant="ghost" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(columnMap)}
            disabled={!allLowConfirmed || confirming}
            type="button"
          >
            {confirming ? 'Importing...' : `Import ${mappingData.row_count} Rows`}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
