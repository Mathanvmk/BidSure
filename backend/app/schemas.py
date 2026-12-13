"""Pydantic v2 schemas for BidSure entities, engine inputs, and outputs."""

from datetime import date, datetime
from typing import Any, Literal
from pydantic import BaseModel, Field

from app.config import DECISION_DISCLAIMER, DEFAULT_ASSUMPTIONS

FieldStatus = Literal["auto_verified", "needs_review"]
ValueKind = Literal["fact", "estimate"]
DecisionOutcome = Literal["PROCEED", "REASSESS", "DEFER", "RENEGOTIATE", "INCOMPLETE"]
AlertSeverity = Literal["critical", "warning", "info"]
AlertCategory = Literal[
    "bg_expiry",
    "unpaid_ra_bill",
    "cc_od_utilization",
    "retention_overdue",
]


# ---------------------------------------------------------------------------
# Contractor Portfolio & Financial Entities
# ---------------------------------------------------------------------------


class ProjectBase(BaseModel):
    name: str
    client_name: str
    contract_value: float = Field(ge=0)
    total_cost: float = Field(default=0.0, ge=0)
    monthly_burn: float = Field(default=0.0, ge=0)
    retention_pct: float = Field(default=5.0, ge=0, le=100)
    retention_held: float = Field(default=0.0, ge=0)
    vendor_dues: float = Field(default=0.0, ge=0)
    start_date: date
    end_date: date | None = None
    status: str = "Ongoing"


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: str | None = None
    client_name: str | None = None
    contract_value: float | None = Field(default=None, ge=0)
    total_cost: float | None = Field(default=None, ge=0)
    monthly_burn: float | None = Field(default=None, ge=0)
    retention_pct: float | None = Field(default=None, ge=0, le=100)
    retention_held: float | None = Field(default=None, ge=0)
    vendor_dues: float | None = Field(default=None, ge=0)
    start_date: date | None = None
    end_date: date | None = None
    status: str | None = None


class ProjectOut(ProjectBase):
    id: str


class RABillBase(BaseModel):
    project_id: str
    project_name: str = ""
    bill_number: str
    amount: float = Field(ge=0)
    retention_pct: float = Field(default=5.0, ge=0, le=100)
    raised_date: date
    due_date: date | None = None
    paid_date: date | None = None
    status: str = "Pending"


class RABillCreate(RABillBase):
    pass


class RABillUpdate(BaseModel):
    project_id: str | None = None
    project_name: str | None = None
    bill_number: str | None = None
    amount: float | None = Field(default=None, ge=0)
    retention_pct: float | None = Field(default=None, ge=0, le=100)
    raised_date: date | None = None
    due_date: date | None = None
    paid_date: date | None = None
    status: str | None = None


class RABillOut(RABillBase):
    id: str


class BankFacilityBase(BaseModel):
    bank_name: str
    facility_type: Literal["CC/OD", "BG", "Cash"]
    limit_amount: float = Field(default=0.0, ge=0)
    used_amount: float = Field(default=0.0, ge=0)
    cash_in_hand: float = Field(default=0.0, ge=0)
    interest_rate_pct: float = Field(default=10.5, ge=0, le=100)


class BankFacilityCreate(BankFacilityBase):
    pass


class BankFacilityUpdate(BaseModel):
    bank_name: str | None = None
    facility_type: Literal["CC/OD", "BG", "Cash"] | None = None
    limit_amount: float | None = Field(default=None, ge=0)
    used_amount: float | None = Field(default=None, ge=0)
    cash_in_hand: float | None = Field(default=None, ge=0)
    interest_rate_pct: float | None = Field(default=None, ge=0, le=100)


class BankFacilityOut(BankFacilityBase):
    id: str


