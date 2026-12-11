from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import DEFAULT_CONTRACTOR_NAME
from app.db import (
    BankFacilityModel,
    BankGuaranteeModel,
    ContractorModel,
    ProjectModel,
    RABillModel,
    SessionModel,
    UserModel,
    get_db,
    new_id,
)
from app.services.auth import (
    create_session,
    extract_bearer_token,
    get_current_contractor,
    get_current_user,
    hash_password,
    verify_password,
)
from app.services.portfolio_repo import build_data_readiness

router = APIRouter()

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class SignupRequest(BaseModel):
    full_name: str = Field(min_length=1)
    company_name: str = Field(min_length=1)
    email: str = Field(min_length=3)
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    email: str
    password: str
    remember_me: bool = True


class ForgotPasswordRequest(BaseModel):
    email: str


class OnboardingUpdateRequest(BaseModel):
    company_name: Optional[str] = None
    contractor_type: Optional[str] = None
    gstin: Optional[str] = None
    city: Optional[str] = None
    business_details: Optional[Dict[str, Any]] = None
    onboarding_step: Optional[int] = Field(default=None, ge=1, le=4)
    onboarding_completed: Optional[bool] = None


def _serialize_auth_payload(
    user: UserModel,
    contractor: ContractorModel,
    token: Optional[str] = None,
) -> Dict[str, Any]:
    try:
        business_details = json.loads(contractor.business_details_json or "{}")
    except Exception:
        business_details = {}
    payload: Dict[str, Any] = {
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "contractor_id": user.contractor_id,
        },
        "contractor": {
            "id": contractor.id,
            "name": contractor.name,
            "gstin": contractor.gstin or "",
            "city": contractor.city or "",
            "contractor_type": contractor.contractor_type or "",
            "business_details": business_details,
            "onboarding_completed": bool(contractor.onboarding_completed),
            "onboarding_step": int(contractor.onboarding_step or 1),
        },
    }
    if token is not None:
        payload["access_token"] = token
        payload["token_type"] = "bearer"
    return payload


