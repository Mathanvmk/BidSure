from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import KEY_REQUIRED_TENDER_FIELDS
from app.db import (
    DecisionModel,
    ScenarioModel,
    TenderFieldModel,
    TenderModel,
    UserModel,
    get_db,
    new_id,
    save_uploaded_file,
)
from app.services.auth import get_current_contractor, get_current_user
from app.engine.financial_engine import (
    compute_close_gap,
    find_max_safe_contract_value,
    run_fix_it,
    run_simulation,
    with_facility_additions,
)
from app.schemas import (
    Assumptions,
    CloseGapResult,
    DecisionRecord,
    DecisionSaveRequest,
    FixItRequest,
    FixItResponse,
    ReverseSimulationResult,
    ScenarioParams,
    SimulationRequest,
    SimulationResult,
    TenderField,
    TenderFieldsUpdate,
    TenderOut,
)
from app.services.extractor import _format_display_value, extract_tender_fields
from app.services.pdf_report import generate_decision_report_pdf
from app.services.portfolio_repo import (
    build_data_readiness,
    load_portfolio,
    model_to_decision_record,
    model_to_tender_field,
    model_to_tender_out,
)

router = APIRouter()


class DecisionUpdateRequest(BaseModel):
    notes: Optional[str] = None
    ca_verified: Optional[bool] = None


def _resolve_tender_fields(
    db: Session,
    tender_id: Optional[str],
    inline_fields: Optional[List[TenderField]],
    contractor_id: int,
) -> List[TenderField]:
    if inline_fields:
        return inline_fields
    if tender_id:
        tender = db.get(TenderModel, tender_id)
        if not tender or tender.contractor_id != contractor_id:
            raise HTTPException(status_code=404, detail="Tender not found")
        ordered = sorted(tender.fields, key=lambda f: f.sort_order)
        return [model_to_tender_field(f) for f in ordered]
    raise HTTPException(
        status_code=400,
        detail="Either tender_id or tender_fields must be provided.",
    )


@router.post("/tender/upload", response_model=TenderOut, status_code=201)
async def upload_tender_pdf(
    file: UploadFile = File(...),
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TenderOut:
    filename = file.filename or "tender.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported for tender upload.")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded PDF is empty.")

    file_path, storage_url = save_uploaded_file(filename, content)

    try:
        ext = extract_tender_fields(file_path, filename=filename)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse PDF: {exc}") from exc

    tender_id = new_id("tender")
    tender_row = TenderModel(
        id=tender_id,
        contractor_id=user.contractor_id,
        filename=filename,
        title=ext.title,
        client_name=ext.client_name,
        file_path=file_path,
        storage_url=storage_url,
        page_count=len(ext.pages),
        pages_json=json.dumps([p.model_dump() for p in ext.pages]),
        extraction_source=ext.extraction_source,
        extraction_warning=ext.extraction_warning,
        is_scanned=ext.is_scanned,
        manual_entry_required=ext.manual_entry_required,
    )
    db.add(tender_row)
    db.flush()

    for idx, field in enumerate(ext.fields):
        db.add(
            TenderFieldModel(
                id=new_id("tf"),
                tender_id=tender_id,
                field_name=field.field_name,
                label=field.label,
                value_json=json.dumps(field.value),
                display_value=field.display_value,
                unit=field.unit,
                source_quote=field.source_quote,
                page=field.page,
                clause_label=field.clause_label,
                status=field.status,
                verified=field.verified,
                kind=field.kind,
                match_score=field.match_score,
                required=field.required,
                alternative_value_json=json.dumps(field.alternative_value),
                alternative_display=field.alternative_display,
                is_derived=field.is_derived,
                sort_order=idx,
            )
        )

    db.commit()
    db.refresh(tender_row)
    return model_to_tender_out(tender_row)


