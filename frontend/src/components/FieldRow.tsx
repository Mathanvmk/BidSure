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
          classes:
            'border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] text-[var(--status-proceed)]',
          Icon: CheckCircle2,
        }
      : status === 'edited_needs_verify'
        ? {
            text: 'Edited, needs verify',
            classes:
              'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] text-[var(--status-reassess)]',
            Icon: Edit3,
          }
        : {
            text: 'Needs review',
            classes:
              'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] text-[var(--status-reassess)]',
            Icon: AlertCircle,
          }

  const BadgeIcon = badgeMeta.Icon
  const inputDisplayValue =
    field.value === null || field.value === undefined ? '' : String(field.value)

  return (
    <div
      id={`field-row-${field.field_name}`}
      data-testid={`field-row-${field.field_name}`}
      style={{ boxShadow: 'var(--shadow-card)' }}
      className={cn(
        'rounded-2xl border p-4 transition-all',
        isHighlighted
          ? 'border-[var(--accent)] bg-[var(--bg-surface)] ring-2 ring-[var(--accent)]/20'
          : status === 'needs_review' && !field.verified
            ? 'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)]'
            : status === 'edited_needs_verify' && !field.verified
              ? 'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)]'
              : field.verified
                ? 'border-[var(--status-proceed-border)] bg-[var(--bg-surface)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-sm font-semibold text-[var(--text-primary)]">
            {label}
          </span>
          {isKey ? (
            <span className="rounded-md border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Key field
            </span>
          ) : (
            (isEmpty || !field.verified) && (
              <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                not provided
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

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--status-proceed)]">
          <input
            type="checkbox"
            aria-label={`Verify ${label}`}
            checked={field.verified}
            disabled={Boolean(rangeError) || (isKey && isEmpty)}
            onChange={(e) => onToggleVerify(field.field_name, e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--status-proceed)]"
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
              rangeError && 'border-[var(--status-defer)] focus:border-[var(--status-defer)]'
            )}
          />
          {rangeError && (
            <p className="mt-1 text-[11px] font-medium text-[var(--status-defer)]">
              {rangeError}
            </p>
          )}
          {!rangeError && isMoney && typeof field.value === 'number' && (
            <p className="mt-1 text-[11px] text-[var(--accent)] tabular-nums">
              {formatINR(field.value, { compact: true })} ({formatINR(field.value)})
            </p>
          )}
          {field.alternative_value !== null &&
            field.alternative_value !== undefined &&
            onUseCandidate && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleVerify(field.field_name, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer"
                >
                  Use this ({field.display_value || String(field.value ?? '')})
                </button>
                <button
                  type="button"
                  onClick={() => onUseCandidate(field.field_name)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] px-2 py-1 text-[11px] font-semibold text-[var(--status-reassess)] hover:opacity-90 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  Use this ({field.alternative_display || String(field.alternative_value)})
                </button>
              </div>
            )}
        </div>

        {field.source_quote ? (
          <button
            type="button"
            onClick={() => onFocusQuote?.(field)}
            className="group flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-left transition-colors hover:border-[var(--accent)]/50 cursor-pointer"
          >
            <FileSearch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  Page {field.page}
                  {field.clause_label ? ` · ${field.clause_label}` : ''}
                </span>
                <span className="tabular-nums">
                  Quote match: {Math.round(field.match_score)}%
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs italic text-[var(--text-secondary)] group-hover:text-[var(--accent)]">
                &ldquo;{field.source_quote}&rdquo;
              </p>
            </div>
          </button>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-3 py-2 text-xs text-[var(--text-muted)]">
            <div className="flex items-center justify-between gap-2">
              <span>No matching quote extracted</span>
              <span className="tabular-nums">Quote match: 0%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
