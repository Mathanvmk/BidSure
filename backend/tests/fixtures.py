"""Test fixtures for BidSure unit and API tests (kept out of runtime app startup)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi.testclient import TestClient

from app.schemas import (
    BankFacilityOut,
    BankGuaranteeOut,
    ProjectOut,
    RABillOut,
    TenderField,
)
from app.seed.sample_data import (
    LOA_NEW_PROJECT_20CR_SHA256,
    SHARMA_LOA_20CR_SHA256,
    build_tender_fields_from_extraction,
    get_cached_sample_tender_fields,
    get_sample_bank_facilities,
    get_sample_bank_guarantees,
    get_sample_bundle,
    get_sample_extraction_by_sha256,
    get_sample_projects,
    get_sample_ra_bills,
)


def seed_portfolio_via_api(client: TestClient, as_of: date | None = None) -> dict[str, Any]:
    """Seed a realistic 5-project contractor portfolio through the public CRUD API."""
    bundle = get_sample_bundle(as_of=as_of)
    created_projects: list[dict[str, Any]] = []
    project_id_map: dict[str, str] = {}

    for proj in bundle["projects"]:
        res = client.post(
            "/projects",
            json={
                "name": proj.name,
                "client_name": proj.client_name,
                "contract_value": proj.contract_value,
                "total_cost": proj.total_cost,
                "monthly_burn": proj.monthly_burn,
                "retention_pct": proj.retention_pct,
                "retention_held": proj.retention_held,
                "vendor_dues": proj.vendor_dues,
                "start_date": proj.start_date.isoformat(),
                "end_date": proj.end_date.isoformat() if proj.end_date else None,
                "status": proj.status,
            },
        )
        assert res.status_code == 201, res.text
        body = res.json()
        created_projects.append(body)
        project_id_map[proj.id] = body["id"]

    created_bills: list[dict[str, Any]] = []
    for bill in bundle["ra_bills"]:
        res = client.post(
            "/ra-bills",
            json={
                "project_id": project_id_map.get(bill.project_id, bill.project_id),
                "project_name": bill.project_name,
                "bill_number": bill.bill_number,
                "amount": bill.amount,
                "retention_pct": bill.retention_pct,
                "raised_date": bill.raised_date.isoformat(),
                "due_date": bill.due_date.isoformat() if bill.due_date else None,
                "paid_date": bill.paid_date.isoformat() if bill.paid_date else None,
                "status": bill.status,
            },
        )
        assert res.status_code == 201, res.text
        created_bills.append(res.json())

    created_facilities: list[dict[str, Any]] = []
    for fac in bundle["bank_facilities"]:
        res = client.post(
            "/bank-facilities",
            json={
                "bank_name": fac.bank_name,
                "facility_type": fac.facility_type,
                "limit_amount": fac.limit_amount,
                "used_amount": fac.used_amount,
                "cash_in_hand": fac.cash_in_hand,
                "interest_rate_pct": fac.interest_rate_pct,
            },
        )
        assert res.status_code == 201, res.text
        created_facilities.append(res.json())

    created_bgs: list[dict[str, Any]] = []
    for bg in bundle["bank_guarantees"]:
        res = client.post(
            "/bank-guarantees",
            json={
                "project_id": project_id_map.get(bg.project_id, bg.project_id),
                "project_name": bg.project_name,
                "bg_number": bg.bg_number,
                "bank_name": bg.bank_name,
                "amount": bg.amount,
                "margin_pct": bg.margin_pct,
                "margin_amount": bg.margin_amount,
                "issue_date": bg.issue_date.isoformat(),
                "expiry_date": bg.expiry_date.isoformat(),
                "status": bg.status,
            },
        )
        assert res.status_code == 201, res.text
        created_bgs.append(res.json())

    return {
        "projects": created_projects,
        "ra_bills": created_bills,
        "bank_facilities": created_facilities,
        "bank_guarantees": created_bgs,
        "project_id_map": project_id_map,
    }
