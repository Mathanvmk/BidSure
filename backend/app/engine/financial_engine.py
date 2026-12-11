"""Pure Python deterministic financial decision engine for BidSure (zero AI)."""

from __future__ import annotations

import copy
import math
import re
from datetime import date, timedelta
from typing import Any

from app.config import (
    CC_OD_BUFFER_THRESHOLD,
    DAYS_PER_WEEK,
    DECISION_DISCLAIMER,
    PROJECTION_WEEKS,
    STRESS_DELAY_DAYS,
    WEEKS_PER_MONTH,
)
from app.schemas import (
    Assumptions,
    BankFacilityOut,
    BankGuaranteeOut,
    BeforeAfterSummary,
    CloseGapLever,
    CloseGapResult,
    DecisionOutcome,
    FixItResponse,
    FixItSuggestion,
    InputsUsedSummary,
    ProjectOut,
    RABillOut,
    ReasonItem,
    ReverseSimulationResult,
    RuleResult,
    ScenarioParams,
    SimulationResult,
    TenderField,
    WeeklyCashPoint,
)


def _parse_float(value: Any, default: float = 0.0) -> float:
    """Parse numeric values from floats, ints, or formatted strings."""
    if value is None:
        return default
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("₹", "").replace("%", "")
    match = re.search(r"-?\d+(?:\.\d+)?", text)
    if not match:
        return default
    return float(match.group(0))


def _format_inr_short(amount: float) -> str:
    """Format an INR amount cleanly in Crores or Lakhs for human-readable summaries."""
    sign = "-" if amount < 0 else ""
    val = abs(amount)
    if val >= 1_00_00_000:
        return f"{sign}₹{val / 1_00_00_000:.2f} Cr"
    if val >= 1_00_000:
        return f"{sign}₹{val / 1_00_000:.2f} L"
    return f"{sign}₹{val:,.0f}"


def _is_non_empty_non_negative(value: Any) -> bool:
    """Return True if a tender field holds an explicit non-negative value."""
    if value is None:
        return False
    if isinstance(value, str) and not value.strip():
        return False
    return _parse_float(value, -1.0) >= 0.0


def extract_tender_params(
    tender_fields: list[TenderField] | dict[str, Any] | None,
) -> tuple[dict[str, Any], dict[str, str]]:
    """Extract normalized non-negative numeric tender parameters and source references."""
    defaults: dict[str, Any] = {
        "contract_value": 0.0,
        "duration_months": 12,
        "emd_amount": 0.0,
        "pbg_pct": 10.0,
        "retention_pct": 5.0,
        "payment_terms_days": 60,
        "mobilisation_advance_pct": 0.0,
        "defect_liability_months": 12,
    }
    source_refs: dict[str, str] = {}

    if tender_fields is None:
        return defaults, source_refs

    if isinstance(tender_fields, dict):
        for key, default_val in defaults.items():
            raw = tender_fields.get(key)
            if _is_non_empty_non_negative(raw):
                val = max(0.0, _parse_float(raw, float(default_val)))
                defaults[key] = int(round(val)) if isinstance(default_val, int) else val
        return defaults, source_refs

    for field in tender_fields:
        name = field.field_name
        if name in defaults and _is_non_empty_non_negative(field.value):
            val = max(0.0, _parse_float(field.value, float(defaults[name])))
            defaults[name] = int(round(val)) if isinstance(defaults[name], int) else val
        if field.source_quote:
            source_refs[name] = f"p.{field.page}: \"{field.source_quote}\""

    return defaults, source_refs


def _is_field_provided(
    tender_fields: list[TenderField] | dict[str, Any] | None,
    field_name: str,
) -> bool:
    """Return True if field_name was explicitly provided with a non-empty, non-negative value."""
    if tender_fields is None:
        return False
    if isinstance(tender_fields, dict):
        return _is_non_empty_non_negative(tender_fields.get(field_name))
    for field in tender_fields:
        if field.field_name == field_name:
            return _is_non_empty_non_negative(field.value)
    return False


def _aggregate_facilities(
    bank_facilities: list[BankFacilityOut],
    bank_guarantees: list[BankGuaranteeOut],
) -> dict[str, Any]:
    """Compute opening cash, CC/OD limits/usage, and BG limits/usage."""
    opening_cash = sum(f.cash_in_hand for f in bank_facilities)
    cc_od_limit_provided = any(f.facility_type == "CC/OD" for f in bank_facilities)
    cc_od_limit = sum(f.limit_amount for f in bank_facilities if f.facility_type == "CC/OD")
    cc_od_used = sum(f.used_amount for f in bank_facilities if f.facility_type == "CC/OD")
    bg_limit_provided = any(f.facility_type == "BG" for f in bank_facilities)
    bg_limit = sum(f.limit_amount for f in bank_facilities if f.facility_type == "BG")
    bg_used_facilities = sum(
        f.used_amount for f in bank_facilities if f.facility_type == "BG"
    )
    active_bg_total = sum(
        bg.amount for bg in bank_guarantees if bg.status.lower() == "active"
    )
    bg_used = max(bg_used_facilities, active_bg_total)
    return {
        "opening_cash": opening_cash,
        "cc_od_limit_provided": cc_od_limit_provided,
        "cc_od_limit": cc_od_limit,
        "cc_od_used": cc_od_used,
        "cc_od_headroom": max(0.0, cc_od_limit - cc_od_used),
        "bg_limit": bg_limit,
        "bg_used": bg_used,
        "bg_limit_provided": bg_limit_provided,
    }


def _resolve_effective_bg_margin_pct(
    bank_guarantees: list[BankGuaranteeOut],
    assumptions: Assumptions,
) -> tuple[float, str]:
    """Use weighted-average margin_pct from uploaded BG register when available unless manually overridden."""
    from app.config import DEFAULT_ASSUMPTIONS

    default_margin = float(DEFAULT_ASSUMPTIONS["bg_margin_pct"])
    user_overrode = (
        abs(assumptions.bg_margin_pct - default_margin) > 1e-6
        or assumptions.kinds.get("bg_margin_pct") == "manual"
    )
    if user_overrode:
        return round(assumptions.bg_margin_pct, 2), "manual override"

    eligible = [bg for bg in bank_guarantees if bg.status.lower() == "active" and bg.amount > 0]
    if not eligible:
        eligible = [bg for bg in bank_guarantees if bg.amount > 0]
    if eligible:
        total_amt = sum(bg.amount for bg in eligible)
        if total_amt > 0:
            weighted = sum(bg.amount * bg.margin_pct for bg in eligible) / total_amt
            return round(weighted, 2), "from uploaded BG register"

    return round(assumptions.bg_margin_pct, 2), "default estimate"