class BankGuaranteeBase(BaseModel):
    project_id: str = ""
    project_name: str = ""
    bg_number: str
    bank_name: str
    amount: float = Field(ge=0)
    margin_pct: float = Field(default=20.0, ge=0, le=100)
    margin_amount: float = Field(default=0.0, ge=0)
    issue_date: date
    expiry_date: date
    status: str = "Active"


class BankGuaranteeCreate(BankGuaranteeBase):
    pass


class BankGuaranteeUpdate(BaseModel):
    project_id: str | None = None
    project_name: str | None = None
    bg_number: str | None = None
    bank_name: str | None = None
    amount: float | None = Field(default=None, ge=0)
    margin_pct: float | None = Field(default=None, ge=0, le=100)
    margin_amount: float | None = Field(default=None, ge=0)
    issue_date: date | None = None
    expiry_date: date | None = None
    status: str | None = None


class BankGuaranteeOut(BankGuaranteeBase):
    id: str


# ---------------------------------------------------------------------------
# Tenders & Extracted Verification Fields
# ---------------------------------------------------------------------------


class TenderField(BaseModel):
    field_name: str
    label: str = ""
    value: Any = None
    display_value: str = ""
    unit: str = ""
    source_quote: str = ""
    page: int = Field(default=1, ge=1)
    clause_label: str = ""
    status: FieldStatus = "auto_verified"
    verified: bool = False
    kind: ValueKind = "fact"
    match_score: float = Field(default=100.0, ge=0.0, le=100.0)
    required: bool = False
    alternative_value: Any = None
    alternative_display: str = ""
    is_derived: bool = False


class TenderPageText(BaseModel):
    page: int
    text: str


class TenderOut(BaseModel):
    id: str
    filename: str
    title: str = ""
    client_name: str = ""
    uploaded_at: datetime
    pdf_url: str = ""
    page_count: int = 1
    pages: list[TenderPageText] = Field(default_factory=list)
    fields: list[TenderField] = Field(default_factory=list)
    extraction_source: str = "gemini"
    extraction_warning: str = ""
    is_scanned: bool = False
    manual_entry_required: bool = False


class TenderFieldsUpdate(BaseModel):
    fields: list[TenderField]


# ---------------------------------------------------------------------------
# Engine Assumptions, Scenarios & Results
# ---------------------------------------------------------------------------


class Assumptions(BaseModel):
    client_payment_lag_days: int = Field(
        default=DEFAULT_ASSUMPTIONS["client_payment_lag_days"], ge=0, le=180
    )
    overdue_collection_days: int = Field(
        default=DEFAULT_ASSUMPTIONS["overdue_collection_days"], ge=0, le=180
    )
    retention_release_months: int = Field(
        default=DEFAULT_ASSUMPTIONS["retention_release_months"], ge=0, le=60
    )
    monthly_cost_pct: float = Field(
        default=DEFAULT_ASSUMPTIONS["monthly_cost_pct"], ge=0.1, le=50.0
    )
    bg_margin_pct: float = Field(
        default=DEFAULT_ASSUMPTIONS["bg_margin_pct"], ge=0.0, le=100.0
    )
    bg_commission_pct: float = Field(
        default=DEFAULT_ASSUMPTIONS["bg_commission_pct"], ge=0.0, le=20.0
    )
    min_cash_buffer_pct: float = Field(
        default=DEFAULT_ASSUMPTIONS["min_cash_buffer_pct"], ge=0.0, le=50.0
    )
    kinds: dict[str, ValueKind] = Field(
        default_factory=lambda: dict(DEFAULT_ASSUMPTIONS["kinds"])
    )


class ScenarioParams(BaseModel):
    delay_days: int = Field(default=0, ge=0, le=90)
    cost_overrun_pct: float = Field(default=0.0, ge=0.0, le=10.0)
    as_of_date: date | None = None


class RuleResult(BaseModel):
    rule_id: str
    name: str
    passed: bool
    actual_value: float
    threshold_value: float
    unit: str = "INR"
    detail: str


