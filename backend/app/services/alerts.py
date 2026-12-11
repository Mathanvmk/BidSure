from __future__ import annotations

from datetime import date
from typing import List, Optional

from app.config import (
    BG_EXPIRY_ALERT_DAYS,
    CC_OD_UTILIZATION_ALERT_THRESHOLD,
    DEFAULT_ASSUMPTIONS,
    UNPAID_RA_BILL_ALERT_DAYS,
)
from app.schemas import (
    AlertItem,
    BankFacilityOut,
    BankGuaranteeOut,
    ProjectOut,
    RABillOut,
)


def compute_alerts(
    projects: List[ProjectOut],
    ra_bills: List[RABillOut],
    bank_facilities: List[BankFacilityOut],
    bank_guarantees: List[BankGuaranteeOut],
    as_of_date: Optional[date] = None,
    retention_release_months: int = int(DEFAULT_ASSUMPTIONS["retention_release_months"]),
) -> List[AlertItem]:
    """Compute actionable financial guardrail alerts across BGs, RA bills, CC/OD, and retention."""
    today = as_of_date or date.today()
    alerts: List[AlertItem] = []

    # 1. BG expiring < 30 days (or already expired while Active)
    for bg in bank_guarantees:
        if bg.status.lower() != "active":
            continue
        days_left = (bg.expiry_date - today).days
        if days_left < BG_EXPIRY_ALERT_DAYS:
            severity = "critical" if days_left <= 20 else "warning"
            status_phrase = (
                f"expired {-days_left} days ago"
                if days_left < 0
                else f"expires in {days_left} days"
            )
            bg_label = bg.bg_number if bg.bg_number.upper().startswith("BG") else f"BG {bg.bg_number}"
            alerts.append(
                AlertItem(
                    id=f"alert-bg-{bg.id}",
                    key=f"bg_expiry:{bg.id}",
                    category="bg_expiry",
                    severity=severity,
                    title=f"{bg_label} {status_phrase}",
                    description=(
                        f"{bg_label} ({bg.bank_name}) for "
                        f"{bg.project_name or 'project'} (₹{bg.amount:,.0f}) {status_phrase} "
                        f"on {bg.expiry_date.isoformat()}."
                    ),
                    recommended_action="Renew BG or apply for release to unblock margin cash.",
                    entity_type="bank_guarantees",
                    entity_id=bg.id,
                    metric_value=float(days_left),
                    threshold_value=float(BG_EXPIRY_ALERT_DAYS),
                    due_or_expiry_date=bg.expiry_date,
                )
            )

    # 2. RA bill unpaid 60+ days
    for bill in ra_bills:
        if bill.paid_date is not None or bill.status.lower() == "paid":
            continue
        days_unpaid = (today - bill.raised_date).days
        if days_unpaid >= UNPAID_RA_BILL_ALERT_DAYS:
            alerts.append(
                AlertItem(
                    id=f"alert-ra-{bill.id}",
                    key=f"unpaid_ra_bill:{bill.id}",
                    category="unpaid_ra_bill",
                    severity="critical" if days_unpaid >= 65 else "warning",
                    title=f"RA Bill {bill.bill_number} unpaid for {days_unpaid} days",
                    description=(
                        f"{bill.bill_number} for {bill.project_name or bill.project_id} "
                        f"(₹{bill.amount:,.0f}) raised on {bill.raised_date.isoformat()} has been "
                        f"unpaid for {days_unpaid} days."
                    ),
                    recommended_action="Follow up with client billing team or record receipt if settled.",
                    entity_type="ra_bills",
                    entity_id=bill.id,
                    metric_value=float(days_unpaid),
                    threshold_value=float(UNPAID_RA_BILL_ALERT_DAYS),
                    due_or_expiry_date=bill.due_date or bill.raised_date,
                )
            )

    # 3. CC/OD usage > 85% (per facility and aggregate check)
    cc_facilities = [f for f in bank_facilities if f.facility_type == "CC/OD" and f.limit_amount > 0]
    flagged_cc = False
    for fac in cc_facilities:
        util_ratio = fac.used_amount / fac.limit_amount
        if util_ratio > CC_OD_UTILIZATION_ALERT_THRESHOLD:
            flagged_cc = True
            pct = round(util_ratio * 100.0, 1)
            alerts.append(
                AlertItem(
                    id=f"alert-cc-{fac.id}",
                    key=f"cc_od_utilization:{fac.id}",
                    category="cc_od_utilization",
                    severity="critical" if util_ratio >= 0.90 else "warning",
                    title=f"{fac.bank_name} CC/OD utilization at {pct}%",
                    description=(
                        f"{fac.bank_name} CC/OD line is ₹{fac.used_amount:,.0f} used out of "
                        f"₹{fac.limit_amount:,.0f} sanctioned limit ({pct}% > 85% threshold)."
                    ),
                    recommended_action="Collect pending receivables or request temporary limit enhancement.",
                    entity_type="bank_facilities",
                    entity_id=fac.id,
                    metric_value=pct,
                    threshold_value=round(CC_OD_UTILIZATION_ALERT_THRESHOLD * 100.0, 1),
                    due_or_expiry_date=None,
                )
            )

    if not flagged_cc and cc_facilities:
        total_limit = sum(f.limit_amount for f in cc_facilities)
        total_used = sum(f.used_amount for f in cc_facilities)
        if total_limit > 0 and (total_used / total_limit) > CC_OD_UTILIZATION_ALERT_THRESHOLD:
            pct = round((total_used / total_limit) * 100.0, 1)
            alerts.append(
                AlertItem(
                    id="alert-cc-aggregate",
                    key="cc_od_utilization:aggregate",
                    category="cc_od_utilization",
                    severity="warning",
                    title=f"Aggregate CC/OD utilization at {pct}%",
                    description=(
                        f"Combined CC/OD utilization is ₹{total_used:,.0f} of "
                        f"₹{total_limit:,.0f} ({pct}% > 85% threshold)."
                    ),
                    recommended_action="Collect overdue RA bills or reduce peak working capital draw.",
                    entity_type="bank_facilities",
                    entity_id="aggregate",
                    metric_value=pct,
                    threshold_value=round(CC_OD_UTILIZATION_ALERT_THRESHOLD * 100.0, 1),
                    due_or_expiry_date=None,
                )
            )

    # 4. Retention overdue for release
    release_days = max(1, retention_release_months) * 30
    for proj in projects:
        if proj.retention_held <= 0:
            continue
        if proj.status.lower() != "completed" or proj.end_date is None:
            continue
        days_since_end = (today - proj.end_date).days
        if days_since_end >= release_days:
            overdue_days = days_since_end - release_days
            alerts.append(
                AlertItem(
                    id=f"alert-ret-{proj.id}",
                    key=f"retention_overdue:{proj.id}",
                    category="retention_overdue",
                    severity="warning",
                    title=f"Retention ₹{proj.retention_held:,.0f} overdue on {proj.name}",
                    description=(
                        f"Completed project '{proj.name}' ({proj.client_name}) ended on "
                        f"{proj.end_date.isoformat()} ({days_since_end} days ago). "
                        f"Retention money of ₹{proj.retention_held:,.0f} is overdue for release."
                    ),
                    recommended_action="Submit defect liability completion certificate to release retention.",
                    entity_type="projects",
                    entity_id=proj.id,
                    metric_value=proj.retention_held,
                    threshold_value=float(release_days),
                    due_or_expiry_date=proj.end_date,
                )
            )

    return alerts