def _is_bill_included_in_horizon(
    bill: RABillOut,
    client_payment_lag_days: int,
    delay_days: int,
    as_of_date: date,
    overdue_collection_days: int = 21,
) -> tuple[bool, int, bool]:
    """
    Return (included, week_idx, is_overdue) for an unpaid RA bill landing in the 13-week horizon.
    Overdue unpaid bills are treated as collectable after `overdue_collection_days` from `as_of_date`,
    with `delay_days` applied on top (never creating extra inflow when delay increases).
    """
    if bill.paid_date is not None or bill.status.lower() in {"paid", "disputed"}:
        return False, -1, False
    baseline_expected = bill.raised_date + timedelta(days=client_payment_lag_days)
    is_overdue = bill.status.lower() == "overdue" or baseline_expected < as_of_date
    if is_overdue:
        expected_date = as_of_date + timedelta(days=overdue_collection_days + delay_days)
    else:
        expected_date = baseline_expected + timedelta(days=delay_days)
    delta_days = (expected_date - as_of_date).days
    horizon_days = PROJECTION_WEEKS * DAYS_PER_WEEK
    if 0 <= delta_days < horizon_days:
        return True, delta_days // DAYS_PER_WEEK, is_overdue
    return False, -1, is_overdue


def project_13_weeks(
    projects: list[ProjectOut],
    ra_bills: list[RABillOut],
    opening_cash: float,
    tender_params: dict[str, Any],
    assumptions: Assumptions,
    scenario: ScenarioParams,
    include_new_project: bool,
    as_of_date: date,
) -> tuple[list[dict[str, Any]], float, int]:
    """Run deterministic 13-week cash flow projection with itemized per-week breakdown."""
    ra_by_proj_wk: list[dict[str, float]] = [{} for _ in range(PROJECTION_WEEKS)]
    overdue_receipts_wk = [0.0] * PROJECTION_WEEKS
    retention_rel_wk = [0.0] * PROJECTION_WEEKS
    proj_cost_by_proj_wk: list[dict[str, float]] = [{} for _ in range(PROJECTION_WEEKS)]
    vendor_dues_wk = [0.0] * PROJECTION_WEEKS
    new_inflow_wk = [0.0] * PROJECTION_WEEKS
    new_outflow_wk = [0.0] * PROJECTION_WEEKS

    horizon_days = PROJECTION_WEEKS * DAYS_PER_WEEK
    cost_multiplier = 1.0 + (scenario.cost_overrun_pct / 100.0)
    monthly_cost_ratio = assumptions.monthly_cost_pct / 100.0
    project_name_by_id = {p.id: p.name for p in projects}

    # 1. Expected receipts from pending & overdue RA bills of existing projects
    for bill in ra_bills:
        included, week_idx, is_overdue = _is_bill_included_in_horizon(
            bill=bill,
            client_payment_lag_days=assumptions.client_payment_lag_days,
            delay_days=scenario.delay_days,
            as_of_date=as_of_date,
            overdue_collection_days=assumptions.overdue_collection_days,
        )
        if included:
            net_receipt = bill.amount * max(0.0, 1.0 - bill.retention_pct / 100.0)
            if is_overdue:
                overdue_receipts_wk[week_idx] += net_receipt
            else:
                proj_label = project_name_by_id.get(bill.project_id) or bill.project_name or bill.project_id
                ra_by_proj_wk[week_idx][proj_label] = (
                    ra_by_proj_wk[week_idx].get(proj_label, 0.0) + net_receipt
                )

    # 2. Retention money releases falling inside the 13-week horizon
    for proj in projects:
        if proj.end_date is not None and proj.retention_held > 0:
            release_date = proj.end_date + timedelta(
                days=30 * assumptions.retention_release_months
            )
            delta_days = (release_date - as_of_date).days
            if 0 <= delta_days < horizon_days:
                week_idx = delta_days // DAYS_PER_WEEK
                retention_rel_wk[week_idx] += proj.retention_held

    # 3. Ongoing project weekly execution costs & near-term vendor dues
    for proj in projects:
        if proj.status.lower() not in {"ongoing", "active"}:
            continue
        monthly_cost = (
            proj.monthly_burn
            if proj.monthly_burn > 0
            else proj.contract_value * monthly_cost_ratio
        )
        weekly_cost = (monthly_cost / WEEKS_PER_MONTH) * cost_multiplier
        for w in range(PROJECTION_WEEKS):
            proj_cost_by_proj_wk[w][proj.name] = (
                proj_cost_by_proj_wk[w].get(proj.name, 0.0) + weekly_cost
            )

        if proj.vendor_dues > 0:
            # Spread immediate supplier payables across Weeks 1..4
            weekly_due = proj.vendor_dues / 4.0
            for w in range(4):
                vendor_dues_wk[w] += weekly_due

    # 4. New project inflows & outflows (if included)
    if include_new_project and tender_params["contract_value"] > 0:
        cv = float(tender_params["contract_value"])
        duration_months = max(1, int(tender_params["duration_months"]))
        pbg_pct = float(tender_params["pbg_pct"])
        retention_pct = float(tender_params["retention_pct"])
        payment_terms_days = int(tender_params["payment_terms_days"])
        mob_adv_pct = float(tender_params["mobilisation_advance_pct"])
        emd_amount = float(tender_params["emd_amount"])

        new_pbg_amount = cv * (pbg_pct / 100.0)
        bg_margin = new_pbg_amount * (assumptions.bg_margin_pct / 100.0)
        bg_commission = new_pbg_amount * (assumptions.bg_commission_pct / 100.0)

        # Week 1 upfront outflows: EMD + BG cash margin + annual BG commission
        new_outflow_wk[0] += emd_amount + bg_margin + bg_commission

        # Weekly execution burn for active weeks within 13-week horizon
        active_weeks = min(
            PROJECTION_WEEKS,
            max(1, int(math.ceil(duration_months * WEEKS_PER_MONTH))),
        )
        new_weekly_cost = (cv * monthly_cost_ratio / WEEKS_PER_MONTH) * cost_multiplier
        for w in range(active_weeks):
            new_outflow_wk[w] += new_weekly_cost

        # Week 2 mobilisation advance inflow (if > 0%)
        if mob_adv_pct > 0:
            new_inflow_wk[1] += cv * (mob_adv_pct / 100.0)

        # Monthly RA bills raised at Day 30, 60, 90 (collected after payment_terms + lag + delay)
        monthly_gross = cv / duration_months
        net_factor = max(0.0, 1.0 - (retention_pct / 100.0) - (mob_adv_pct / 100.0))
        monthly_net_ra = monthly_gross * net_factor
        max_months_to_bill = min(duration_months, 3)
        for month_idx in range(1, max_months_to_bill + 1):
            raised_day = 30 * month_idx
            collected_day = (
                raised_day
                + payment_terms_days
                + assumptions.client_payment_lag_days
                + scenario.delay_days
            )
            if 0 <= collected_day < horizon_days:
                week_idx = collected_day // DAYS_PER_WEEK
                new_inflow_wk[week_idx] += monthly_net_ra

    # Accumulate weekly cash position with exact paisa-consistent itemized totals
    weekly_rows: list[dict[str, Any]] = []
    cumulative = round(opening_cash, 2)
    min_cash = cumulative
    lowest_week = 1

    for w in range(PROJECTION_WEEKS):
        week_open = cumulative
        ra_map = {k: round(v, 2) for k, v in ra_by_proj_wk[w].items()}
        ra_total = round(sum(ra_map.values()), 2)
        overdue_rec = round(overdue_receipts_wk[w], 2)
        ret_rel = round(retention_rel_wk[w], 2)
        cost_map = {k: round(v, 2) for k, v in proj_cost_by_proj_wk[w].items()}
        cost_total = round(sum(cost_map.values()), 2)
        v_dues = round(vendor_dues_wk[w], 2)
        new_in = round(new_inflow_wk[w], 2)
        new_out = round(new_outflow_wk[w], 2)

        inflow = round(ra_total + overdue_rec + ret_rel + new_in, 2)
        outflow = round(cost_total + v_dues + new_out, 2)
        closing = round(week_open + inflow - outflow, 2)
        cumulative = closing

        if w == 0 or closing < min_cash:
            min_cash = closing
            lowest_week = w + 1

        weekly_rows.append(
            {
                "week": w + 1,
                "opening_cash": week_open,
                "ra_receipts_total": ra_total,
                "overdue_receipts": overdue_rec,
                "ra_receipts_by_project": ra_map,
                "retention_released": ret_rel,
                "project_costs_total": cost_total,
                "project_costs_by_project": cost_map,
                "vendor_dues": v_dues,
                "new_project_inflows": new_in,
                "new_project_outflows": new_out,
                "inflow": inflow,
                "outflow": outflow,
                "closing_cash": closing,
                "cumulative_cash": closing,
            }
        )

    return weekly_rows, round(min_cash, 2), lowest_week


