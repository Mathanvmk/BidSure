import { DataKind, FieldMatchStatus, TenderField } from '@/types/bidsure'

export const KEY_FIELD_NAMES = [
  'contract_value',
  'duration_months',
  'pbg_pct',
  'retention_pct',
  'payment_terms_days',
] as const

export const KEY_FIELD_SET = new Set<string>(KEY_FIELD_NAMES)

export const FIELD_LABELS: Record<string, string> = {
  contract_value: 'Contract Value (INR)',
  duration_months: 'Duration (Months)',
  start_date: 'Start Date',
  emd_amount: 'EMD Amount (INR)',
  pbg_pct: 'Performance Bank Guarantee (%)',
  retention_pct: 'Retention Money (%)',
  payment_terms_days: 'Payment Terms (Days)',
  mobilisation_advance_pct: 'Mobilisation Advance (%)',
  defect_liability_months: 'Defect Liability Period (Months)',
}

export interface RangeRule {
  min?: number
  max?: number
  exclusiveMin?: number
  description: string
}

export const FIELD_RANGES: Record<string, RangeRule> = {
  contract_value: { exclusiveMin: 0, description: 'must be > ₹0' },
  duration_months: { min: 1, max: 120, description: 'must be 1–120 months' },
  pbg_pct: { min: 0, max: 30, description: 'must be 0–30%' },
  retention_pct: { min: 0, max: 20, description: 'must be 0–20%' },
  payment_terms_days: { min: 0, max: 365, description: 'must be 0–365 days' },
  mobilisation_advance_pct: { min: 0, max: 30, description: 'must be 0–30%' },
  emd_amount: { min: 0, description: 'must be ≥ ₹0' },
  defect_liability_months: { min: 0, max: 120, description: 'must be 0–120 months' },
}

export function isEmptyFieldValue(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  return Number.isNaN(value)
}

export function normalizeServerStatus(status: string | undefined): FieldMatchStatus {
  if (status === 'auto_verified' || status === 'Auto-matched') return 'auto_verified'
  if (status === 'edited_needs_verify') return 'edited_needs_verify'
  return 'needs_review'
}

export function computeFieldKind(field: TenderField): DataKind {
  if (
    field.is_derived ||
    isEmptyFieldValue(field.value) ||
    field.status === 'edited_needs_verify'
  ) {
    return 'estimate'
  }
  return field.kind === 'fact' ? 'fact' : 'estimate'
}

export function validateFieldRange(field: TenderField): string | null {
  if (isEmptyFieldValue(field.value)) return null
  if (field.field_name === 'start_date') {
    const str = String(field.value).trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return 'must be yyyy-mm-dd'
    }
    return null
  }

  const rule = FIELD_RANGES[field.field_name]
  if (!rule) return null

  const num = Number(field.value)
  if (Number.isNaN(num)) return 'must be a valid number'
  if (rule.exclusiveMin !== undefined && !(num > rule.exclusiveMin)) {
    return rule.description
  }
  if (rule.min !== undefined && num < rule.min) {
    return rule.description
  }
  if (rule.max !== undefined && num > rule.max) {
    return rule.description
  }
  return null
}

export interface GatingIssue {
  field_name: string
  label: string
  reason: string
  message: string
}

export interface AnalyzeGatingState {
  verifiedKeyCount: number
  totalKeyCount: number
  canAnalyze: boolean
  issues: GatingIssue[]
  optionalWarnings: GatingIssue[]
}

export function evaluateAnalyzeGating(fields: TenderField[]): AnalyzeGatingState {
  const byName = new Map(fields.map((f) => [f.field_name, f]))
  const issues: GatingIssue[] = []
  const optionalWarnings: GatingIssue[] = []
  let verifiedKeyCount = 0

  for (const keyName of KEY_FIELD_NAMES) {
    const field = byName.get(keyName)
    const label = field?.label || FIELD_LABELS[keyName] || keyName

    if (!field || isEmptyFieldValue(field.value)) {
      issues.push({
        field_name: keyName,
        label,
        reason: 'empty',
        message: `${label}: empty`,
      })
      continue
    }

    const rangeErr = validateFieldRange(field)
    if (rangeErr) {
      issues.push({
        field_name: keyName,
        label,
        reason: rangeErr,
        message: `${label}: ${rangeErr}`,
      })
      continue
    }

    if (!field.verified) {
      issues.push({
        field_name: keyName,
        label,
        reason: 'not verified',
        message: `${label}: not verified`,
      })
      continue
    }

    verifiedKeyCount += 1
  }

  for (const field of fields) {
    if (KEY_FIELD_SET.has(field.field_name)) continue
    const label = field.label || FIELD_LABELS[field.field_name] || field.field_name
    const rangeErr = validateFieldRange(field)
    if (rangeErr) {
      issues.push({
        field_name: field.field_name,
        label,
        reason: rangeErr,
        message: `${label}: ${rangeErr}`,
      })
    } else if (isEmptyFieldValue(field.value) || !field.verified) {
      optionalWarnings.push({
        field_name: field.field_name,
        label,
        reason: isEmptyFieldValue(field.value) ? 'not provided' : 'using default / unverified',
        message: `${label}: using default / not provided`,
      })
    }
  }

  return {
    verifiedKeyCount,
    totalKeyCount: KEY_FIELD_NAMES.length,
    canAnalyze: issues.length === 0,
    issues,
    optionalWarnings,
  }
}

export function applyFieldEdit(
  fields: TenderField[],
  fieldName: string,
  nextValue: string | number | null
): TenderField[] {
  return fields.map((f) => {
    if (f.field_name !== fieldName) return f
    return {
      ...f,
      value: nextValue,
      verified: false,
      status: 'edited_needs_verify',
      kind: 'estimate',
    }
  })
}

export function applyCandidateValue(
  fields: TenderField[],
  fieldName: string
): TenderField[] {
  return fields.map((f) => {
    if (f.field_name !== fieldName || f.alternative_value === undefined) return f
    return {
      ...f,
      value: f.alternative_value ?? null,
      display_value: f.alternative_display || f.display_value,
      verified: false,
      status: 'needs_review',
      kind: f.is_derived ? 'estimate' : 'fact',
    }
  })
}

export function toggleFieldVerified(
  fields: TenderField[],
  fieldName: string,
  verified: boolean
): TenderField[] {
  return fields.map((f) => {
    if (f.field_name !== fieldName) return f
    return {
      ...f,
      verified,
    }
  })
}

export function verifyAutoMatchedOnly(fields: TenderField[]): TenderField[] {
  return fields.map((f) => {
    if (f.status === 'auto_verified' && !isEmptyFieldValue(f.value)) {
      return { ...f, verified: true }
    }
    return f
  })
}

export function sanitizeFieldsForAnalyze(fields: TenderField[]): TenderField[] {
  return fields.map((f) => {
    const serverStatus: 'auto_verified' | 'needs_review' =
      f.status === 'edited_needs_verify'
        ? f.verified
          ? 'auto_verified'
          : 'needs_review'
        : f.status
    if (!f.verified || isEmptyFieldValue(f.value)) {
      return {
        ...f,
        value: null,
        verified: false,
        status: 'needs_review',
      }
    }
    return {
      ...f,
      status: serverStatus,
    }
  })
}
