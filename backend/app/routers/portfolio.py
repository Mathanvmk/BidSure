from __future__ import annotations

import json
from datetime import date
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import DEFAULT_CONTRACTOR_NAME
from app.db import (
    BankFacilityModel,
    BankGuaranteeModel,
    ProjectModel,
    RABillModel,
    ensure_default_contractor,
    get_db,
    new_id,
)
from app.schemas import (
    AlertItem,
    BankFacilityCreate,
    BankFacilityOut,
    BankFacilityUpdate,
    BankGuaranteeCreate,
    BankGuaranteeOut,
    BankGuaranteeUpdate,
    CsvColumnMapping,
    CsvMappingResponse,
    DashboardSummary,
    ProjectCreate,
    ProjectOut,
    ProjectProfitRow,
    ProjectUpdate,
    RABillCreate,
    RABillOut,
    RABillUpdate,
)
from app.seed.sample_data import get_sample_bundle
from app.services.alerts import compute_alerts
from app.services.importer import (
    coerce_record,
    parse_tabular_file,
    suggest_column_mappings,
)
from app.services.portfolio_repo import (
    insert_imported_records,
    load_portfolio,
    model_to_bank_facility,
    model_to_bank_guarantee,
    model_to_project,
    model_to_ra_bill,
)

router = APIRouter()

_PENDING_IMPORTS: Dict[tuple[str, str], List[Dict[str, Any]]] = {}


class CsvConfirmRequest(BaseModel):
    entity_type: Literal["projects", "ra_bills", "bank_facilities", "bank_guarantees"]
    filename: str = ""
    column_mapping: Dict[str, Optional[str]]
    rows: Optional[List[Dict[str, Any]]] = None


@router.get("/health")
def health_check() -> Dict[str, str]:
    return {
        "status": "ok",
        "service": "BidSure API",
        "contractor": DEFAULT_CONTRACTOR_NAME,
    }


@router.post("/sample-data/load")
def load_sample_data(db: Session = Depends(get_db)) -> Dict[str, Any]:
    ensure_default_contractor(db)
    bundle = get_sample_bundle()

    db.query(BankGuaranteeModel).delete()
    db.query(RABillModel).delete()
    db.query(BankFacilityModel).delete()
    db.query(ProjectModel).delete()
    db.flush()

    for p in bundle["projects"]:
        db.add(
            ProjectModel(
                id=p.id,
                contractor_id=1,
                name=p.name,
                client_name=p.client_name,
                contract_value=p.contract_value,
                total_cost=p.total_cost,
                monthly_burn=p.monthly_burn,
                retention_pct=p.retention_pct,
                retention_held=p.retention_held,
                vendor_dues=p.vendor_dues,
                start_date=p.start_date.isoformat(),
                end_date=p.end_date.isoformat() if p.end_date else None,
                status=p.status,
            )
        )

    for b in bundle["ra_bills"]:
        db.add(
            RABillModel(
                id=b.id,
                contractor_id=1,
                project_id=b.project_id,
                project_name=b.project_name,
                bill_number=b.bill_number,
                amount=b.amount,
                retention_pct=b.retention_pct,
                raised_date=b.raised_date.isoformat(),
                due_date=b.due_date.isoformat() if b.due_date else None,
                paid_date=b.paid_date.isoformat() if b.paid_date else None,
                status=b.status,
            )
        )

    for f in bundle["bank_facilities"]:
        db.add(
            BankFacilityModel(
                id=f.id,
                contractor_id=1,
                bank_name=f.bank_name,
                facility_type=f.facility_type,
                limit_amount=f.limit_amount,
                used_amount=f.used_amount,
                cash_in_hand=f.cash_in_hand,
                interest_rate_pct=f.interest_rate_pct,
            )
        )

    for bg in bundle["bank_guarantees"]:
        db.add(
            BankGuaranteeModel(
                id=bg.id,
                contractor_id=1,
                project_id=bg.project_id,
                project_name=bg.project_name,
                bg_number=bg.bg_number,
                bank_name=bg.bank_name,
                amount=bg.amount,
                margin_pct=bg.margin_pct,
                margin_amount=bg.margin_amount,
                issue_date=bg.issue_date.isoformat(),
                expiry_date=bg.expiry_date.isoformat(),
                status=bg.status,
            )
        )

    db.commit()
    return {
        "loaded": True,
        "contractor_name": DEFAULT_CONTRACTOR_NAME,
        "projects_count": len(bundle["projects"]),
        "ra_bills_count": len(bundle["ra_bills"]),
        "bank_facilities_count": len(bundle["bank_facilities"]),
        "bank_guarantees_count": len(bundle["bank_guarantees"]),
    }