def _evaluate_outcome(
    bg_headroom: float,
    bg_limit: float,
    bg_used: float,
    tender_params: dict[str, Any],
    peak_gap: float,
    cc_od_headroom: float,
    remaining_buffer: float,
    stress_passed: bool,
    projects: list[ProjectOut],
    ra_bills: list[RABillOut],
    opening_cash: float,
    assumptions: Assumptions,
    scenario: ScenarioParams,
    as_of_date: date,
) -> DecisionOutcome:
    """Apply ordered decision rules: BG -> CC/OD capacity -> 20% buffer / 60d stress -> PROCEED."""
    if bg_headroom < 0:
        # Check if lowering PBG to 5% (or renegotiating terms) resolves the BG deficit
        if tender_params["pbg_pct"] > 5.0:
            alt_params = dict(tender_params)
            alt_params["pbg_pct"] = 5.0
            alt_pbg = alt_params["contract_value"] * 0.05
            alt_bg_headroom = bg_limit - bg_used - alt_pbg
            if alt_bg_headroom >= 0:
                _, alt_min_cash, _ = project_13_weeks(
                    projects=projects,
                    ra_bills=ra_bills,
                    opening_cash=opening_cash,
                    tender_params=alt_params,
                    assumptions=assumptions,
                    scenario=scenario,
                    include_new_project=True,
                    as_of_date=as_of_date,
                )
                alt_peak_gap = abs(min(0.0, alt_min_cash))
                if alt_peak_gap <= cc_od_headroom:
                    return "RENEGOTIATE"
        return "DEFER"

    if peak_gap > cc_od_headroom:
        return "DEFER"

    if remaining_buffer < (CC_OD_BUFFER_THRESHOLD * cc_od_headroom) or not stress_passed:
        return "REASSESS"

    return "PROCEED"