class WeeklyCashPoint(BaseModel):
    week: int
    label: str
    baseline_cash: float
    with_project_cash: float
    cc_od_limit_line: float
    comfortable_limit_line: float = 0.0
    baseline_inflow: float = 0.0
    baseline_outflow: float = 0.0
    with_project_inflow: float = 0.0
    with_project_outflow: float = 0.0
    opening_cash: float = 0.0
    ra_receipts_total: float = 0.0
    overdue_receipts: float = 0.0
    ra_receipts_by_project: dict[str, float] = Field(default_factory=dict)
    retention_released: float = 0.0
    project_costs_total: float = 0.0
    project_costs_by_project: dict[str, float] = Field(default_factory=dict)
    vendor_dues: float = 0.0
    new_project_inflows: float = 0.0
    new_project_outflows: float = 0.0
    closing_cash: float = 0.0


class InputsUsedSummary(BaseModel):
    ongoing_projects_count: int
    total_projects_count: int
    ongoing_project_names: list[str] = Field(default_factory=list)
    ra_bills_included_count: int
    total_ra_bills_count: int
    ra_bills_included_total: float = 0.0
    included_ra_bill_numbers: list[str] = Field(default_factory=list)
    bgs_included_count: int
    total_bgs_count: int
    bgs_included_total: float = 0.0
    included_bg_numbers: list[str] = Field(default_factory=list)
    opening_cash: float = 0.0
    cc_od_limit: float = 0.0
    cc_od_used: float = 0.0
    cc_od_headroom: float = 0.0
    bg_limit: float = 0.0
    bg_used: float = 0.0
    bg_limit_provided: bool = True
    effective_bg_margin_pct: float = 20.0
    bg_margin_source: str = "default estimate"


class BeforeAfterSummary(BaseModel):
    lowest_cash_point: float
    baseline_lowest_cash_point: float
    lowest_cash_week: int
    bg_used_before: float
    bg_used_after: float
    cc_od_used_before: float
    cc_od_used_after: float
    peak_funding_gap_before: float
    peak_funding_gap: float


class ReasonItem(BaseModel):
    title: str
    summary: str
    inputs: dict[str, Any] = Field(default_factory=dict)
    source_refs: list[str] = Field(default_factory=list)


class CloseGapLever(BaseModel):
    id: str
    lever: str
    current_value: float
    current_display: str
    required_value: float | None = None
    required_display: str
    resulting_outcome: DecisionOutcome
    sufficient: bool
    status_label: str
    risks_that_remain: str
    apply_changes: dict[str, Any] = Field(default_factory=dict)


class CloseGapResult(BaseModel):
    needed: bool
    baseline_outcome: DecisionOutcome
    blocking_rule: str = ""
    levers: list[CloseGapLever] = Field(default_factory=list)


class SimulationRequest(BaseModel):
    tender_id: str | None = None
    tender_fields: list[TenderField] | None = None
    assumptions: Assumptions = Field(default_factory=Assumptions)
    scenario: ScenarioParams = Field(default_factory=ScenarioParams)
    additional_cc_od_limit: float = Field(default=0.0, ge=0.0)
    additional_bg_limit: float = Field(default=0.0, ge=0.0)


class DataReadinessItem(BaseModel):
    key: str
    label: str
    status: Literal["Provided", "Missing"]
    count: int = 0
    last_updated: str | None = None
    age_days: int | None = None
    is_stale: bool = False


