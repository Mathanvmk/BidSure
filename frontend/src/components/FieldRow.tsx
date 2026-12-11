import { CheckCircle2, AlertCircle, FileSearch, Sparkles, Edit3 } from 'lucide-react'
import { TenderField } from '@/types/bidsure'
import { FactEstimateBadge } from './FactEstimateBadge'
import { Input } from './ui/primitives'
import { formatINR } from '@/lib/format'
import {
  computeFieldKind,
  FIELD_LABELS,
  isEmptyFieldValue,
  KEY_FIELD_SET,
  normalizeServerStatus,
  validateFieldRange,
} from '@/lib/verification'
import { cn } from '@/lib/utils'

export const KEY_FIELD_NAMES = KEY_FIELD_SET

export function FieldRow({
  field,
  onChangeValue,
  onToggleVerify,
  onUseCandidate,
  onFocusQuote,
  inputRef,
  isHighlighted = false,
}: {
  field: TenderField
  onChangeValue: (fieldName: string, nextValue: string | number | null) => void
  onToggleVerify: (fieldName: string, verified: boolean) => void
  onUseCandidate?: (fieldName: string) => void
  onFocusQuote?: (field: TenderField) => void
  inputRef?: (el: HTMLInputElement | null) => void
  isHighlighted?: boolean
}) {
  const isKey = field.required || KEY_FIELD_SET.has(field.field_name)
  const label = field.label || FIELD_LABELS[field.field_name] || field.field_name
  const isMoney =
    field.field_name === 'contract_value' || field.field_name === 'emd_amount'
  const isDate = field.field_name === 'start_date'
  const status = normalizeServerStatus(field.status)
  const effectiveKind = computeFieldKind(field)
  const rangeError = validateFieldRange(field)
  const isEmpty = isEmptyFieldValue(field.value)

  const badgeMeta =
    status === 'auto_verified'
      ? {
          text: 'Auto-matched',
          classes: 'border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399]',
          Icon: CheckCircle2,
        }
      : status === 'edited_needs_verify'
        ? {
            text: 'Edited, needs verify',
            classes: 'border-[#F7B04A]/45 bg-[#F7B04A]/15 text-[#F7B04A]',
            Icon: Edit3,
          }
        : {
            text: 'Needs review',
            classes: 'border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FBBF24]',
            Icon: AlertCircle,
          }

  const BadgeIcon = badgeMeta.Icon
  const inputDisplayValue =
    field.value === null || field.value === undefined ? '' : String(field.value)

  return (
    <div
      id={`field-row-${field.field_name}`}
      data-testid={`field-row-${field.field_name}`}
      className={cn(
        'rounded-xl border p-4 transition-all',
        isHighlighted
          ? 'border-[#F7B04A] bg-[#172149] ring-1 ring-[#F7B04A]/40'
          : status === 'needs_review' && !field.verified
            ? 'border-[#FBBF24]/50 bg-[#FBBF24]/5'
            : status === 'edited_needs_verify' && !field.verified
              ? 'border-[#F7B04A]/50 bg-[#F7B04A]/5'
              : field.verified
                ? 'border-[#34D399]/35 bg-[#121A3A]'
                : 'border-[#26305A] bg-[#121A3A] hover:border-[#364580]'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-sm font-semibold text-[#E8ECFF]">
            {label}
          </span>
          {isKey ? (
            <span className="rounded bg-[#F7B04A]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F7B04A] border border-[#F7B04A]/30">
              Key field
            </span>
          ) : (
            (isEmpty || !field.verified) && (
              <span className="rounded bg-[#26305A]/70 px-1.5 py-0.5 text-[10px] font-medium text-[#9AA6D1]">
                using default / not provided
              </span>
            )
          )}
          <FactEstimateBadge kind={effectiveKind} />
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
              badgeMeta.classes
            )}
          >
            <BadgeIcon className="h-3 w-3" />
            {badgeMeta.text}
          </span>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#26305A] bg-[#0B1026] px-2.5 py-1 text-xs font-medium text-[#E8ECFF] hover:border-[#34D399]/60">
          <input
            type="checkbox"
            aria-label={`Verify ${label}`}
            checked={field.verified}
            disabled={Boolean(rangeError) || (isKey && isEmpty)}
            onChange={(e) => onToggleVerify(field.field_name, e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[#26305A] accent-[#34D399]"
          />
          <span>{field.verified ? 'Verified' : 'Verify'}</span>
        </label>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[220px_1fr] sm:items-start">
        <div>
          <Input
            ref={inputRef}
            aria-label={label}
            type={isDate ? 'date' : 'number'}
            step={field.field_name.includes('pct') ? '0.5' : '1'}
            placeholder={isDate ? 'yyyy-mm-dd' : 'Enter value'}
            value={inputDisplayValue}
            onChange={(e) => {
              const raw = e.target.value
              if (raw === '') {
                onChangeValue(field.field_name, null)
              } else if (isDate) {
                onChangeValue(field.field_name, raw)
              } else {
                const parsed = Number(raw)
                onChangeValue(field.field_name, Number.isNaN(parsed) ? null : parsed)
              }
            }}
            className={cn(
              'tabular-nums font-medium',
              rangeError && 'border-[#F87171] focus:border-[#F87171]'
            )}
          />
          {rangeError && (
            <p className="mt-1 text-[11px] font-medium text-[#F87171]">{rangeError}</p>
          )}
          {!rangeError && isMoney && typeof field.value === 'number' && (
            <p className="mt-1 text-[11px] text-[#22D3EE] tabular-nums">
              {formatINR(field.value, { compact: true })} ({formatINR(field.value)})
            </p>
          )}
          {field.alternative_value !== null &&
            field.alternative_value !== undefined &&
            onUseCandidate && (
              <button
                type="button"
                onClick={() => onUseCandidate(field.field_name)}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#FBBF24]/45 bg-[#FBBF24]/15 px-2 py-1 text-[11px] font-semibold text-[#FBBF24] hover:bg-[#FBBF24]/25 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Use this ({field.alternative_display || String(field.alternative_value)})
              </button>
            )}
        </div>

        {field.source_quote ? (
          <button
            type="button"
            onClick={() => onFocusQuote?.(field)}
            className="group flex items-start gap-2 rounded-lg border border-[#26305A]/80 bg-[#0B1026]/80 px-3 py-2 text-left transition-colors hover:border-[#F7B04A]/50 cursor-pointer"
          >
            <FileSearch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F7B04A]" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9AA6D1]">
                <span>
                  Page {field.page}
                  {field.clause_label ? ` · ${field.clause_label}` : ''}
                </span>
                <span className="tabular-nums">
                  Quote match: {Math.round(field.match_score)}%
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs italic text-[#E8ECFF]/90 group-hover:text-[#F7B04A]">
                &ldquo;{field.source_quote}&rdquo;
              </p>
            </div>
          </button>
        ) : (
          <div className="rounded-lg border border-dashed border-[#26305A] bg-[#0B1026]/40 px-3 py-2 text-xs text-[#9AA6D1]">
            {field.clause_label ? `${field.clause_label}: ` : ''}No verbatim source quote matched
            in PDF text.
          </div>
        )}
      </div>
    </div>
  )
}