@router.get("/dashboard", response_model=DashboardSummary)
def get_dashboard(db: Session = Depends(get_db)) -> DashboardSummary:
    contractor = ensure_default_contractor(db)
    portfolio = load_portfolio(db)
    projects: List[ProjectOut] = portfolio["projects"]
    ra_bills: List[RABillOut] = portfolio["ra_bills"]
    bank_facilities: List[BankFacilityOut] = portfolio["bank_facilities"]
    bank_guarantees: List[BankGuaranteeOut] = portfolio["bank_guarantees"]

    cash_in_hand = round(sum(f.cash_in_hand for f in bank_facilities), 2)
    cc_od_limit = round(sum(f.limit_amount for f in bank_facilities if f.facility_type == "CC/OD"), 2)
    cc_od_used = round(sum(f.used_amount for f in bank_facilities if f.facility_type == "CC/OD"), 2)
    cc_od_headroom = round(max(0.0, cc_od_limit - cc_od_used), 2)

    bg_limit = round(sum(f.limit_amount for f in bank_facilities if f.facility_type == "BG"), 2)
    bg_used_fac = sum(f.used_amount for f in bank_facilities if f.facility_type == "BG")
    active_bg_total = sum(bg.amount for bg in bank_guarantees if bg.status.lower() == "active")
    bg_used = round(max(bg_used_fac, active_bg_total), 2)
    bg_headroom = round(max(0.0, bg_limit - bg_used), 2)

    pending_receivables = round(
        sum(
            b.amount
            for b in ra_bills
            if b.paid_date is None and b.status.lower() != "paid"
        ),
        2,
    )
    retention_held = round(sum(p.retention_held for p in projects), 2)
    bg_margin_blocked = round(
        sum(bg.margin_amount for bg in bank_guarantees if bg.status.lower() == "active"),
        2,
    )
    locked_cash_total = round(retention_held + bg_margin_blocked, 2)

    project_rows = []
    for p in projects:
        profit = round(p.contract_value - p.total_cost, 2)
        profit_pct = round((profit / p.contract_value) * 100.0, 2) if p.contract_value > 0 else 0.0
        project_rows.append(
            ProjectProfitRow(
                id=p.id,
                name=p.name,
                client_name=p.client_name,
                status=p.status,
                contract_value=p.contract_value,
                total_cost=p.total_cost,
                profit=profit,
                profit_pct=profit_pct,
            )
        )

    alerts = compute_alerts(projects, ra_bills, bank_facilities, bank_guarantees)

    return DashboardSummary(
        contractor_name=contractor.name,
        cash_in_hand=cash_in_hand,
        cc_od_limit=cc_od_limit,
        cc_od_used=cc_od_used,
        cc_od_headroom=cc_od_headroom,
        bg_limit=bg_limit,
        bg_used=bg_used,
        bg_headroom=bg_headroom,
        pending_receivables=pending_receivables,
        retention_held=retention_held,
        bg_margin_blocked=bg_margin_blocked,
        locked_cash_total=locked_cash_total,
        projects_count=len(projects),
        projects=project_rows,
        alert_count=len(alerts),
    )


@router.get("/alerts", response_model=List[AlertItem])
def get_alerts(db: Session = Depends(get_db)) -> List[AlertItem]:
    portfolio = load_portfolio(db)
    return compute_alerts(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=portfolio["bank_facilities"],
        bank_guarantees=portfolio["bank_guarantees"],
    )


# ---------------------------------------------------------------------------
# CSV / Excel Import with rapidfuzz column-mapping confirmation
# ---------------------------------------------------------------------------