@router.post("/auth/signup", status_code=201)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid business email address.")

    full_name = payload.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=400, detail="Full name is required.")

    company_name = payload.company_name.strip() or DEFAULT_CONTRACTOR_NAME

    if len(payload.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")

    existing = db.query(UserModel).filter(UserModel.email == email).first()
    if existing is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    contractor = ContractorModel(
        name=company_name,
        gstin="",
        city="",
        contractor_type="",
        business_details_json="{}",
        onboarding_completed=False,
        onboarding_step=1,
    )
    db.add(contractor)
    db.flush()

    user = UserModel(
        id=new_id("usr"),
        contractor_id=contractor.id,
        full_name=full_name,
        email=email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(contractor)
    db.refresh(user)

    session = create_session(db, user.id, remember_me=True)
    return _serialize_auth_payload(user, contractor, token=session.token)


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    email = payload.email.strip().lower()
    user = db.query(UserModel).filter(UserModel.email == email).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    contractor = get_current_contractor(user, db)
    session = create_session(db, user.id, remember_me=payload.remember_me)
    return _serialize_auth_payload(user, contractor, token=session.token)


@router.post("/auth/logout")
def logout(
    request: Request,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    token = extract_bearer_token(request)
    if token:
        session = db.get(SessionModel, token)
        if session and session.user_id == user.id:
            db.delete(session)
            db.commit()
    return {"logged_out": True}


@router.get("/auth/me")
def me(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    contractor = get_current_contractor(user, db)
    return _serialize_auth_payload(user, contractor)


@router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest) -> Dict[str, str]:
    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    return {
        "message": (
            "If an account exists for that email, contact your workspace administrator "
            "or CA to issue a secure reset."
        )
    }


def _build_onboarding_state(contractor: ContractorModel, db: Session) -> Dict[str, Any]:
    cid = contractor.id
    facilities = db.query(BankFacilityModel).filter(BankFacilityModel.contractor_id == cid).all()
    bgs = db.query(BankGuaranteeModel).filter(BankGuaranteeModel.contractor_id == cid).all()
    projects = db.query(ProjectModel).filter(ProjectModel.contractor_id == cid).all()
    bills = db.query(RABillModel).filter(RABillModel.contractor_id == cid).all()

    has_cc_od = any(f.facility_type == "CC/OD" for f in facilities)
    has_bg_fac = any(f.facility_type == "BG" for f in facilities)
    has_cash = any(float(f.cash_in_hand or 0.0) > 0 for f in facilities)
    has_vendor_dues = any(float(p.vendor_dues or 0.0) > 0 for p in projects)
    profile_complete = bool(contractor.name.strip() and contractor.contractor_type.strip())

    readiness = build_data_readiness(db, contractor_id=cid)
    missing_critical: List[str] = []
    if not has_cc_od:
        missing_critical.append("CC/OD working capital limit")
    if not has_bg_fac:
        missing_critical.append("Bank guarantee (BG) facility limit")

    verification_rows = [
        {
            "key": "company_profile",
            "label": "Company profile",
            "status": "verified" if profile_complete else "needs_review",
            "detail": (
                f"{contractor.name} ({contractor.contractor_type})"
                if profile_complete
                else "Add contractor type and business details"
            ),
        },
        {
            "key": "cc_od_facility",
            "label": "CC/OD working capital & cash",
            "status": "verified" if has_cc_od else "missing",
            "detail": (
                f"{sum(1 for f in facilities if f.facility_type == 'CC/OD')} CC/OD facility added"
                if has_cc_od
                else "Required before evaluating a new tender"
            ),
        },
        {
            "key": "bg_facility",
            "label": "BG facility limit",
            "status": "verified" if has_bg_fac else "missing",
            "detail": (
                f"{sum(1 for f in facilities if f.facility_type == 'BG')} BG limit added"
                if has_bg_fac
                else "Required to evaluate PBG capacity"
            ),
        },
        {
            "key": "projects_and_bills",
            "label": "Projects, RA bills & payables",
            "status": "verified" if (len(projects) > 0 or len(bills) > 0) else "needs_review",
            "detail": (
                f"{len(projects)} projects, {len(bills)} RA bills"
                + (", vendor dues recorded" if has_vendor_dues else "")
                if (projects or bills)
                else "Optional for new contractors — add active jobs or enter later"
            ),
        },
        {
            "key": "bank_guarantees",
            "label": "Existing bank guarantees",
            "status": "verified" if len(bgs) > 0 else "needs_review",
            "detail": f"{len(bgs)} BG records" if bgs else "No active BGs added yet",
        },
    ]

    try:
        business_details = json.loads(contractor.business_details_json or "{}")
    except Exception:
        business_details = {}

    return {
        "contractor": {
            "id": contractor.id,
            "name": contractor.name,
            "gstin": contractor.gstin or "",
            "city": contractor.city or "",
            "contractor_type": contractor.contractor_type or "",
            "business_details": business_details,
            "onboarding_completed": bool(contractor.onboarding_completed),
            "onboarding_step": int(contractor.onboarding_step or 1),
        },
        "counts": {
            "bank_facilities": len(facilities),
            "bank_guarantees": len(bgs),
            "projects": len(projects),
            "ra_bills": len(bills),
            "has_cash_balance": has_cash,
        },
        "profile_complete": profile_complete,
        "missing_critical": missing_critical,
        "ready_to_evaluate": len(missing_critical) == 0,
        "verification_items": verification_rows,
        "data_readiness": readiness.model_dump(mode="json"),
    }


@router.get("/onboarding")
def get_onboarding(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    contractor = get_current_contractor(user, db)
    return _build_onboarding_state(contractor, db)


@router.put("/onboarding")
def update_onboarding(
    payload: OnboardingUpdateRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    contractor = get_current_contractor(user, db)
    if payload.company_name is not None:
        trimmed = payload.company_name.strip()
        if not trimmed:
            raise HTTPException(status_code=400, detail="Company name cannot be empty.")
        contractor.name = trimmed
    if payload.contractor_type is not None:
        contractor.contractor_type = payload.contractor_type.strip()
    if payload.gstin is not None:
        contractor.gstin = payload.gstin.strip()
    if payload.city is not None:
        contractor.city = payload.city.strip()
    if payload.business_details is not None:
        contractor.business_details_json = json.dumps(payload.business_details)
    if payload.onboarding_step is not None:
        contractor.onboarding_step = payload.onboarding_step
    if payload.onboarding_completed is not None:
        contractor.onboarding_completed = payload.onboarding_completed
    db.commit()
    db.refresh(contractor)
    return _build_onboarding_state(contractor, db)
