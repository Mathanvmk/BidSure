from __future__ import annotations

import json
from datetime import date
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import DEFAULT_CONTRACTOR_NAME
from app.db import (
    AlertDismissalModel,
    BankFacilityModel,
    BankGuaranteeModel,
    ContractorModel,
    DecisionModel,
    ProjectModel,
    RABillModel,
    ScenarioModel,
    TenderFieldModel,
    TenderModel,
    UserModel,
    get_db,
    new_id,
)
from app.services.auth import get_current_contractor, get_current_user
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
from app.services.alerts import compute_alerts
from app.services.importer import (
    coerce_record,
    parse_tabular_file,
    suggest_column_mappings,
)
from app.services.portfolio_repo import (
    build_data_readiness,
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


class CompanySettingsPayload(BaseModel):
    company_name: str
    contractor_type: Optional[str] = None
    gstin: Optional[str] = None
    city: Optional[str] = None


@router.get("/settings")
def get_company_settings(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    contractor = get_current_contractor(user, db)
    return {
        "company_name": contractor.name,
        "contractor_type": contractor.contractor_type or "",
        "gstin": contractor.gstin or "",
        "city": contractor.city or "",
        "email": user.email,
        "full_name": user.full_name,
    }


@router.put("/settings")
def update_company_settings(
    payload: CompanySettingsPayload,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    name = payload.company_name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Company name cannot be empty.")
    contractor = get_current_contractor(user, db)
    contractor.name = name
    if payload.contractor_type is not None:
        contractor.contractor_type = payload.contractor_type.strip()
    if payload.gstin is not None:
        contractor.gstin = payload.gstin.strip()
    if payload.city is not None:
        contractor.city = payload.city.strip()
    db.commit()
    db.refresh(contractor)
    return {
        "company_name": contractor.name,
        "contractor_type": contractor.contractor_type or "",
        "gstin": contractor.gstin or "",
        "city": contractor.city or "",
        "email": user.email,
        "full_name": user.full_name,
    }


@router.post("/data/reset")
def reset_all_data(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    contractor = get_current_contractor(user, db)
    cid = contractor.id
    tender_ids = [
        t.id for t in db.query(TenderModel.id).filter(TenderModel.contractor_id == cid).all()
    ]
    if tender_ids:
        db.query(DecisionModel).filter(DecisionModel.tender_id.in_(tender_ids)).delete(
            synchronize_session=False
        )
        db.query(ScenarioModel).filter(ScenarioModel.tender_id.in_(tender_ids)).delete(
            synchronize_session=False
        )
        db.query(TenderFieldModel).filter(TenderFieldModel.tender_id.in_(tender_ids)).delete(
            synchronize_session=False
        )
    db.query(DecisionModel).filter(DecisionModel.contractor_id == cid).delete(synchronize_session=False)
    db.query(TenderModel).filter(TenderModel.contractor_id == cid).delete(synchronize_session=False)
    db.query(AlertDismissalModel).filter(AlertDismissalModel.contractor_id == cid).delete(
        synchronize_session=False
    )
    db.query(BankGuaranteeModel).filter(BankGuaranteeModel.contractor_id == cid).delete(
        synchronize_session=False
    )
    db.query(RABillModel).filter(RABillModel.contractor_id == cid).delete(synchronize_session=False)
    db.query(BankFacilityModel).filter(BankFacilityModel.contractor_id == cid).delete(
        synchronize_session=False
    )
    db.query(ProjectModel).filter(ProjectModel.contractor_id == cid).delete(synchronize_session=False)
    contractor.onboarding_completed = False
    contractor.onboarding_step = 1
    db.commit()
    return {"reset": True, "company_name": contractor.name}


def _active_alerts_for_contractor(
    db: Session,
    contractor_id: int,
    include_dismissed: bool = False,
) -> List[AlertItem]:
    portfolio = load_portfolio(db, contractor_id=contractor_id)
    raw_alerts = compute_alerts(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=portfolio["bank_facilities"],
        bank_guarantees=portfolio["bank_guarantees"],
    )
    current_keys = {a.key or f"{a.category}:{a.entity_id}" for a in raw_alerts}
    dismissals = (
        db.query(AlertDismissalModel)
        .filter(
            AlertDismissalModel.contractor_id == contractor_id,
            AlertDismissalModel.resolved == False,  # noqa: E712
        )
        .all()
    )
    changed = False
    active_dismissed: set[str] = set()
    for row in dismissals:
        if row.alert_key not in current_keys:
            row.resolved = True
            changed = True
        else:
            active_dismissed.add(row.alert_key)
    if changed:
        db.commit()

    out: List[AlertItem] = []
    for alert in raw_alerts:
        key = alert.key or f"{alert.category}:{alert.entity_id}"
        is_dismissed = key in active_dismissed
        if is_dismissed and not include_dismissed:
            continue
        out.append(alert.model_copy(update={"key": key, "dismissed": is_dismissed}))
    return out


@router.get("/dashboard", response_model=DashboardSummary)
def get_dashboard(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardSummary:
    contractor = get_current_contractor(user, db)
    cid = contractor.id
    portfolio = load_portfolio(db, contractor_id=cid)
    projects: List[ProjectOut] = portfolio["projects"]
    ra_bills: List[RABillOut] = portfolio["ra_bills"]
    bank_facilities: List[BankFacilityOut] = portfolio["bank_facilities"]
    bank_guarantees: List[BankGuaranteeOut] = portfolio["bank_guarantees"]

    cash_in_hand = round(sum(f.cash_in_hand for f in bank_facilities), 2)
    cc_od_limit_provided = any(f.facility_type == "CC/OD" for f in bank_facilities)
    cc_od_limit = round(sum(f.limit_amount for f in bank_facilities if f.facility_type == "CC/OD"), 2)
    cc_od_used = round(sum(f.used_amount for f in bank_facilities if f.facility_type == "CC/OD"), 2)
    cc_od_headroom = round(max(0.0, cc_od_limit - cc_od_used), 2) if cc_od_limit_provided else 0.0

    bg_limit_provided = any(f.facility_type == "BG" for f in bank_facilities)
    bg_limit = round(sum(f.limit_amount for f in bank_facilities if f.facility_type == "BG"), 2)
    bg_used_fac = sum(f.used_amount for f in bank_facilities if f.facility_type == "BG")
    active_bg_total = sum(bg.amount for bg in bank_guarantees if bg.status.lower() == "active")
    bg_used = round(max(bg_used_fac, active_bg_total), 2)
    bg_headroom = round(max(0.0, bg_limit - bg_used), 2) if bg_limit_provided else 0.0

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

    alerts = _active_alerts_for_contractor(db, cid, include_dismissed=False)
    readiness = build_data_readiness(db, contractor_id=cid)
    bank_item = next((i for i in readiness.items if i.key == "bank_facilities"), None)
    data_as_of = (bank_item.last_updated if bank_item and bank_item.last_updated else readiness.as_of_date)

    return DashboardSummary(
        contractor_name=contractor.name,
        cash_in_hand=cash_in_hand,
        cc_od_limit=cc_od_limit,
        cc_od_used=cc_od_used,
        cc_od_headroom=cc_od_headroom,
        cc_od_limit_provided=cc_od_limit_provided,
        bg_limit=bg_limit,
        bg_used=bg_used,
        bg_headroom=bg_headroom,
        bg_limit_provided=bg_limit_provided,
        pending_receivables=pending_receivables,
        retention_held=retention_held,
        bg_margin_blocked=bg_margin_blocked,
        locked_cash_total=locked_cash_total,
        projects_count=len(projects),
        projects=project_rows,
        alert_count=len(alerts),
        data_as_of=data_as_of,
        data_readiness=readiness,
    )


@router.get("/alerts", response_model=List[AlertItem])
def get_alerts(
    include_dismissed: bool = Query(default=False),
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[AlertItem]:
    return _active_alerts_for_contractor(
        db,
        contractor_id=user.contractor_id,
        include_dismissed=include_dismissed,
    )


@router.post("/alerts/dismiss-all")
def dismiss_all_alerts(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cid = user.contractor_id
    active = _active_alerts_for_contractor(db, cid, include_dismissed=False)
    count = 0
    for alert in active:
        key = alert.key or f"{alert.category}:{alert.entity_id}"
        existing = (
            db.query(AlertDismissalModel)
            .filter(
                AlertDismissalModel.contractor_id == cid,
                AlertDismissalModel.alert_key == key,
                AlertDismissalModel.resolved == False,  # noqa: E712
            )
            .first()
        )
        if existing is None:
            db.add(
                AlertDismissalModel(
                    id=new_id("adism"),
                    contractor_id=cid,
                    alert_key=key,
                )
            )
            count += 1
    db.commit()
    return {"dismissed_count": count}


@router.post("/alerts/{alert_key:path}/dismiss")
def dismiss_alert(
    alert_key: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cid = user.contractor_id
    existing = (
        db.query(AlertDismissalModel)
        .filter(
            AlertDismissalModel.contractor_id == cid,
            AlertDismissalModel.alert_key == alert_key,
            AlertDismissalModel.resolved == False,  # noqa: E712
        )
        .first()
    )
    if existing is None:
        db.add(
            AlertDismissalModel(
                id=new_id("adism"),
                contractor_id=cid,
                alert_key=alert_key,
            )
        )
        db.commit()
    return {"dismissed": True, "alert_key": alert_key}


@router.post("/alerts/{alert_key:path}/restore")
def restore_alert(
    alert_key: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cid = user.contractor_id
    rows = (
        db.query(AlertDismissalModel)
        .filter(
            AlertDismissalModel.contractor_id == cid,
            AlertDismissalModel.alert_key == alert_key,
            AlertDismissalModel.resolved == False,  # noqa: E712
        )
        .all()
    )
    for r in rows:
        db.delete(r)
    db.commit()
    return {"restored": True, "alert_key": alert_key}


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
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CsvMappingResponse:
    cid = user.contractor_id
    filename = file.filename or "import.csv"
    content = await file.read()
    try:
        headers, rows = parse_tabular_file(filename, content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not headers:
        raise HTTPException(status_code=400, detail="Uploaded file has no header row or recognizable columns.")
    if not rows:
        raise HTTPException(status_code=400, detail="Uploaded file contains headers but no data rows.")

    chosen_entity = entity_type or entity_type_form

    # Handle explicit two-step confirmation sent via FormData on /import/csv
    if confirm and confirm.lower() in {"true", "1", "yes"} and column_mapping_form:
        try:
            col_map = json.loads(column_mapping_form)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail="Invalid column_mapping JSON") from exc
        resolved_entity = chosen_entity or "projects"
        coerced = [coerce_record(r, col_map, resolved_entity) for r in rows]
        imported_count = insert_imported_records(db, resolved_entity, coerced, contractor_id=cid)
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
        imported_count = insert_imported_records(db, resolved_entity, coerced, contractor_id=cid)
    else:
        _PENDING_IMPORTS[(f"{cid}:{filename}", resolved_entity)] = rows

    return CsvMappingResponse(
        entity_type=resolved_entity,
        filename=filename,
        row_count=len(rows),
        mappings=mappings,
        preview_rows=rows[:5],
        imported_count=imported_count,
        requires_confirmation=requires_confirmation,
        available_target_fields=suggestion.get("available_target_fields", []),
    )


@router.post("/import/confirm", response_model=CsvMappingResponse)
@router.post("/import/csv/confirm", response_model=CsvMappingResponse)
def confirm_csv_import(
    payload: CsvConfirmRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CsvMappingResponse:
    cid = user.contractor_id
    rows = payload.rows
    if rows is None:
        if payload.filename:
            rows = _PENDING_IMPORTS.pop((f"{cid}:{payload.filename}", payload.entity_type), [])
        else:
            # Pop the latest pending import for this entity_type if filename omitted
            matching_key = next(
                (
                    k
                    for k in reversed(list(_PENDING_IMPORTS.keys()))
                    if k[0].startswith(f"{cid}:") and k[1] == payload.entity_type
                ),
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
    imported_count = insert_imported_records(db, payload.entity_type, coerced, contractor_id=cid)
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
def list_projects(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ProjectOut]:
    rows = (
        db.query(ProjectModel)
        .filter(ProjectModel.contractor_id == user.contractor_id)
        .order_by(ProjectModel.created_at.asc())
        .all()
    )
    return [model_to_project(r) for r in rows]


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(
    payload: ProjectCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectOut:
    row = ProjectModel(
        id=new_id("proj"),
        contractor_id=user.contractor_id,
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
def get_project(
    project_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectOut:
    row = db.get(ProjectModel, project_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Project not found")
    return model_to_project(row)


@router.put("/projects/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: str,
    payload: ProjectUpdate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectOut:
    row = db.get(ProjectModel, project_id)
    if not row or row.contractor_id != user.contractor_id:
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
def delete_project(
    project_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    row = db.get(ProjectModel, project_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": project_id}


# ---------------------------------------------------------------------------
# RA Bills CRUD
# ---------------------------------------------------------------------------


@router.get("/ra-bills", response_model=List[RABillOut])
def list_ra_bills(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[RABillOut]:
    rows = (
        db.query(RABillModel)
        .filter(RABillModel.contractor_id == user.contractor_id)
        .order_by(RABillModel.created_at.asc())
        .all()
    )
    return [model_to_ra_bill(r) for r in rows]


@router.post("/ra-bills", response_model=RABillOut, status_code=201)
def create_ra_bill(
    payload: RABillCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RABillOut:
    project_name = payload.project_name
    if not project_name and payload.project_id:
        proj = db.get(ProjectModel, payload.project_id)
        if proj and proj.contractor_id == user.contractor_id:
            project_name = proj.name
    row = RABillModel(
        id=new_id("ra"),
        contractor_id=user.contractor_id,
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
def get_ra_bill(
    bill_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RABillOut:
    row = db.get(RABillModel, bill_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="RA bill not found")
    return model_to_ra_bill(row)


@router.put("/ra-bills/{bill_id}", response_model=RABillOut)
def update_ra_bill(
    bill_id: str,
    payload: RABillUpdate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RABillOut:
    row = db.get(RABillModel, bill_id)
    if not row or row.contractor_id != user.contractor_id:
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
def delete_ra_bill(
    bill_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    row = db.get(RABillModel, bill_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="RA bill not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": bill_id}


# ---------------------------------------------------------------------------
# Bank Facilities CRUD
# ---------------------------------------------------------------------------


@router.get("/bank-facilities", response_model=List[BankFacilityOut])
def list_bank_facilities(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[BankFacilityOut]:
    rows = (
        db.query(BankFacilityModel)
        .filter(BankFacilityModel.contractor_id == user.contractor_id)
        .order_by(BankFacilityModel.created_at.asc())
        .all()
    )
    return [model_to_bank_facility(r) for r in rows]


@router.post("/bank-facilities", response_model=BankFacilityOut, status_code=201)
def create_bank_facility(
    payload: BankFacilityCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BankFacilityOut:
    row = BankFacilityModel(
        id=new_id("fac"),
        contractor_id=user.contractor_id,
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
def get_bank_facility(
    facility_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BankFacilityOut:
    row = db.get(BankFacilityModel, facility_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Bank facility not found")
    return model_to_bank_facility(row)


@router.put("/bank-facilities/{facility_id}", response_model=BankFacilityOut)
def update_bank_facility(
    facility_id: str,
    payload: BankFacilityUpdate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BankFacilityOut:
    row = db.get(BankFacilityModel, facility_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Bank facility not found")
    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(row, key, val)
    db.commit()
    db.refresh(row)
    return model_to_bank_facility(row)


@router.delete("/bank-facilities/{facility_id}")
def delete_bank_facility(
    facility_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    row = db.get(BankFacilityModel, facility_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Bank facility not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": facility_id}


# ---------------------------------------------------------------------------
# Bank Guarantees CRUD
# ---------------------------------------------------------------------------


@router.get("/bank-guarantees", response_model=List[BankGuaranteeOut])
def list_bank_guarantees(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[BankGuaranteeOut]:
    rows = (
        db.query(BankGuaranteeModel)
        .filter(BankGuaranteeModel.contractor_id == user.contractor_id)
        .order_by(BankGuaranteeModel.created_at.asc())
        .all()
    )
    return [model_to_bank_guarantee(r) for r in rows]


@router.post("/bank-guarantees", response_model=BankGuaranteeOut, status_code=201)
def create_bank_guarantee(
    payload: BankGuaranteeCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BankGuaranteeOut:
    margin_amount = payload.margin_amount
    if margin_amount == 0.0 and payload.amount > 0 and payload.margin_pct > 0:
        margin_amount = round(payload.amount * (payload.margin_pct / 100.0), 2)
    row = BankGuaranteeModel(
        id=new_id("bg"),
        contractor_id=user.contractor_id,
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
def get_bank_guarantee(
    bg_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BankGuaranteeOut:
    row = db.get(BankGuaranteeModel, bg_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Bank guarantee not found")
    return model_to_bank_guarantee(row)


@router.put("/bank-guarantees/{bg_id}", response_model=BankGuaranteeOut)
def update_bank_guarantee(
    bg_id: str,
    payload: BankGuaranteeUpdate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BankGuaranteeOut:
    row = db.get(BankGuaranteeModel, bg_id)
    if not row or row.contractor_id != user.contractor_id:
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
def delete_bank_guarantee(
    bg_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    row = db.get(BankGuaranteeModel, bg_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Bank guarantee not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": bg_id}