@router.post("/import/csv", response_model=CsvMappingResponse)
async def import_csv_or_excel(
    file: UploadFile = File(...),
    entity_type: Optional[str] = Query(default=None),
    entity_type_form: Optional[str] = Form(default=None, alias="entity_type"),
    column_mapping_form: Optional[str] = Form(default=None, alias="column_mapping"),
    confirm: Optional[str] = Form(default=None),
    auto_import: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> CsvMappingResponse:
    ensure_default_contractor(db)
    filename = file.filename or "import.csv"
    content = await file.read()
    headers, rows = parse_tabular_file(filename, content)
    if not headers:
        raise HTTPException(status_code=400, detail="Uploaded CSV/Excel file has no header row.")

    chosen_entity = entity_type or entity_type_form

    # Handle explicit two-step confirmation sent via FormData on /import/csv
    if confirm and confirm.lower() in {"true", "1", "yes"} and column_mapping_form:
        try:
            col_map = json.loads(column_mapping_form)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail="Invalid column_mapping JSON") from exc
        resolved_entity = chosen_entity or "projects"
        coerced = [coerce_record(r, col_map, resolved_entity) for r in rows]
        imported_count = insert_imported_records(db, resolved_entity, coerced)
        mappings = [
            CsvColumnMapping(
                source_column=src,
                target_field=tgt,
                confidence=100.0 if tgt else 0.0,
                needs_confirmation=False,
            )
            for src, tgt in col_map.items()
        ]
        return CsvMappingResponse(
            entity_type=resolved_entity,  # type: ignore[arg-type]
            filename=filename,
            row_count=len(rows),
            mappings=mappings,
            preview_rows=rows[:5],
            imported_count=imported_count,
            requires_confirmation=False,
        )

    suggestion = suggest_column_mappings(headers, rows, entity_type=chosen_entity)
    resolved_entity = suggestion["entity_type"]
    mappings = suggestion["mappings"]
    requires_confirmation: bool = suggestion["requires_confirmation"]

    imported_count = 0
    if auto_import and not requires_confirmation and rows:
        col_map = {m.source_column: m.target_field for m in mappings}
        coerced = [coerce_record(r, col_map, resolved_entity) for r in rows]
        imported_count = insert_imported_records(db, resolved_entity, coerced)
    else:
        _PENDING_IMPORTS[(filename, resolved_entity)] = rows

    return CsvMappingResponse(
        entity_type=resolved_entity,
        filename=filename,
        row_count=len(rows),
        mappings=mappings,
        preview_rows=rows[:5],
        imported_count=imported_count,
        requires_confirmation=requires_confirmation,
    )


@router.post("/import/confirm", response_model=CsvMappingResponse)
@router.post("/import/csv/confirm", response_model=CsvMappingResponse)
def confirm_csv_import(
    payload: CsvConfirmRequest,
    db: Session = Depends(get_db),
) -> CsvMappingResponse:
    ensure_default_contractor(db)
    rows = payload.rows
    if rows is None:
        if payload.filename:
            rows = _PENDING_IMPORTS.pop((payload.filename, payload.entity_type), [])
        else:
            # Pop the latest pending import for this entity_type if filename omitted
            matching_key = next(
                (k for k in reversed(list(_PENDING_IMPORTS.keys())) if k[1] == payload.entity_type),
                None,
            )
            if matching_key is not None:
                rows = _PENDING_IMPORTS.pop(matching_key)
    if not rows:
        raise HTTPException(
            status_code=400,
            detail="No pending rows found for confirmation. Re-upload file or include rows.",
        )

    coerced = [coerce_record(r, payload.column_mapping, payload.entity_type) for r in rows]
    imported_count = insert_imported_records(db, payload.entity_type, coerced)
    mappings = [
        CsvColumnMapping(
            source_column=src,
            target_field=tgt,
            confidence=100.0 if tgt else 0.0,
            needs_confirmation=False,
        )
        for src, tgt in payload.column_mapping.items()
    ]
    return CsvMappingResponse(
        entity_type=payload.entity_type,
        filename=payload.filename or "confirmed_import.csv",
        row_count=len(rows),
        mappings=mappings,
        preview_rows=rows[:5],
        imported_count=imported_count,
        requires_confirmation=False,
    )


# ---------------------------------------------------------------------------
# Projects CRUD
# ---------------------------------------------------------------------------