def run_simulation(
    projects: list[ProjectOut],
    ra_bills: list[RABillOut],
    bank_facilities: list[BankFacilityOut],
    bank_guarantees: list[BankGuaranteeOut],
    tender_fields: list[TenderField] | dict[str, Any] | None,
    assumptions: Assumptions | None = None,
    scenario: ScenarioParams | None = None,
    include_close_gap: bool = True,
) -> SimulationResult:
    """Run full deterministic simulation and return structured BidSure decision result."""
    assumptions = assumptions or Assumptions()
    scenario = scenario or ScenarioParams()
    as_of_date = scenario.as_of_date or date.today()

    effective_bg_margin_pct, bg_margin_source = _resolve_effective_bg_margin_pct(
        bank_guarantees, assumptions
    )
    assumptions = assumptions.model_copy(update={"bg_margin_pct": effective_bg_margin_pct})

    tender_params, source_refs = extract_tender_params(tender_fields)
    fac = _aggregate_facilities(bank_facilities, bank_guarantees)

    opening_cash = fac["opening_cash"]
    cc_od_limit_provided = bool(fac["cc_od_limit_provided"])
    cc_od_limit = fac["cc_od_limit"]
    cc_od_used = fac["cc_od_used"]
    cc_od_headroom = fac["cc_od_headroom"]
    bg_limit = float(fac["bg_limit"])
    bg_used = float(fac["bg_used"])
    bg_limit_provided = bool(fac["bg_limit_provided"])

    # Step 1: BG Headroom (never compute negative headroom from a missing 0 limit)
    new_pbg_amount = tender_params["contract_value"] * (tender_params["pbg_pct"] / 100.0)
    bg_headroom = round(bg_limit - bg_used - new_pbg_amount, 2) if bg_limit_provided else 0.0

    # Step 2: 13-week projection without vs with new project
    baseline_rows, baseline_min_cash, _ = project_13_weeks(
        projects=projects,
        ra_bills=ra_bills,
        opening_cash=opening_cash,
        tender_params=tender_params,
        assumptions=assumptions,
        scenario=scenario,
        include_new_project=False,
        as_of_date=as_of_date,
    )
    with_rows, with_min_cash, lowest_week = project_13_weeks(
        projects=projects,
        ra_bills=ra_bills,
        opening_cash=opening_cash,
        tender_params=tender_params,
        assumptions=assumptions,
        scenario=scenario,
        include_new_project=True,
        as_of_date=as_of_date,
    )

    # Step 3: Peak funding gap & CC/OD buffer
    baseline_peak_gap = round(abs(min(0.0, baseline_min_cash)), 2)
    peak_gap = round(abs(min(0.0, with_min_cash)), 2)
    remaining_buffer = round(cc_od_headroom - peak_gap, 2)
    required_buffer = round(CC_OD_BUFFER_THRESHOLD * cc_od_headroom, 2)

    # Step 4: 60-day payment delay stress test
    stress_delay = max(scenario.delay_days, STRESS_DELAY_DAYS)
    stress_scenario = ScenarioParams(
        delay_days=stress_delay,
        cost_overrun_pct=scenario.cost_overrun_pct,
        as_of_date=as_of_date,
    )
    _, stress_min_cash, _ = project_13_weeks(
        projects=projects,
        ra_bills=ra_bills,
        opening_cash=opening_cash,
        tender_params=tender_params,
        assumptions=assumptions,
        scenario=stress_scenario,
        include_new_project=True,
        as_of_date=as_of_date,
    )
    stress_peak_gap = round(abs(min(0.0, stress_min_cash)), 2)
    stress_remaining_buffer = round(cc_od_headroom - stress_peak_gap, 2)
    min_stress_buffer = round((assumptions.min_cash_buffer_pct / 100.0) * cc_od_headroom, 2)
    stress_passed = (stress_peak_gap <= cc_od_headroom) and (
        stress_remaining_buffer >= min_stress_buffer
    )

    outcome = _evaluate_outcome(
        bg_headroom=bg_headroom if bg_limit_provided else 0.0,
        bg_limit=bg_limit,
        bg_used=bg_used,
        tender_params=tender_params,
        peak_gap=peak_gap,
        cc_od_headroom=cc_od_headroom,
        remaining_buffer=remaining_buffer,
        stress_passed=stress_passed,
        projects=projects,
        ra_bills=ra_bills,
        opening_cash=opening_cash,
        assumptions=assumptions,
        scenario=scenario,
        as_of_date=as_of_date,
    )
    if not cc_od_limit_provided or not bg_limit_provided:
        outcome = "INCOMPLETE"

    # Build rule-specific banner headline & subheadline
    if not cc_od_limit_provided and not bg_limit_provided:
        headline = "Assessment incomplete: CC/OD & BG limits missing"
        subheadline = (
            "Add your CC/OD working capital limit and BG facility limit in Projects & Data "
            "to generate a complete recommendation."
        )
    elif not cc_od_limit_provided:
        headline = "Assessment incomplete: CC/OD limit missing"
        subheadline = (
            "No CC/OD working capital limit record was found. Add your CC/OD limit in Projects & Data "
            "to evaluate liquidity coverage."
        )
    elif not bg_limit_provided:
        headline = "Assessment incomplete: BG limit missing"
        subheadline = (
            "No BG facility limit record was found. Add your BG limit in Projects & Data "
            "to evaluate guarantee capacity alongside 13-week cash flow."
        )
    elif outcome == "PROCEED":
        headline = "Proceed with Bid / LOA Acceptance"
        subheadline = (
            "BG headroom, CC/OD capacity, 20% safety buffer, and 60-day payment delay stress test all passed."
        )
    elif outcome == "DEFER":
        if bg_headroom < 0 and peak_gap <= cc_od_headroom:
            headline = f"Defer: BG headroom is negative by {_format_inr_short(abs(bg_headroom))}"
            subheadline = (
                f"Peak funding gap ({_format_inr_short(peak_gap)}) is within CC/OD headroom "
                f"({_format_inr_short(cc_od_headroom)}), but active + new PBG exceeds your BG limit."
            )
        elif peak_gap > cc_od_headroom and bg_headroom >= 0:
            headline = f"Defer: Peak funding gap exceeds CC/OD headroom by {_format_inr_short(peak_gap - cc_od_headroom)}"
            subheadline = (
                f"13-week peak funding gap ({_format_inr_short(peak_gap)}) exceeds available CC/OD headroom "
                f"({_format_inr_short(cc_od_headroom)})."
            )
        else:
            headline = (
                f"Defer: Peak gap ({_format_inr_short(peak_gap)}) and BG shortfall "
                f"({_format_inr_short(abs(bg_headroom))}) exceed limits"
            )
            subheadline = "Both CC/OD headroom and Bank Guarantee capacity are exceeded."
    elif outcome == "RENEGOTIATE":
        headline = f"Renegotiate: BG headroom is negative by {_format_inr_short(abs(bg_headroom))}"
        subheadline = (
            "Lowering PBG % (e.g. to 5%) brings guarantee requirements within your BG limit."
        )
    else:  # REASSESS
        failing_parts: list[str] = []
        if remaining_buffer < required_buffer:
            failing_parts.append("20% CC/OD Safety Buffer")
        if not stress_passed:
            failing_parts.append("60-Day Payment Delay Stress Test")
        failed_label = " & ".join(failing_parts) if failing_parts else "Working Capital Buffer"
        headline = f"Reassess: {failed_label} below comfort threshold"
        subheadline = (
            f"Peak gap {_format_inr_short(peak_gap)} vs {_format_inr_short(cc_od_headroom)} CC/OD headroom; "
            f"60-day delay stress gap {_format_inr_short(stress_peak_gap)}."
        )

    # Rule checklist
    rules = [
        RuleResult(
            rule_id="bg_capacity",
            name="Bank Guarantee Headroom Check",
            passed=(bg_headroom >= 0) if bg_limit_provided else False,
            actual_value=bg_headroom,
            threshold_value=0.0,
            unit="INR",
            detail=(
                (
                    f"BG limit {_format_inr_short(bg_limit)} - used {_format_inr_short(bg_used)} "
                    f"- new PBG {_format_inr_short(new_pbg_amount)} = {_format_inr_short(bg_headroom)}"
                )
                if bg_limit_provided
                else f"BG limit not provided — active BGs {_format_inr_short(bg_used)}, new PBG {_format_inr_short(new_pbg_amount)}"
            ),
        ),
        RuleResult(
            rule_id="cc_od_capacity",
            name="Peak Funding Gap vs CC/OD Headroom",
            passed=(peak_gap <= cc_od_headroom) if cc_od_limit_provided else False,
            actual_value=peak_gap,
            threshold_value=cc_od_headroom,
            unit="INR",
            detail=(
                f"Peak 13-week funding gap {_format_inr_short(peak_gap)} vs "
                f"available CC/OD headroom {_format_inr_short(cc_od_headroom)}"
                if cc_od_limit_provided
                else "CC/OD limit not provided — add your working capital facility to evaluate liquidity"
            ),
        ),
        RuleResult(
            rule_id="cc_od_buffer",
            name="20% CC/OD Safety Buffer Check",
            passed=(remaining_buffer >= required_buffer) if cc_od_limit_provided else False,
            actual_value=remaining_buffer,
            threshold_value=required_buffer,
            unit="INR",
            detail=(
                f"Remaining CC/OD buffer {_format_inr_short(remaining_buffer)} vs "
                f"minimum 20% buffer {_format_inr_short(required_buffer)}"
                if cc_od_limit_provided
                else "CC/OD limit not provided — buffer check requires facility limit"
            ),
        ),
        RuleResult(
            rule_id="stress_60d_delay",
            name="60-Day Payment Delay Stress Test",
            passed=stress_passed,
            actual_value=stress_peak_gap,
            threshold_value=round(cc_od_headroom - min_stress_buffer, 2),
            unit="INR",
            detail=(
                f"With {stress_delay}-day delay, peak gap is {_format_inr_short(stress_peak_gap)} "
                f"(max allowed after {assumptions.min_cash_buffer_pct:.0f}% reserve: "
                f"{_format_inr_short(cc_od_headroom - min_stress_buffer)})"
            ),
        ),
    ]

    # Build 13-week series with itemized per-week breakdown from the with_project run
    cc_od_limit_line = round(-cc_od_headroom, 2)
    comfortable_limit_line = round(-0.80 * cc_od_headroom, 2)
    weekly_series = [
        WeeklyCashPoint(
            week=w["week"],
            label=f"W{w['week']}",
            baseline_cash=b["cumulative_cash"],
            with_project_cash=w["cumulative_cash"],
            cc_od_limit_line=cc_od_limit_line,
            comfortable_limit_line=comfortable_limit_line,
            baseline_inflow=b["inflow"],
            baseline_outflow=b["outflow"],
            with_project_inflow=w["inflow"],
            with_project_outflow=w["outflow"],
            opening_cash=w["opening_cash"],
            ra_receipts_total=w["ra_receipts_total"],
            overdue_receipts=w["overdue_receipts"],
            ra_receipts_by_project=w["ra_receipts_by_project"],
            retention_released=w["retention_released"],
            project_costs_total=w["project_costs_total"],
            project_costs_by_project=w["project_costs_by_project"],
            vendor_dues=w["vendor_dues"],
            new_project_inflows=w["new_project_inflows"],
            new_project_outflows=w["new_project_outflows"],
            closing_cash=w["closing_cash"],
        )
        for b, w in zip(baseline_rows, with_rows)
    ]

    ongoing_projects = [p for p in projects if p.status.lower() in {"ongoing", "active"}]
    included_bills = [
        bill
        for bill in ra_bills
        if _is_bill_included_in_horizon(
            bill=bill,
            client_payment_lag_days=assumptions.client_payment_lag_days,
            delay_days=scenario.delay_days,
            as_of_date=as_of_date,
            overdue_collection_days=assumptions.overdue_collection_days,
        )[0]
    ]
    active_bgs = [bg for bg in bank_guarantees if bg.status.lower() == "active"]
    inputs_used = InputsUsedSummary(
        ongoing_projects_count=len(ongoing_projects),
        total_projects_count=len(projects),
        ongoing_project_names=[p.name for p in ongoing_projects],
        ra_bills_included_count=len(included_bills),
        total_ra_bills_count=len(ra_bills),
        ra_bills_included_total=round(
            sum(b.amount * max(0.0, 1.0 - b.retention_pct / 100.0) for b in included_bills),
            2,
        ),
        included_ra_bill_numbers=[b.bill_number for b in included_bills],
        bgs_included_count=len(active_bgs),
        total_bgs_count=len(bank_guarantees),
        bgs_included_total=round(sum(bg.amount for bg in active_bgs), 2),
        included_bg_numbers=[bg.bg_number for bg in active_bgs],
        opening_cash=round(opening_cash, 2),
        cc_od_limit=round(cc_od_limit, 2),
        cc_od_used=round(cc_od_used, 2),
        cc_od_headroom=round(cc_od_headroom, 2),
        bg_limit=round(bg_limit, 2),
        bg_used=round(bg_used, 2),
        bg_limit_provided=bg_limit_provided,
        effective_bg_margin_pct=effective_bg_margin_pct,
        bg_margin_source=bg_margin_source,
    )

    before_after = BeforeAfterSummary(
        lowest_cash_point=with_min_cash,
        baseline_lowest_cash_point=baseline_min_cash,
        lowest_cash_week=lowest_week,
        bg_used_before=round(bg_used, 2),
        bg_used_after=round(bg_used + new_pbg_amount, 2),
        cc_od_used_before=round(cc_od_used, 2),
        cc_od_used_after=round(cc_od_used + peak_gap, 2),
        peak_funding_gap_before=baseline_peak_gap,
        peak_funding_gap=peak_gap,
    )

    bg_margin_amt = new_pbg_amount * (assumptions.bg_margin_pct / 100.0)
    bg_comm_amt = new_pbg_amount * (assumptions.bg_commission_pct / 100.0)
    comfortable_headroom = round(0.80 * cc_od_headroom, 2)
    gap_beyond_comfort = round(max(0.0, peak_gap - comfortable_headroom), 2)

    mob_adv_provided = _is_field_provided(tender_fields, "mobilisation_advance_pct")
    mob_adv_val = max(0.0, float(tender_params["mobilisation_advance_pct"]))
    mob_adv_desc = (
        f"{mob_adv_val:g}% mob advance"
        if mob_adv_provided
        else "mobilisation advance: Not provided (0% assumed)"
    )

    reasons = [
        ReasonItem(
            title="13-Week Peak Funding Gap vs Comfortable Headroom",
            summary=(
                f"Peak cash deficit hits {_format_inr_short(peak_gap)} in Week {lowest_week}. "
                f"Against {_format_inr_short(cc_od_headroom)} CC/OD headroom "
                f"({_format_inr_short(comfortable_headroom)} comfortable 80% limit), "
                + (
                    f"it exceeds comfortable headroom by {_format_inr_short(gap_beyond_comfort)}."
                    if gap_beyond_comfort > 0
                    else f"it stays within comfortable headroom with {_format_inr_short(remaining_buffer)} buffer."
                )
            ),
            inputs={
                "peak_funding_gap": peak_gap,
                "lowest_cash_week": lowest_week,
                "cc_od_headroom": cc_od_headroom,
                "comfortable_headroom": comfortable_headroom,
                "remaining_buffer": remaining_buffer,
                "payment_terms_days": tender_params["payment_terms_days"],
            },
            source_refs=[
                ref
                for k in ("contract_value", "payment_terms_days", "retention_pct")
                if (ref := source_refs.get(k))
            ],
        ),
        ReasonItem(
            title="Bank Guarantee Headroom Impact",
            summary=(
                f"A {tender_params['pbg_pct']:.1f}% PBG requires {_format_inr_short(new_pbg_amount)}, "
                f"leaving {_format_inr_short(bg_headroom)} of the {_format_inr_short(bg_limit)} BG limit "
                f"after {_format_inr_short(bg_used)} active guarantees."
            ),
            inputs={
                "pbg_pct": tender_params["pbg_pct"],
                "new_pbg_amount": new_pbg_amount,
                "bg_used": bg_used,
                "bg_limit": bg_limit,
                "bg_headroom": bg_headroom,
            },
            source_refs=[ref for k in ("pbg_pct",) if (ref := source_refs.get(k))],
        ),
        ReasonItem(
            title="60-Day Payment Delay Stress Resilience",
            summary=(
                f"Under a {stress_delay}-day payment delay, peak funding gap reaches "
                f"{_format_inr_short(stress_peak_gap)} vs {_format_inr_short(cc_od_headroom)} CC/OD headroom "
                f"({'PASS' if stress_passed else 'FAIL'} at {assumptions.min_cash_buffer_pct:.0f}% reserve)."
            ),
            inputs={
                "stress_delay_days": stress_delay,
                "stress_peak_funding_gap": stress_peak_gap,
                "stress_remaining_buffer": stress_remaining_buffer,
                "client_payment_lag_days": assumptions.client_payment_lag_days,
            },
            source_refs=[
                ref
                for k in ("payment_terms_days",)
                if (ref := source_refs.get(k))
            ],
        ),
        ReasonItem(
            title="Week 1 Cash Lock-Up (EMD + BG Margin & Commission)",
            summary=(
                f"Upfront Week 1 lock-up totals {_format_inr_short(tender_params['emd_amount'] + bg_margin_amt + bg_comm_amt)} "
                f"(EMD {_format_inr_short(tender_params['emd_amount'])}, "
                f"BG margin {effective_bg_margin_pct:g}% = {_format_inr_short(bg_margin_amt)}, "
                f"commission {_format_inr_short(bg_comm_amt)}) with {mob_adv_desc}."
            ),
            inputs={
                "emd_amount": tender_params["emd_amount"],
                "bg_margin_pct": effective_bg_margin_pct,
                "bg_margin_source": bg_margin_source,
                "bg_margin": bg_margin_amt,
                "bg_commission": bg_comm_amt,
                "mobilisation_advance_pct": mob_adv_val,
                **(
                    {}
                    if mob_adv_provided
                    else {"mobilisation_advance_note": "Not provided (0% assumed)"}
                ),
            },
            source_refs=[
                ref
                for k in ("emd_amount", "mobilisation_advance_pct")
                if (ref := source_refs.get(k))
            ],
        ),
    ]

    close_gap_result: CloseGapResult | None = None
    if include_close_gap and outcome not in {"PROCEED", "INCOMPLETE"}:
        close_gap_result = compute_close_gap(
            projects=projects,
            ra_bills=ra_bills,
            bank_facilities=bank_facilities,
            bank_guarantees=bank_guarantees,
            tender_fields=tender_fields,
            assumptions=assumptions,
            scenario=scenario,
            baseline_outcome=outcome,
        )

    return SimulationResult(
        outcome=outcome,
        headline=headline,
        subheadline=subheadline,
        rules=rules,
        weekly_series=weekly_series,
        before_after=before_after,
        reasons=reasons,
        disclaimer=DECISION_DISCLAIMER,
        bg_headroom=bg_headroom,
        bg_limit_provided=bg_limit_provided,
        cc_od_limit_provided=cc_od_limit_provided,
        cc_od_headroom=round(cc_od_headroom, 2),
        remaining_cc_od_buffer=remaining_buffer,
        stress_peak_funding_gap=stress_peak_gap,
        stress_passed=stress_passed,
        effective_bg_margin_pct=effective_bg_margin_pct,
        bg_margin_source=bg_margin_source,
        inputs_used=inputs_used,
        close_gap=close_gap_result,
    )


