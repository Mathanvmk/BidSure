export type DecisionOutcome = 'PROCEED' | 'REASSESS' | 'DEFER' | 'RENEGOTIATE'

export type DataKind = 'fact' | 'estimate'
export type FieldMatchStatus =
  | 'auto_verified'
  | 'needs_review'
  | 'edited_needs_verify'
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertCategory =
  | 'bg_expiry'
  | 'unpaid_ra_bill'
  | 'cc_od_utilization'
  | 'retention_overdue'
  | string

export interface Project {
  id: string
  name: string
  client_name: string
  contract_value: number
  total_cost: number
  monthly_burn: number
  retention_pct: number
  retention_held: number
  vendor_dues: number
  start_date: string
  end_date?: string | null
  status: string
}

export type ProjectInput = Omit<Project, 'id'>

export interface ProjectProfitRow {
  id: string
  name: string
  client_name: string
  status: string
  contract_value: number
  total_cost: number
  profit: number
  profit_pct: number
}

export interface RABill {
  id: string
  project_id: string
  project_name: string
  bill_number: string
  amount: number
  retention_pct: number
  raised_date: string
  due_date?: string | null
  paid_date?: string | null
  status: string
}

export type RABillInput = Omit<RABill, 'id'>

export interface BankFacility {
  id: string
  bank_name: string
  facility_type: 'CC/OD' | 'BG' | 'Cash'
  limit_amount: number
  used_amount: number
  cash_in_hand: number
  interest_rate_pct: number
}

export type BankFacilityInput = Omit<BankFacility, 'id'>

export interface BankGuarantee {
  id: string
  project_id: string
  project_name: string
  bg_number: string
  bank_name: string
  amount: number
  margin_pct: number
  margin_amount: number
  issue_date: string
  expiry_date: string
  status: string
}

export type BankGuaranteeInput = Omit<BankGuarantee, 'id'>

export interface TenderField {
  field_name: string
  label: string
  value: string | number | null
  display_value?: string
  unit?: string
  clause_label?: string
  source_quote: string
  page: number
  status: FieldMatchStatus
  verified: boolean
  kind: DataKind
  match_score: number
  required?: boolean
  alternative_value?: string | number | null
  alternative_display?: string
  is_derived?: boolean
}

export interface TenderPageText {
  page: number
  text: string
}

export interface TenderDocument {
  id: string
  filename: string
  title: string
  client_name: string
  uploaded_at: string
  pdf_url: string
  page_count: number
  pages: TenderPageText[]
  fields: TenderField[]
  extraction_source: string
  extraction_warning?: string
  is_scanned?: boolean
  manual_entry_required?: boolean
}

export interface Assumptions {
  client_payment_lag_days: number
  retention_release_months: number
  monthly_cost_pct: number
  bg_margin_pct: number
  bg_commission_pct: number
  min_cash_buffer_pct: number
  kinds: Record<string, DataKind>
}

export interface ScenarioParams {
  delay_days: number
  cost_overrun_pct: number
  as_of_date?: string | null
}

export interface RuleResult {
  rule_id: string
  name: string
  passed: boolean
  actual_value: number
  threshold_value: number
  unit: string
  detail: string
}

export interface WeeklyCashPoint {
  week: number
  label: string
  baseline_cash: number
  with_project_cash: number
  cc_od_limit_line: number
  comfortable_limit_line?: number
  baseline_inflow?: number
  baseline_outflow?: number
  with_project_inflow?: number
  with_project_outflow?: number
  opening_cash?: number
  ra_receipts_total?: number
  ra_receipts_by_project?: Record<string, number>
  retention_released?: number
  project_costs_total?: number
  project_costs_by_project?: Record<string, number>
  vendor_dues?: number
  new_project_inflows?: number
  new_project_outflows?: number
  closing_cash?: number
}

export interface InputsUsedSummary {
  ongoing_projects_count: number
  total_projects_count: number
  ongoing_project_names: string[]
  ra_bills_included_count: number
  total_ra_bills_count: number
  ra_bills_included_total: number
  included_ra_bill_numbers: string[]
  bgs_included_count: number
  total_bgs_count: number
  bgs_included_total: number
  included_bg_numbers: string[]
  opening_cash: number
  cc_od_limit: number
  cc_od_used: number
  cc_od_headroom: number
  bg_limit: number
  bg_used: number
}

export interface BeforeAfterSummary {
  lowest_cash_point: number
  baseline_lowest_cash_point: number
  lowest_cash_week: number
  bg_used_before: number
  bg_used_after: number
  cc_od_used_before: number
  cc_od_used_after: number
  peak_funding_gap_before: number
  peak_funding_gap: number
}

export interface ReasonItem {
  title: string
  summary: string
  inputs: Record<string, unknown>
  source_refs: string[]
}

export interface SimulationResult {
  outcome: DecisionOutcome
  rules: RuleResult[]
  weekly_series: WeeklyCashPoint[]
  before_after: BeforeAfterSummary
  reasons: ReasonItem[]
  disclaimer: string
  bg_headroom: number
  cc_od_headroom: number
  remaining_cc_od_buffer: number
  stress_peak_funding_gap: number
  stress_passed: boolean
  inputs_used?: InputsUsedSummary | null
}

export interface ReverseSimulationResult {
  max_safe_contract_value: number
  limiting_rule: string
  message: string
}

export interface FixItSuggestion {
  label: string
  changes: Record<string, unknown>
  new_outcome: DecisionOutcome
  flipped: boolean
  result: SimulationResult
}

export interface FixItResponse {
  baseline_outcome: DecisionOutcome
  suggestions: FixItSuggestion[]
}

export interface DashboardSummary {
  contractor_name: string
  cash_in_hand: number
  cc_od_limit: number
  cc_od_used: number
  cc_od_headroom: number
  bg_limit: number
  bg_used: number
  bg_headroom: number
  pending_receivables: number
  retention_held: number
  bg_margin_blocked: number
  locked_cash_total: number
  projects_count: number
  projects: ProjectProfitRow[]
  alert_count: number
}

export interface AlertItem {
  id: string
  category: AlertCategory
  severity: AlertSeverity
  title: string
  description: string
  entity_type: string
  entity_id: string
  metric_value?: number | null
  threshold_value?: number | null
  due_or_expiry_date?: string | null
}

export interface CsvColumnMapping {
  source_column: string
  target_field: string | null
  confidence: number
  needs_confirmation: boolean
  sample_values?: string[]
}

export interface CsvMappingResponse {
  entity_type: 'projects' | 'ra_bills' | 'bank_facilities' | 'bank_guarantees'
  filename: string
  row_count: number
  mappings: CsvColumnMapping[]
  preview_rows: Array<Record<string, unknown>>
  imported_count: number
  requires_confirmation: boolean
  upload_id?: string
  available_target_fields?: string[]
}

export interface DecisionRecord {
  id: string
  tender_id: string
  tender_title: string
  outcome: DecisionOutcome
  ca_verified: boolean
  notes: string
  saved_at: string
  simulation_result: SimulationResult
  assumptions: Assumptions
  scenario: ScenarioParams
}