@router.get("/tender/latest", response_model=TenderOut)
def get_latest_tender(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TenderOut:
    tender = (
        db.query(TenderModel)
        .filter(TenderModel.contractor_id == user.contractor_id)
        .order_by(TenderModel.uploaded_at.desc())
        .first()
    )
    if not tender:
        raise HTTPException(status_code=404, detail="No tenders evaluated yet")
    return model_to_tender_out(tender)


@router.get("/tender/{tender_id}", response_model=TenderOut)
def get_tender(
    tender_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TenderOut:
    tender = db.get(TenderModel, tender_id)
    if not tender or tender.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Tender not found")
    return model_to_tender_out(tender)


@router.get("/tender/{tender_id}/pdf")
def get_tender_pdf(
    tender_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    tender = db.get(TenderModel, tender_id)
    if not tender or tender.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Tender not found")
    pdf_path = Path(tender.file_path)
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="PDF file not found on server")
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{tender.filename}"'},
    )


@router.put("/tender/{tender_id}/fields", response_model=TenderOut)
def update_tender_fields(
    tender_id: str,
    payload: TenderFieldsUpdate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TenderOut:
    tender = db.get(TenderModel, tender_id)
    if not tender or tender.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Tender not found")

    existing_by_name = {f.field_name: f for f in tender.fields}
    next_order = len(tender.fields)

    for incoming in payload.fields:
        display_val = incoming.display_value or _format_display_value(incoming.field_name, incoming.value)
        if incoming.field_name in existing_by_name:
            row = existing_by_name[incoming.field_name]
            row.label = incoming.label or row.label
            row.value_json = json.dumps(incoming.value)
            row.display_value = display_val
            row.unit = incoming.unit or row.unit
            row.source_quote = incoming.source_quote
            row.page = incoming.page
            row.clause_label = incoming.clause_label or row.clause_label
            row.status = incoming.status
            row.verified = incoming.verified
            row.kind = incoming.kind
            row.match_score = incoming.match_score
            row.required = incoming.required or (incoming.field_name in KEY_REQUIRED_TENDER_FIELDS)
            row.alternative_value_json = json.dumps(incoming.alternative_value)
            row.alternative_display = incoming.alternative_display
            row.is_derived = incoming.is_derived
        else:
            db.add(
                TenderFieldModel(
                    id=new_id("tf"),
                    tender_id=tender_id,
                    field_name=incoming.field_name,
                    label=incoming.label or incoming.field_name,
                    value_json=json.dumps(incoming.value),
                    display_value=display_val,
                    unit=incoming.unit,
                    source_quote=incoming.source_quote,
                    page=incoming.page,
                    clause_label=incoming.clause_label,
                    status=incoming.status,
                    verified=incoming.verified,
                    kind=incoming.kind,
                    match_score=incoming.match_score,
                    required=incoming.required or (incoming.field_name in KEY_REQUIRED_TENDER_FIELDS),
                    alternative_value_json=json.dumps(incoming.alternative_value),
                    alternative_display=incoming.alternative_display,
                    is_derived=incoming.is_derived,
                    sort_order=next_order,
                )
            )
            next_order += 1

    db.commit()
    db.refresh(tender)
    return model_to_tender_out(tender)


@router.post("/simulate", response_model=SimulationResult)
def simulate_tender(
    req: SimulationRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SimulationResult:
    cid = user.contractor_id
    portfolio = load_portfolio(db, contractor_id=cid)
    tender_fields = _resolve_tender_fields(db, req.tender_id, req.tender_fields, contractor_id=cid)
    facilities = with_facility_additions(
        portfolio["bank_facilities"],
        additional_cc_od_limit=req.additional_cc_od_limit,
        additional_bg_limit=req.additional_bg_limit,
    )

    result = run_simulation(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=facilities,
        bank_guarantees=portfolio["bank_guarantees"],
        tender_fields=tender_fields,
        assumptions=req.assumptions,
        scenario=req.scenario,
    )
    result.data_readiness = build_data_readiness(db, as_of=req.scenario.as_of_date, contractor_id=cid)

    if req.tender_id:
        tender = db.get(TenderModel, req.tender_id)
        if tender and tender.contractor_id == cid:
            db.add(
                ScenarioModel(
                    id=new_id("scen"),
                    tender_id=req.tender_id,
                    name=f"Delay {req.scenario.delay_days}d / Overrun {req.scenario.cost_overrun_pct}%",
                    delay_days=req.scenario.delay_days,
                    cost_overrun_pct=req.scenario.cost_overrun_pct,
                    assumptions_json=req.assumptions.model_dump_json(),
                    result_json=result.model_dump_json(),
                )
            )
            db.commit()

    return result


@router.post("/simulate/reverse", response_model=ReverseSimulationResult)
def simulate_reverse(
    req: SimulationRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReverseSimulationResult:
    cid = user.contractor_id
    portfolio = load_portfolio(db, contractor_id=cid)
    tender_fields = _resolve_tender_fields(db, req.tender_id, req.tender_fields, contractor_id=cid)
    return find_max_safe_contract_value(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=portfolio["bank_facilities"],
        bank_guarantees=portfolio["bank_guarantees"],
        tender_fields=tender_fields,
        assumptions=req.assumptions,
        scenario=req.scenario,
    )


@router.post("/simulate/fix", response_model=FixItResponse)
def simulate_fix_it(
    req: FixItRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FixItResponse:
    cid = user.contractor_id
    portfolio = load_portfolio(db, contractor_id=cid)
    tender_fields = _resolve_tender_fields(db, req.tender_id, req.tender_fields, contractor_id=cid)
    return run_fix_it(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=portfolio["bank_facilities"],
        bank_guarantees=portfolio["bank_guarantees"],
        tender_fields=tender_fields,
        assumptions=req.assumptions,
        scenario=req.scenario,
        changes=req.changes,
    )


@router.post("/simulate/close-gap", response_model=CloseGapResult)
def simulate_close_gap(
    req: SimulationRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CloseGapResult:
    cid = user.contractor_id
    portfolio = load_portfolio(db, contractor_id=cid)
    tender_fields = _resolve_tender_fields(db, req.tender_id, req.tender_fields, contractor_id=cid)
    facilities = with_facility_additions(
        portfolio["bank_facilities"],
        additional_cc_od_limit=req.additional_cc_od_limit,
        additional_bg_limit=req.additional_bg_limit,
    )
    return compute_close_gap(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=facilities,
        bank_guarantees=portfolio["bank_guarantees"],
        tender_fields=tender_fields,
        assumptions=req.assumptions,
        scenario=req.scenario,
    )


@router.get("/decisions", response_model=List[DecisionRecord])
def list_decisions(
    outcome: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DecisionRecord]:
    query = db.query(DecisionModel).filter(DecisionModel.contractor_id == user.contractor_id)
    if outcome and outcome.upper() != "ALL":
        query = query.filter(DecisionModel.outcome == outcome.upper())
    rows = query.order_by(DecisionModel.saved_at.desc()).all()
    records = [model_to_decision_record(r) for r in rows]
    if q and q.strip():
        needle = q.strip().lower()
        records = [
            rec
            for rec in records
            if needle in rec.tender_title.lower()
            or needle in rec.notes.lower()
            or needle in rec.outcome.lower()
        ]
    return records


@router.get("/decisions/{decision_id}", response_model=DecisionRecord)
def get_decision_by_id(
    decision_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DecisionRecord:
    row = db.get(DecisionModel, decision_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Decision snapshot not found")
    return model_to_decision_record(row)


@router.patch("/decisions/{decision_id}", response_model=DecisionRecord)
def update_decision_snapshot(
    decision_id: str,
    payload: DecisionUpdateRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DecisionRecord:
    row = db.get(DecisionModel, decision_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Decision snapshot not found")
    if payload.notes is not None:
        row.notes = payload.notes
    if payload.ca_verified is not None:
        row.ca_verified = payload.ca_verified
    db.commit()
    db.refresh(row)
    return model_to_decision_record(row)


@router.delete("/decisions/{decision_id}")
def delete_decision_snapshot(
    decision_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    row = db.get(DecisionModel, decision_id)
    if not row or row.contractor_id != user.contractor_id:
        raise HTTPException(status_code=404, detail="Decision snapshot not found")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": decision_id}


@router.get("/decision/{tender_id}", response_model=DecisionRecord)
def get_decision(
    tender_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DecisionRecord:
    row = (
        db.query(DecisionModel)
        .filter(
            DecisionModel.tender_id == tender_id,
            DecisionModel.contractor_id == user.contractor_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="No saved decision found for this tender")
    return model_to_decision_record(row)


@router.post("/decision/{tender_id}/save", response_model=DecisionRecord)
def save_decision(
    tender_id: str,
    payload: DecisionSaveRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DecisionRecord:
    contractor = get_current_contractor(user, db)
    tender = db.get(TenderModel, tender_id)
    if not tender or tender.contractor_id != contractor.id:
        raise HTTPException(status_code=404, detail="Tender not found")

    tender_out = model_to_tender_out(tender)
    contract_val = 0.0
    for f in tender_out.fields:
        if f.field_name == "contract_value" and f.value is not None:
            try:
                contract_val = float(f.value)
            except Exception:
                contract_val = 0.0
            break
    fields_json = json.dumps([f.model_dump(mode="json") for f in tender_out.fields])
    readiness = payload.simulation_result.data_readiness or build_data_readiness(
        db, as_of=payload.scenario.as_of_date, contractor_id=contractor.id
    )
    readiness_json = readiness.model_dump_json()

    existing = (
        db.query(DecisionModel)
        .filter(
            DecisionModel.tender_id == tender_id,
            DecisionModel.contractor_id == contractor.id,
        )
        .first()
    )
    if existing:
        existing.tender_title = tender.title
        existing.company_name = contractor.name
        existing.contract_value = contract_val
        existing.outcome = payload.simulation_result.outcome
        existing.ca_verified = payload.ca_verified
        existing.notes = payload.notes
        existing.assumptions_json = payload.assumptions.model_dump_json()
        existing.scenario_json = payload.scenario.model_dump_json()
        existing.tender_fields_json = fields_json
        existing.data_readiness_json = readiness_json
        existing.result_json = payload.simulation_result.model_dump_json()
        db.commit()
        db.refresh(existing)
        return model_to_decision_record(existing)

    row = DecisionModel(
        id=new_id("dec"),
        contractor_id=contractor.id,
        tender_id=tender_id,
        tender_title=tender.title,
        company_name=contractor.name,
        contract_value=contract_val,
        outcome=payload.simulation_result.outcome,
        ca_verified=payload.ca_verified,
        notes=payload.notes,
        assumptions_json=payload.assumptions.model_dump_json(),
        scenario_json=payload.scenario.model_dump_json(),
        tender_fields_json=fields_json,
        data_readiness_json=readiness_json,
        result_json=payload.simulation_result.model_dump_json(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return model_to_decision_record(row)


@router.get("/report/{tender_id}/pdf")
def export_report_pdf(
    tender_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    contractor = get_current_contractor(user, db)
    tender = db.get(TenderModel, tender_id)
    if not tender or tender.contractor_id != contractor.id:
        raise HTTPException(status_code=404, detail="Tender not found")

    tender_out = model_to_tender_out(tender)
    decision_row = (
        db.query(DecisionModel)
        .filter(
            DecisionModel.tender_id == tender_id,
            DecisionModel.contractor_id == contractor.id,
        )
        .first()
    )

    portfolio = load_portfolio(db, contractor_id=contractor.id)
    if decision_row:
        sim_dict = json.loads(decision_row.result_json)
        assumptions_obj = Assumptions.model_validate_json(decision_row.assumptions_json)
        scenario_obj = ScenarioParams.model_validate_json(decision_row.scenario_json)
        decision_dict: Optional[Dict[str, Any]] = {
            "outcome": decision_row.outcome,
            "ca_verified": decision_row.ca_verified,
            "notes": decision_row.notes,
        }
        snapshot_company = decision_row.company_name or contractor.name
    else:
        assumptions_obj = Assumptions()
        scenario_obj = ScenarioParams()
        sim_res = run_simulation(
            projects=portfolio["projects"],
            ra_bills=portfolio["ra_bills"],
            bank_facilities=portfolio["bank_facilities"],
            bank_guarantees=portfolio["bank_guarantees"],
            tender_fields=tender_out.fields,
            assumptions=assumptions_obj,
            scenario=scenario_obj,
        )
        sim_dict = sim_res.model_dump(mode="json")
        decision_dict = {"outcome": sim_res.outcome, "ca_verified": False}
        snapshot_company = contractor.name

    rev_res = find_max_safe_contract_value(
        projects=portfolio["projects"],
        ra_bills=portfolio["ra_bills"],
        bank_facilities=portfolio["bank_facilities"],
        bank_guarantees=portfolio["bank_guarantees"],
        tender_fields=tender_out.fields,
        assumptions=assumptions_obj,
        scenario=scenario_obj,
    )
    if decision_dict is not None:
        decision_dict["max_safe_contract_value"] = rev_res.max_safe_contract_value

    pdf_bytes = generate_decision_report_pdf(
        contractor={"name": snapshot_company, "gstin": contractor.gstin, "city": contractor.city},
        tender={"id": tender.id, "title": tender.title, "filename": tender.filename},
        fields=[f.model_dump(mode="json") for f in tender_out.fields],
        simulation=sim_dict,
        decision=decision_dict,
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="bidsure_report_{tender_id}.pdf"'},
    )
