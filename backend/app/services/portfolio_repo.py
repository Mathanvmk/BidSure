from __future__ import annotations

import json
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db import (
    BankFacilityModel,
    BankGuaranteeModel,
    DecisionModel,
    ProjectModel,
    RABillModel,
    TenderFieldModel,
    TenderModel,
    new_id,
    parse_iso_date,
)
from app.schemas import (
    Assumptions,
    BankFacilityOut,
    BankGuaranteeOut,
    DecisionRecord,
    ProjectOut,
    RABillOut,
    ScenarioParams,
    SimulationResult,
    TenderField,
    TenderOut,
    TenderPageText,
)


def _date_to_str(d: Optional[date]) -> Optional[str]:
    return d.isoformat() if d is not None else None


def model_to_project(row: ProjectModel) -> ProjectOut:
    return ProjectOut(
        id=row.id,
        name=row.name,
        client_name=row.client_name,
        contract_value=float(row.contract_value),
        total_cost=float(row.total_cost),
        monthly_burn=float(row.monthly_burn),
        retention_pct=float(row.retention_pct),
        retention_held=float(row.retention_held),
        vendor_dues=float(row.vendor_dues),
        start_date=parse_iso_date(row.start_date, date.today()),  # type: ignore[arg-type]
        end_date=parse_iso_date(row.end_date),
        status=row.status,
    )


def model_to_ra_bill(row: RABillModel) -> RABillOut:
    return RABillOut(
        id=row.id,
        project_id=row.project_id,
        project_name=row.project_name,
        bill_number=row.bill_number,
        amount=float(row.amount),
        retention_pct=float(row.retention_pct),
        raised_date=parse_iso_date(row.raised_date, date.today()),  # type: ignore[arg-type]
        due_date=parse_iso_date(row.due_date),
        paid_date=parse_iso_date(row.paid_date),
        status=row.status,
    )


def model_to_bank_facility(row: BankFacilityModel) -> BankFacilityOut:
    ftype = row.facility_type if row.facility_type in {"CC/OD", "BG", "Cash"} else "CC/OD"
    return BankFacilityOut(
        id=row.id,
        bank_name=row.bank_name,
        facility_type=ftype,  # type: ignore[arg-type]
        limit_amount=float(row.limit_amount),
        used_amount=float(row.used_amount),
        cash_in_hand=float(row.cash_in_hand),
        interest_rate_pct=float(row.interest_rate_pct),
    )


def model_to_bank_guarantee(row: BankGuaranteeModel) -> BankGuaranteeOut:
    return BankGuaranteeOut(
        id=row.id,
        project_id=row.project_id,
        project_name=row.project_name,
        bg_number=row.bg_number,
        bank_name=row.bank_name,
        amount=float(row.amount),
        margin_pct=float(row.margin_pct),
        margin_amount=float(row.margin_amount),
        issue_date=parse_iso_date(row.issue_date, date.today()),  # type: ignore[arg-type]
        expiry_date=parse_iso_date(row.expiry_date, date.today()),  # type: ignore[arg-type]
        status=row.status,
    )


def model_to_tender_field(row: TenderFieldModel) -> TenderField:
    try:
        val = json.loads(row.value_json)
    except Exception:
        val = row.value_json
    try:
        alt_val = json.loads(row.alternative_value_json or "null")
    except Exception:
        alt_val = None
    norm_status = "auto_verified" if row.status in {"auto_verified", "Auto-matched"} else "needs_review"
    return TenderField(
        field_name=row.field_name,
        label=row.label,
        value=val,
        display_value=row.display_value,
        unit=row.unit or "",
        source_quote=row.source_quote,
        page=int(row.page),
        clause_label=row.clause_label or "",
        status=norm_status,
        verified=bool(row.verified),
        kind="fact" if row.kind == "fact" else "estimate",
        match_score=float(row.match_score),
        required=bool(row.required),
        alternative_value=alt_val,
        alternative_display=row.alternative_display or "",
        is_derived=bool(row.is_derived),
    )


def model_to_tender_out(row: TenderModel) -> TenderOut:
    try:
        raw_pages = json.loads(row.pages_json or "[]")
    except Exception:
        raw_pages = []
    pages = [TenderPageText(**p) for p in raw_pages if isinstance(p, dict)]
    ordered_fields = sorted(row.fields, key=lambda f: f.sort_order)
    return TenderOut(
        id=row.id,
        filename=row.filename,
        title=row.title,
        client_name=row.client_name,
        uploaded_at=row.uploaded_at or datetime.now(timezone.utc),
        pdf_url=f"/tender/{row.id}/pdf",
        page_count=int(row.page_count),
        pages=pages,
        fields=[model_to_tender_field(f) for f in ordered_fields],
        extraction_source=row.extraction_source,
        extraction_warning=row.extraction_warning or "",
        is_scanned=bool(row.is_scanned),
        manual_entry_required=bool(row.manual_entry_required),
    )