class DataReadinessSummary(BaseModel):
    as_of_date: str
    items: list[DataReadinessItem] = Field(default_factory=list)
    missing_items: list[str] = Field(default_factory=list)
    stale_items: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class SimulationResult(BaseModel):
    outcome: DecisionOutcome
    headline: str = ""
    subheadline: str = ""
    rules: list[RuleResult]
    weekly_series: list[WeeklyCashPoint]
    before_after: BeforeAfterSummary
    reasons: list[ReasonItem]
    disclaimer: str = DECISION_DISCLAIMER
    bg_headroom: float
    bg_limit_provided: bool = True
    cc_od_limit_provided: bool = True
    cc_od_headroom: float
    remaining_cc_od_buffer: float
    stress_peak_funding_gap: float
    stress_passed: bool
    effective_bg_margin_pct: float = 20.0
    bg_margin_source: str = "default estimate"
    inputs_used: InputsUsedSummary | None = None
    close_gap: CloseGapResult | None = None
    data_readiness: DataReadinessSummary | None = None


class ReverseSimulationResult(BaseModel):
    max_safe_contract_value: float
    limiting_rule: str
    message: str


class FixItRequest(BaseModel):
    tender_id: str | None = None
    tender_fields: list[TenderField] | None = None
    assumptions: Assumptions = Field(default_factory=Assumptions)
    scenario: ScenarioParams = Field(default_factory=ScenarioParams)
    changes: dict[str, Any] | None = None


class FixItSuggestion(BaseModel):
    label: str
    changes: dict[str, Any]
    new_outcome: DecisionOutcome
    flipped: bool
    result: SimulationResult


class FixItResponse(BaseModel):
    baseline_outcome: DecisionOutcome
    suggestions: list[FixItSuggestion]


# ---------------------------------------------------------------------------
# Dashboard, CSV Import, Alerts, Saved Decisions
# ---------------------------------------------------------------------------


class ProjectProfitRow(BaseModel):
    id: str
    name: str
    client_name: str
    status: str
    contract_value: float
    total_cost: float
    profit: float
    profit_pct: float


class DashboardSummary(BaseModel):
    contractor_name: str
    cash_in_hand: float
    cc_od_limit: float
    cc_od_used: float
    cc_od_headroom: float
    cc_od_limit_provided: bool = True
    bg_limit: float
    bg_used: float
    bg_headroom: float
    bg_limit_provided: bool = True
    pending_receivables: float
    retention_held: float
    bg_margin_blocked: float
    locked_cash_total: float
    projects_count: int
    projects: list[ProjectProfitRow]
    alert_count: int = 0
    data_as_of: str | None = None
    data_readiness: DataReadinessSummary | None = None


class CsvColumnMapping(BaseModel):
    source_column: str
    target_field: str | None
    confidence: float
    needs_confirmation: bool
    sample_values: list[str] = Field(default_factory=list)


class CsvMappingResponse(BaseModel):
    entity_type: Literal["projects", "ra_bills", "bank_facilities", "bank_guarantees"]
    filename: str
    row_count: int
    mappings: list[CsvColumnMapping]
    preview_rows: list[dict[str, Any]] = Field(default_factory=list)
    imported_count: int = 0
    requires_confirmation: bool = False
    available_target_fields: list[str] = Field(default_factory=list)


class AlertItem(BaseModel):
    id: str
    key: str = ""
    category: AlertCategory
    severity: AlertSeverity
    title: str
    description: str
    recommended_action: str = ""
    entity_type: str
    entity_id: str
    metric_value: float | None = None
    threshold_value: float | None = None
    due_or_expiry_date: date | None = None
    dismissed: bool = False


class DecisionSaveRequest(BaseModel):
    tender_id: str
    simulation_result: SimulationResult
    assumptions: Assumptions
    scenario: ScenarioParams
    ca_verified: bool = False
    notes: str = ""


class DecisionRecord(BaseModel):
    id: str
    tender_id: str
    tender_title: str = ""
    company_name: str = ""
    contract_value: float = 0.0
    outcome: DecisionOutcome
    ca_verified: bool = False
    notes: str = ""
    saved_at: datetime
    simulation_result: SimulationResult
    assumptions: Assumptions
    scenario: ScenarioParams
    tender_fields: list[TenderField] = Field(default_factory=list)
    data_readiness: DataReadinessSummary | None = None