def _with_modified_tender(
    tender_fields: list[TenderField] | dict[str, Any] | None,
    overrides: dict[str, Any],
) -> list[TenderField] | dict[str, Any]:
    """Return a copy of tender_fields with specified field overrides applied."""
    if tender_fields is None:
        return dict(overrides)

    if isinstance(tender_fields, dict):
        updated = dict(tender_fields)
        updated.update(overrides)
        return updated

    updated_list = [copy.deepcopy(f) for f in tender_fields]
    seen: set[str] = set()
    for f in updated_list:
        if f.field_name in overrides:
            f.value = overrides[f.field_name]
            seen.add(f.field_name)
    for k, v in overrides.items():
        if k not in seen:
            updated_list.append(TenderField(field_name=k, label=k, value=v, verified=True))
    return updated_list


def find_max_safe_contract_value(
    projects: list[ProjectOut],
    ra_bills: list[RABillOut],
    bank_facilities: list[BankFacilityOut],
    bank_guarantees: list[BankGuaranteeOut],
    tender_fields: list[TenderField] | dict[str, Any] | None,
    assumptions: Assumptions | None = None,
    scenario: ScenarioParams | None = None,
) -> ReverseSimulationResult:
    """Binary search the maximum contract value that yields a PROCEED outcome."""
    assumptions = assumptions or Assumptions()
    scenario = scenario or ScenarioParams()
    params, _ = extract_tender_params(tender_fields)
    current_cv = max(float(params["contract_value"]), 1_00_00_000.0)

    def _is_proceed(cv: float) -> SimulationResult:
        mod_fields = _with_modified_tender(tender_fields, {"contract_value": cv})
        return run_simulation(
            projects=projects,
            ra_bills=ra_bills,
            bank_facilities=bank_facilities,
            bank_guarantees=bank_guarantees,
            tender_fields=mod_fields,
            assumptions=assumptions,
            scenario=scenario,
            include_close_gap=False,
        )

    # Check if even ₹0 passes PROCEED (if existing business alone fails, max safe = 0)
    zero_res = _is_proceed(0.0)
    if zero_res.outcome != "PROCEED":
        failing = next((r.name for r in zero_res.rules if not r.passed), "CC/OD Safety Buffer")
        return ReverseSimulationResult(
            max_safe_contract_value=0.0,
            limiting_rule=failing,
            message="Existing portfolio cash position breaches safety thresholds even without a new project.",
        )

    low = 0.0
    high = max(current_cv * 2.0, 50_00_00_000.0)
    while _is_proceed(high).outcome == "PROCEED" and high < 10_000_00_00_000.0:
        low = high
        high *= 2.0

    for _ in range(45):
        mid = (low + high) / 2.0
        if _is_proceed(mid).outcome == "PROCEED":
            low = mid
        else:
            high = mid

    # Round down to nearest ₹1,00,000 (₹1 Lakh) and verify PROCEED
    safe_cv = float(int(low // 1_00_000) * 1_00_000)
    while safe_cv > 0 and _is_proceed(safe_cv).outcome != "PROCEED":
        safe_cv = max(0.0, safe_cv - 1_00_000.0)

    # Identify limiting rule right above safe_cv
    probe_cv = safe_cv + 5_00_000.0
    probe_res = _is_proceed(probe_cv)
    limiting_rule = next(
        (r.name for r in probe_res.rules if not r.passed),
        "20% CC/OD Safety Buffer Check",
    )

    return ReverseSimulationResult(
        max_safe_contract_value=safe_cv,
        limiting_rule=limiting_rule,
        message=(
            f"Maximum safe contract value for a PROCEED decision is {_format_inr_short(safe_cv)} "
            f"(limited by {limiting_rule})."
        ),
    )


def run_fix_it(
    projects: list[ProjectOut],
    ra_bills: list[RABillOut],
    bank_facilities: list[BankFacilityOut],
    bank_guarantees: list[BankGuaranteeOut],
    tender_fields: list[TenderField] | dict[str, Any] | None,
    assumptions: Assumptions | None = None,
    scenario: ScenarioParams | None = None,
    changes: dict[str, Any] | None = None,
) -> FixItResponse:
    """Test actionable contract-term adjustments and report whether decision flips."""
    assumptions = assumptions or Assumptions()
    scenario = scenario or ScenarioParams()
    params, _ = extract_tender_params(tender_fields)

    baseline_result = run_simulation(
        projects=projects,
        ra_bills=ra_bills,
        bank_facilities=bank_facilities,
        bank_guarantees=bank_guarantees,
        tender_fields=tender_fields,
        assumptions=assumptions,
        scenario=scenario,
        include_close_gap=False,
    )

    if changes:
        candidate_list = [("Custom term adjustment", changes)]
    else:
        current_pbg = params["pbg_pct"]
        pbg_label = (
            f"Try 5% PBG instead of {current_pbg:g}%"
            if current_pbg != 5.0
            else "Try 5% PBG"
        )
        candidate_list = [
            (pbg_label, {"pbg_pct": 5.0}),
            ("Try 30-day payment terms", {"payment_terms_days": 30}),
            ("Try 10% mobilisation advance", {"mobilisation_advance_pct": 10.0}),
        ]

    suggestions: list[FixItSuggestion] = []
    for label, override in candidate_list:
        mod_fields = _with_modified_tender(tender_fields, override)
        res = run_simulation(
            projects=projects,
            ra_bills=ra_bills,
            bank_facilities=bank_facilities,
            bank_guarantees=bank_guarantees,
            tender_fields=mod_fields,
            assumptions=assumptions,
            scenario=scenario,
            include_close_gap=False,
        )
        suggestions.append(
            FixItSuggestion(
                label=label,
                changes=override,
                new_outcome=res.outcome,
                flipped=res.outcome != baseline_result.outcome,
                result=res,
            )
        )

    return FixItResponse(
        baseline_outcome=baseline_result.outcome,
        suggestions=suggestions,
    )


def with_facility_additions(
    bank_facilities: list[BankFacilityOut],
    additional_cc_od_limit: float = 0.0,
    additional_bg_limit: float = 0.0,
) -> list[BankFacilityOut]:
    """Return a copy of bank_facilities with additional CC/OD or BG limit applied."""
    updated = [copy.deepcopy(f) for f in bank_facilities]
    if additional_cc_od_limit > 0:
        cc_fac = next((f for f in updated if f.facility_type == "CC/OD"), None)
        if cc_fac is not None:
            cc_fac.limit_amount += additional_cc_od_limit
        else:
            updated.append(
                BankFacilityOut(
                    id="cc-od-extra",
                    bank_name="Additional CC/OD Facility",
                    facility_type="CC/OD",
                    limit_amount=additional_cc_od_limit,
                    used_amount=0.0,
                    cash_in_hand=0.0,
                )
            )
    if additional_bg_limit > 0:
        bg_fac = next((f for f in updated if f.facility_type == "BG"), None)
        if bg_fac is not None:
            bg_fac.limit_amount += additional_bg_limit
        else:
            updated.append(
                BankFacilityOut(
                    id="bg-extra",
                    bank_name="Additional BG Facility",
                    facility_type="BG",
                    limit_amount=additional_bg_limit,
                    used_amount=0.0,
                    cash_in_hand=0.0,
                )
            )
    return updated


def _describe_remaining_risks(res: SimulationResult, assumptions: Assumptions) -> str:
    """Summarize remaining risks (especially 60-day delay stress & BG headroom) from a probe SimulationResult."""
    stress_limit = res.cc_od_headroom * (1.0 - assumptions.min_cash_buffer_pct / 100.0)
    stress_part = (
        f"60-day delay stress: {'PASS' if res.stress_passed else 'FAIL'} "
        f"(peak gap {_format_inr_short(res.stress_peak_funding_gap)} vs {_format_inr_short(stress_limit)} limit)"
    )
    if res.bg_headroom < 0:
        return f"{stress_part}; BG shortfall of {_format_inr_short(abs(res.bg_headroom))} remains"
    return stress_part


def compute_close_gap(
    projects: list[ProjectOut],
    ra_bills: list[RABillOut],
    bank_facilities: list[BankFacilityOut],
    bank_guarantees: list[BankGuaranteeOut],
    tender_fields: list[TenderField] | dict[str, Any] | None,
    assumptions: Assumptions | None = None,
    scenario: ScenarioParams | None = None,
    baseline_outcome: DecisionOutcome | None = None,
) -> CloseGapResult:
    """
    Deterministic search across 5 levers by re-running the financial engine (no formulas).
    Runs only when outcome != PROCEED.
    """
    assumptions = assumptions or Assumptions()
    scenario = scenario or ScenarioParams()
    params, _ = extract_tender_params(tender_fields)

    if baseline_outcome is None or True:
        base_res = run_simulation(
            projects=projects,
            ra_bills=ra_bills,
            bank_facilities=bank_facilities,
            bank_guarantees=bank_guarantees,
            tender_fields=tender_fields,
            assumptions=assumptions,
            scenario=scenario,
            include_close_gap=False,
        )
        baseline_outcome = baseline_outcome or base_res.outcome
    bg_shortfall_blocks = base_res.bg_limit_provided and base_res.bg_headroom < 0
    if not base_res.bg_limit_provided:
        blocking_rule = "Bank Guarantee Limit Missing (Assessment Incomplete)"
    elif bg_shortfall_blocks:
        blocking_rule = f"Bank Guarantee Headroom Check (shortfall {_format_inr_short(abs(base_res.bg_headroom))})"
    else:
        failed_rule = next((r for r in base_res.rules if not r.passed), None)
        blocking_rule = failed_rule.name if failed_rule else "Working Capital Safety Buffer"

    if baseline_outcome == "PROCEED":
        return CloseGapResult(needed=False, baseline_outcome="PROCEED", blocking_rule="", levers=[])

    def _probe(
        tender_overrides: dict[str, Any] | None = None,
        extra_cc_od: float = 0.0,
        extra_bg: float = 0.0,
    ) -> SimulationResult:
        mod_fields = (
            _with_modified_tender(tender_fields, tender_overrides)
            if tender_overrides
            else tender_fields
        )
        mod_facs = (
            with_facility_additions(bank_facilities, extra_cc_od, extra_bg)
            if (extra_cc_od > 0 or extra_bg > 0)
            else bank_facilities
        )
        return run_simulation(
            projects=projects,
            ra_bills=ra_bills,
            bank_facilities=mod_facs,
            bank_guarantees=bank_guarantees,
            tender_fields=mod_fields,
            assumptions=assumptions,
            scenario=scenario,
            include_close_gap=False,
        )

    levers: list[CloseGapLever] = []

    # 1. Minimum mobilisation advance % (search 0 to 20 in 0.5% steps)
    curr_mob = float(params["mobilisation_advance_pct"])
    found_mob: float | None = None
    found_mob_res: SimulationResult | None = None
    for step in range(0, 41):
        cand_mob = step * 0.5
        res = _probe({"mobilisation_advance_pct": cand_mob})
        if res.outcome == "PROCEED":
            found_mob = cand_mob
            found_mob_res = res
            break
    if found_mob is not None and found_mob_res is not None:
        levers.append(
            CloseGapLever(
                id="mobilisation_advance_pct",
                lever="Minimum Mobilisation Advance",
                current_value=curr_mob,
                current_display=f"{curr_mob:g}%",
                required_value=found_mob,
                required_display=f"{found_mob:g}%",
                resulting_outcome=found_mob_res.outcome,
                sufficient=True,
                status_label="sufficient on its own",
                risks_that_remain=_describe_remaining_risks(found_mob_res, assumptions),
                apply_changes={"mobilisation_advance_pct": found_mob},
            )
        )
    else:
        max_mob_res = _probe({"mobilisation_advance_pct": 20.0})
        levers.append(
            CloseGapLever(
                id="mobilisation_advance_pct",
                lever="Minimum Mobilisation Advance",
                current_value=curr_mob,
                current_display=f"{curr_mob:g}%",
                required_value=20.0,
                required_display=">20% (20% max tested)",
                resulting_outcome=max_mob_res.outcome,
                sufficient=False,
                status_label="not enough on its own",
                risks_that_remain=_describe_remaining_risks(max_mob_res, assumptions),
                apply_changes={"mobilisation_advance_pct": 20.0},
            )
        )

    # 2. Maximum payment term in days (search 120 down to 0 via binary search)
    curr_terms = int(params["payment_terms_days"])
    probe_0_terms = _probe({"payment_terms_days": 0})
    if probe_0_terms.outcome != "PROCEED":
        levers.append(
            CloseGapLever(
                id="payment_terms_days",
                lever="Maximum Payment Terms",
                current_value=float(curr_terms),
                current_display=f"{curr_terms} days",
                required_value=0.0,
                required_display="0 days (still insufficient)",
                resulting_outcome=probe_0_terms.outcome,
                sufficient=False,
                status_label="not enough on its own",
                risks_that_remain=_describe_remaining_risks(probe_0_terms, assumptions),
                apply_changes={"payment_terms_days": 0},
            )
        )
    else:
        lo_t, hi_t = 0, 120
        best_t = 0
        best_t_res = probe_0_terms
        while lo_t <= hi_t:
            mid_t = (lo_t + hi_t) // 2
            res_t = _probe({"payment_terms_days": mid_t})
            if res_t.outcome == "PROCEED":
                best_t = mid_t
                best_t_res = res_t
                lo_t = mid_t + 1
            else:
                hi_t = mid_t - 1
        levers.append(
            CloseGapLever(
                id="payment_terms_days",
                lever="Maximum Payment Terms",
                current_value=float(curr_terms),
                current_display=f"{curr_terms} days",
                required_value=float(best_t),
                required_display=f"{best_t} days",
                resulting_outcome=best_t_res.outcome,
                sufficient=True,
                status_label="sufficient on its own",
                risks_that_remain=_describe_remaining_risks(best_t_res, assumptions),
                apply_changes={"payment_terms_days": best_t},
            )
        )

    # 3. Additional CC/OD limit needed (Rs) via binary search (nearest ₹1 Lakh)
    fac = _aggregate_facilities(bank_facilities, bank_guarantees)
    curr_cc_limit = fac["cc_od_limit"]
    max_cc_probe = 500_000_000.0
    probe_max_cc = _probe(extra_cc_od=max_cc_probe)
    if probe_max_cc.outcome != "PROCEED":
        levers.append(
            CloseGapLever(
                id="additional_cc_od_limit",
                lever="Additional CC/OD Limit",
                current_value=curr_cc_limit,
                current_display=_format_inr_short(curr_cc_limit),
                required_value=None,
                required_display="Cannot resolve alone (e.g. BG limit binds)",
                resulting_outcome=probe_max_cc.outcome,
                sufficient=False,
                status_label="not enough on its own",
                risks_that_remain=_describe_remaining_risks(probe_max_cc, assumptions),
                apply_changes={"additional_cc_od_limit": 10_000_000.0},
            )
        )
    else:
        lo_c, hi_c = 0.0, max_cc_probe
        for _ in range(32):
            mid_c = (lo_c + hi_c) / 2.0
            if _probe(extra_cc_od=mid_c).outcome == "PROCEED":
                hi_c = mid_c
            else:
                lo_c = mid_c
        extra_cc = float(math.ceil(hi_c / 100_000.0) * 100_000)
        res_cc = _probe(extra_cc_od=extra_cc)
        levers.append(
            CloseGapLever(
                id="additional_cc_od_limit",
                lever="Additional CC/OD Limit",
                current_value=curr_cc_limit,
                current_display=_format_inr_short(curr_cc_limit),
                required_value=extra_cc,
                required_display=f"+{_format_inr_short(extra_cc)} (to {_format_inr_short(curr_cc_limit + extra_cc)})",
                resulting_outcome=res_cc.outcome,
                sufficient=True,
                status_label="sufficient on its own",
                risks_that_remain=_describe_remaining_risks(res_cc, assumptions),
                apply_changes={"additional_cc_od_limit": extra_cc},
            )
        )

    # 4. Additional BG limit needed (Rs) via binary search (nearest ₹1 Lakh)
    curr_bg_limit = fac["bg_limit"]
    probe_0_bg = _probe(extra_bg=0.0)
    if probe_0_bg.bg_headroom >= 0:
        levers.append(
            CloseGapLever(
                id="additional_bg_limit",
                lever="Additional BG Limit",
                current_value=curr_bg_limit,
                current_display=_format_inr_short(curr_bg_limit),
                required_value=0.0,
                required_display="₹0 (BG headroom already positive)",
                resulting_outcome=probe_0_bg.outcome,
                sufficient=False,
                status_label="not enough on its own",
                risks_that_remain=_describe_remaining_risks(probe_0_bg, assumptions),
                apply_changes={"additional_bg_limit": 0.0},
            )
        )
    else:
        max_bg_probe = 500_000_000.0
        lo_b, hi_b = 0.0, max_bg_probe
        for _ in range(32):
            mid_b = (lo_b + hi_b) / 2.0
            if _probe(extra_bg=mid_b).bg_headroom >= 0:
                hi_b = mid_b
            else:
                lo_b = mid_b
        extra_bg = float(math.ceil(hi_b / 100_000.0) * 100_000)
        res_bg = _probe(extra_bg=extra_bg)
        bg_sufficient = res_bg.outcome == "PROCEED"
        levers.append(
            CloseGapLever(
                id="additional_bg_limit",
                lever="Additional BG Limit",
                current_value=curr_bg_limit,
                current_display=_format_inr_short(curr_bg_limit),
                required_value=extra_bg,
                required_display=f"+{_format_inr_short(extra_bg)} (to {_format_inr_short(curr_bg_limit + extra_bg)})",
                resulting_outcome=res_bg.outcome,
                sufficient=bg_sufficient,
                status_label="sufficient on its own" if bg_sufficient else "not enough on its own",
                risks_that_remain=_describe_remaining_risks(res_bg, assumptions),
                apply_changes={"additional_bg_limit": extra_bg},
            )
        )

    # 5. Combined option (mobilisation advance + shorter payment terms)
    any_single_sufficient = any(l.sufficient for l in levers)
    combined_candidates = [
        (10.0, 30),
        (15.0, 30),
        (15.0, 15),
        (20.0, 15),
        (20.0, 0),
    ]
    chosen_combo: tuple[float, int, SimulationResult] | None = None
    for c_mob, c_days in combined_candidates:
        c_res = _probe({"mobilisation_advance_pct": c_mob, "payment_terms_days": c_days})
        if c_res.outcome == "PROCEED":
            chosen_combo = (c_mob, c_days, c_res)
            break
    if chosen_combo is None:
        c_mob, c_days = combined_candidates[-1]
        c_res = _probe({"mobilisation_advance_pct": c_mob, "payment_terms_days": c_days})
        chosen_combo = (c_mob, c_days, c_res)

    c_mob, c_days, c_res = chosen_combo
    combo_ok = c_res.outcome == "PROCEED"
    if not any_single_sufficient or combo_ok:
        levers.append(
            CloseGapLever(
                id="combined_advance_and_terms",
                lever="Combined: Mob Advance + Shorter Payment Terms",
                current_value=curr_mob,
                current_display=f"{curr_mob:g}% adv / {curr_terms}d terms",
                required_value=c_mob,
                required_display=f"{c_mob:g}% adv + {c_days}d terms",
                resulting_outcome=c_res.outcome,
                sufficient=combo_ok,
                status_label="sufficient on its own" if combo_ok else "not enough on its own",
                risks_that_remain=_describe_remaining_risks(c_res, assumptions),
                apply_changes={"mobilisation_advance_pct": c_mob, "payment_terms_days": c_days},
            )
        )

    # Post-process relevance labels & ordering:
    # If BG shortfall is the blocking rule, put Additional BG Limit first and mark cash-only levers clearly.
    for lv in levers:
        if bg_shortfall_blocks and lv.id != "additional_bg_limit" and not lv.sufficient:
            lv.status_label = "does not address the BG shortfall"
        elif (not bg_shortfall_blocks) and lv.id == "additional_bg_limit" and not lv.sufficient:
            lv.status_label = "does not address the cash gap"

    if bg_shortfall_blocks:
        levers.sort(key=lambda l: (0 if l.id == "additional_bg_limit" else 1, 0 if l.sufficient else 1))
    else:
        levers.sort(key=lambda l: (0 if l.sufficient else 1, 1 if l.id == "additional_bg_limit" else 0))

    return CloseGapResult(
        needed=True,
        baseline_outcome=baseline_outcome,
        blocking_rule=blocking_rule,
        levers=levers,
    )