def model_to_decision_record(row: DecisionModel) -> DecisionRecord:
    sim_res = SimulationResult.model_validate_json(row.result_json)
    assumptions = Assumptions.model_validate_json(row.assumptions_json)
    scenario = ScenarioParams.model_validate_json(row.scenario_json)
    return DecisionRecord(
        id=row.id,
        tender_id=row.tender_id,
        tender_title=row.tender_title,
        outcome=row.outcome,  # type: ignore[arg-type]
        ca_verified=bool(row.ca_verified),
        notes=row.notes or "",
        saved_at=row.saved_at or datetime.now(timezone.utc),
        simulation_result=sim_res,
        assumptions=assumptions,
        scenario=scenario,
    )


def load_portfolio(db: Session) -> Dict[str, Any]:
    projects = [
        model_to_project(r)
        for r in db.query(ProjectModel).order_by(ProjectModel.created_at.asc()).all()
    ]
    ra_bills = [
        model_to_ra_bill(r)
        for r in db.query(RABillModel).order_by(RABillModel.created_at.asc()).all()
    ]
    bank_facilities = [
        model_to_bank_facility(r)
        for r in db.query(BankFacilityModel).order_by(BankFacilityModel.created_at.asc()).all()
    ]
    bank_guarantees = [
        model_to_bank_guarantee(r)
        for r in db.query(BankGuaranteeModel).order_by(BankGuaranteeModel.created_at.asc()).all()
    ]
    return {
        "projects": projects,
        "ra_bills": ra_bills,
        "bank_facilities": bank_facilities,
        "bank_guarantees": bank_guarantees,
    }


def insert_imported_records(
    db: Session,
    entity_type: str,
    records: List[Dict[str, Any]],
) -> int:
    count = 0
    today_str = date.today().isoformat()
    for rec in records:
        if entity_type == "projects":
            row_id = str(rec.get("id") or new_id("proj")).strip()
            existing = db.get(ProjectModel, row_id)
            if existing:
                db.delete(existing)
                db.flush()
            db.add(
                ProjectModel(
                    id=row_id,
                    contractor_id=1,
                    name=str(rec.get("name") or "Untitled Project"),
                    client_name=str(rec.get("client_name") or ""),
                    contract_value=float(rec.get("contract_value") or 0.0),
                    total_cost=float(rec.get("total_cost") or 0.0),
                    monthly_burn=float(rec.get("monthly_burn") or 0.0),
                    retention_pct=float(rec.get("retention_pct") or 5.0),
                    retention_held=float(rec.get("retention_held") or 0.0),
                    vendor_dues=float(rec.get("vendor_dues") or 0.0),
                    start_date=str(rec.get("start_date") or today_str),
                    end_date=str(rec["end_date"]) if rec.get("end_date") else None,
                    status=str(rec.get("status") or "Ongoing"),
                )
            )
            count += 1
        elif entity_type == "ra_bills":
            row_id = str(rec.get("id") or new_id("ra")).strip()
            existing = db.get(RABillModel, row_id)
            if existing:
                db.delete(existing)
                db.flush()
            db.add(
                RABillModel(
                    id=row_id,
                    contractor_id=1,
                    project_id=str(rec.get("project_id") or ""),
                    project_name=str(rec.get("project_name") or ""),
                    bill_number=str(rec.get("bill_number") or f"RA-{count+1}"),
                    amount=float(rec.get("amount") or 0.0),
                    retention_pct=float(rec.get("retention_pct") or 5.0),
                    raised_date=str(rec.get("raised_date") or today_str),
                    due_date=str(rec["due_date"]) if rec.get("due_date") else None,
                    paid_date=str(rec["paid_date"]) if rec.get("paid_date") else None,
                    status=str(rec.get("status") or "Pending"),
                )
            )
            count += 1
        elif entity_type == "bank_facilities":
            row_id = str(rec.get("id") or new_id("fac")).strip()
            existing = db.get(BankFacilityModel, row_id)
            if existing:
                db.delete(existing)
                db.flush()
            db.add(
                BankFacilityModel(
                    id=row_id,
                    contractor_id=1,
                    bank_name=str(rec.get("bank_name") or "Bank"),
                    facility_type=str(rec.get("facility_type") or "CC/OD"),
                    limit_amount=float(rec.get("limit_amount") or 0.0),
                    used_amount=float(rec.get("used_amount") or 0.0),
                    cash_in_hand=float(rec.get("cash_in_hand") or 0.0),
                    interest_rate_pct=float(rec.get("interest_rate_pct") or 10.5),
                )
            )
            count += 1
        elif entity_type == "bank_guarantees":
            row_id = str(rec.get("id") or new_id("bg")).strip()
            existing = db.get(BankGuaranteeModel, row_id)
            if existing:
                db.delete(existing)
                db.flush()
            db.add(
                BankGuaranteeModel(
                    id=row_id,
                    contractor_id=1,
                    project_id=str(rec.get("project_id") or ""),
                    project_name=str(rec.get("project_name") or ""),
                    bg_number=str(rec.get("bg_number") or f"BG-{count+1}"),
                    bank_name=str(rec.get("bank_name") or ""),
                    amount=float(rec.get("amount") or 0.0),
                    margin_pct=float(rec.get("margin_pct") or 20.0),
                    margin_amount=float(rec.get("margin_amount") or 0.0),
                    issue_date=str(rec.get("issue_date") or today_str),
                    expiry_date=str(rec.get("expiry_date") or today_str),
                    status=str(rec.get("status") or "Active"),
                )
            )
            count += 1
    db.commit()
    return count