@router.get("/projects", response_model=List[ProjectOut])
def list_projects(db: Session = Depends(get_db)) -> List[ProjectOut]:
    rows = db.query(ProjectModel).order_by(ProjectModel.created_at.asc()).all()
    return [model_to_project(r) for r in rows]


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)) -> ProjectOut:
    ensure_default_contractor(db)
    row = ProjectModel(
        id=new_id("proj"),
        contractor_id=1,
        name=payload.name,
        client_name=payload.client_name,
        contract_value=payload.contract_value,
        total_cost=payload.total_cost,
        monthly_burn=payload.monthly_burn,
        retention_pct=payload.retention_pct,
        retention_held=payload.retention_held,
        vendor_dues=payload.vendor_dues,
        start_date=payload.start_date.isoformat(),
        end_date=payload.end_date.isoformat() if payload.end_date else None,
        status=payload.status,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return model_to_project(row)


@router.get("/projects/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, db: Session = Depends(get_db)) -> ProjectOut:
    row = db.get(ProjectModel, project_id)
    if not row:
        raise HTTPException(status_code=404, detail="Project not found")
    return model_to_project(row)


@router.put("/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: str, payload: ProjectUpdate, db: Session = Depends(get_db)) -> ProjectOut:
    row = db.get(ProjectModel, project_id)
    if not row:
        raise HTTPException(status_code=404, detail="Project not found")
    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if key in {"start_date", "end_date"}:
            setattr(row, key, val.isoformat() if isinstance(val, date) else val)
        else:
            setattr(row, key, val)
    db.commit()
    db.refresh(row)
    return model_to_project(row)


@router.delete("/projects/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    row = db.get(ProjectModel, project_id)
    if not row:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": project_id}


# ---------------------------------------------------------------------------
# RA Bills CRUD
# ---------------------------------------------------------------------------


@router.get("/ra-bills", response_model=List[RABillOut])
def list_ra_bills(db: Session = Depends(get_db)) -> List[RABillOut]:
    rows = db.query(RABillModel).order_by(RABillModel.created_at.asc()).all()
    return [model_to_ra_bill(r) for r in rows]


@router.post("/ra-bills", response_model=RABillOut, status_code=201)
def create_ra_bill(payload: RABillCreate, db: Session = Depends(get_db)) -> RABillOut:
    ensure_default_contractor(db)
    project_name = payload.project_name
    if not project_name and payload.project_id:
        proj = db.get(ProjectModel, payload.project_id)
        if proj:
            project_name = proj.name
    row = RABillModel(
        id=new_id("ra"),
        contractor_id=1,
        project_id=payload.project_id,
        project_name=project_name,
        bill_number=payload.bill_number,
        amount=payload.amount,
        retention_pct=payload.retention_pct,
        raised_date=payload.raised_date.isoformat(),
        due_date=payload.due_date.isoformat() if payload.due_date else None,
        paid_date=payload.paid_date.isoformat() if payload.paid_date else None,
        status=payload.status,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return model_to_ra_bill(row)


@router.get("/ra-bills/{bill_id}", response_model=RABillOut)
def get_ra_bill(bill_id: str, db: Session = Depends(get_db)) -> RABillOut:
    row = db.get(RABillModel, bill_id)
    if not row:
        raise HTTPException(status_code=404, detail="RA bill not found")
    return model_to_ra_bill(row)


@router.put("/ra-bills/{bill_id}", response_model=RABillOut)
def update_ra_bill(bill_id: str, payload: RABillUpdate, db: Session = Depends(get_db)) -> RABillOut:
    row = db.get(RABillModel, bill_id)
    if not row:
        raise HTTPException(status_code=404, detail="RA bill not found")
    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if key in {"raised_date", "due_date", "paid_date"}:
            setattr(row, key, val.isoformat() if isinstance(val, date) else val)
        else:
            setattr(row, key, val)
    db.commit()
    db.refresh(row)
    return model_to_ra_bill(row)


@router.delete("/ra-bills/{bill_id}")
def delete_ra_bill(bill_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    row = db.get(RABillModel, bill_id)
    if not row:
        raise HTTPException(status_code=404, detail="RA bill not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": bill_id}


# ---------------------------------------------------------------------------
# Bank Facilities CRUD
# ---------------------------------------------------------------------------


@router.get("/bank-facilities", response_model=List[BankFacilityOut])
def list_bank_facilities(db: Session = Depends(get_db)) -> List[BankFacilityOut]:
    rows = db.query(BankFacilityModel).order_by(BankFacilityModel.created_at.asc()).all()
    return [model_to_bank_facility(r) for r in rows]


@router.post("/bank-facilities", response_model=BankFacilityOut, status_code=201)
def create_bank_facility(payload: BankFacilityCreate, db: Session = Depends(get_db)) -> BankFacilityOut:
    ensure_default_contractor(db)
    row = BankFacilityModel(
        id=new_id("fac"),
        contractor_id=1,
        bank_name=payload.bank_name,
        facility_type=payload.facility_type,
        limit_amount=payload.limit_amount,
        used_amount=payload.used_amount,
        cash_in_hand=payload.cash_in_hand,
        interest_rate_pct=payload.interest_rate_pct,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return model_to_bank_facility(row)


@router.get("/bank-facilities/{facility_id}", response_model=BankFacilityOut)
def get_bank_facility(facility_id: str, db: Session = Depends(get_db)) -> BankFacilityOut:
    row = db.get(BankFacilityModel, facility_id)
    if not row:
        raise HTTPException(status_code=404, detail="Bank facility not found")
    return model_to_bank_facility(row)


@router.put("/bank-facilities/{facility_id}", response_model=BankFacilityOut)
def update_bank_facility(
    facility_id: str, payload: BankFacilityUpdate, db: Session = Depends(get_db)
) -> BankFacilityOut:
    row = db.get(BankFacilityModel, facility_id)
    if not row:
        raise HTTPException(status_code=404, detail="Bank facility not found")
    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(row, key, val)
    db.commit()
    db.refresh(row)
    return model_to_bank_facility(row)


@router.delete("/bank-facilities/{facility_id}")
def delete_bank_facility(facility_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    row = db.get(BankFacilityModel, facility_id)
    if not row:
        raise HTTPException(status_code=404, detail="Bank facility not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": facility_id}


# ---------------------------------------------------------------------------
# Bank Guarantees CRUD
# ---------------------------------------------------------------------------


@router.get("/bank-guarantees", response_model=List[BankGuaranteeOut])
def list_bank_guarantees(db: Session = Depends(get_db)) -> List[BankGuaranteeOut]:
    rows = db.query(BankGuaranteeModel).order_by(BankGuaranteeModel.created_at.asc()).all()
    return [model_to_bank_guarantee(r) for r in rows]


@router.post("/bank-guarantees", response_model=BankGuaranteeOut, status_code=201)
def create_bank_guarantee(payload: BankGuaranteeCreate, db: Session = Depends(get_db)) -> BankGuaranteeOut:
    ensure_default_contractor(db)
    margin_amount = payload.margin_amount
    if margin_amount == 0.0 and payload.amount > 0 and payload.margin_pct > 0:
        margin_amount = round(payload.amount * (payload.margin_pct / 100.0), 2)
    row = BankGuaranteeModel(
        id=new_id("bg"),
        contractor_id=1,
        project_id=payload.project_id,
        project_name=payload.project_name,
        bg_number=payload.bg_number,
        bank_name=payload.bank_name,
        amount=payload.amount,
        margin_pct=payload.margin_pct,
        margin_amount=margin_amount,
        issue_date=payload.issue_date.isoformat(),
        expiry_date=payload.expiry_date.isoformat(),
        status=payload.status,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return model_to_bank_guarantee(row)


@router.get("/bank-guarantees/{bg_id}", response_model=BankGuaranteeOut)
def get_bank_guarantee(bg_id: str, db: Session = Depends(get_db)) -> BankGuaranteeOut:
    row = db.get(BankGuaranteeModel, bg_id)
    if not row:
        raise HTTPException(status_code=404, detail="Bank guarantee not found")
    return model_to_bank_guarantee(row)


@router.put("/bank-guarantees/{bg_id}", response_model=BankGuaranteeOut)
def update_bank_guarantee(
    bg_id: str, payload: BankGuaranteeUpdate, db: Session = Depends(get_db)
) -> BankGuaranteeOut:
    row = db.get(BankGuaranteeModel, bg_id)
    if not row:
        raise HTTPException(status_code=404, detail="Bank guarantee not found")
    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if key in {"issue_date", "expiry_date"}:
            setattr(row, key, val.isoformat() if isinstance(val, date) else val)
        else:
            setattr(row, key, val)
    db.commit()
    db.refresh(row)
    return model_to_bank_guarantee(row)


@router.delete("/bank-guarantees/{bg_id}")
def delete_bank_guarantee(bg_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    row = db.get(BankGuaranteeModel, bg_id)
    if not row:
        raise HTTPException(status_code=404, detail="Bank guarantee not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": bg_id}
