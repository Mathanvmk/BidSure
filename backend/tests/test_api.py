from __future__ import annotations

import io
import json
import sys
from datetime import date, timedelta
from pathlib import Path

import openpyxl
import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import DECISION_DISCLAIMER
from app.db import reset_engine
from app.main import create_app
from app.schemas import TenderPageText
from app.services import extractor
from tests.fixtures import seed_portfolio_via_api


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_bidsure.db"
    upload_dir = tmp_path / "uploads"
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("BIDSURE_DB_PATH", str(db_file))
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    monkeypatch.setenv("GEMINI_API_KEY", "")

    reset_engine(f"sqlite:///{db_file}")
    app = create_app()
    with TestClient(app) as c:
        signup_res = c.post(
            "/auth/signup",
            json={
                "full_name": "Demo Owner",
                "company_name": "My Company",
                "email": "owner@mycompany.in",
                "password": "Password123!",
            },
        )
        assert signup_res.status_code == 201
        token = signup_res.json()["access_token"]
        c.headers.update({"Authorization": f"Bearer {token}"})
        yield c


def test_health_endpoint(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["contractor"] == "My Company"


def test_sample_data_load_dashboard_and_alerts(client: TestClient):
    seeded = seed_portfolio_via_api(client)
    assert len(seeded["projects"]) == 5
    assert len(seeded["ra_bills"]) == 4
    assert len(seeded["bank_facilities"]) == 3
    assert len(seeded["bank_guarantees"]) == 3

    dash_res = client.get("/dashboard")
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["contractor_name"] == "My Company"
    assert dash["cash_in_hand"] == pytest.approx(11_000_000.0)
    assert dash["cc_od_limit"] == pytest.approx(55_000_000.0)
    assert dash["cc_od_used"] == pytest.approx(34_300_000.0)
    assert dash["cc_od_headroom"] == pytest.approx(20_700_000.0)
    assert dash["bg_limit"] == pytest.approx(50_000_000.0)
    assert dash["bg_used"] == pytest.approx(26_000_000.0)
    assert dash["bg_headroom"] == pytest.approx(24_000_000.0)
    assert dash["retention_held"] == pytest.approx(7_800_000.0)
    assert dash["bg_margin_blocked"] == pytest.approx(5_200_000.0)
    assert dash["locked_cash_total"] == pytest.approx(13_000_000.0)
    assert dash["projects_count"] == 5
    assert dash["alert_count"] == 4

    alerts_res = client.get("/alerts")
    assert alerts_res.status_code == 200
    alerts = alerts_res.json()
    categories = {a["category"] for a in alerts}
    assert categories == {
        "bg_expiry",
        "unpaid_ra_bill",
        "cc_od_utilization",
        "retention_overdue",
    }


def test_crud_all_portfolio_entities(client: TestClient):
    today = date.today()

    p_create = client.post(
        "/projects",
        json={
            "name": "Udaipur Bypass Tunnel",
            "client_name": "NHAI",
            "contract_value": 50_000_000.0,
            "total_cost": 42_000_000.0,
            "monthly_burn": 2_500_000.0,
            "retention_pct": 5.0,
            "retention_held": 1_000_000.0,
            "vendor_dues": 500_000.0,
            "start_date": today.isoformat(),
            "status": "Ongoing",
        },
    )
    assert p_create.status_code == 201
    proj_id = p_create.json()["id"]

    assert len(client.get("/projects").json()) == 1
    assert client.get(f"/projects/{proj_id}").json()["name"] == "Udaipur Bypass Tunnel"
    p_upd = client.put(f"/projects/{proj_id}", json={"status": "Completed"})
    assert p_upd.status_code == 200
    assert p_upd.json()["status"] == "Completed"

    b_create = client.post(
        "/ra-bills",
        json={
            "project_id": proj_id,
            "bill_number": "RA-01",
            "amount": 3_000_000.0,
            "retention_pct": 5.0,
            "raised_date": today.isoformat(),
            "status": "Pending",
        },
    )
    assert b_create.status_code == 201
    bill_id = b_create.json()["id"]
    assert b_create.json()["project_name"] == "Udaipur Bypass Tunnel"
    assert client.put(f"/ra-bills/{bill_id}", json={"status": "Paid"}).json()["status"] == "Paid"
    assert len(client.get("/ra-bills").json()) == 1

    f_create = client.post(
        "/bank-facilities",
        json={
            "bank_name": "ICICI Bank",
            "facility_type": "CC/OD",
            "limit_amount": 10_000_000.0,
            "used_amount": 4_000_000.0,
            "cash_in_hand": 2_000_000.0,
            "interest_rate_pct": 10.0,
        },
    )
    assert f_create.status_code == 201
    fac_id = f_create.json()["id"]
    assert client.put(f"/bank-facilities/{fac_id}", json={"used_amount": 5_000_000.0}).json()["used_amount"] == 5_000_000.0
    assert len(client.get("/bank-facilities").json()) == 1

    bg_create = client.post(
        "/bank-guarantees",
        json={
            "project_id": proj_id,
            "project_name": "Udaipur Bypass Tunnel",
            "bg_number": "BG-ICICI-901",
            "bank_name": "ICICI Bank",
            "amount": 5_000_000.0,
            "margin_pct": 20.0,
            "margin_amount": 0.0,
            "issue_date": today.isoformat(),
            "expiry_date": (today + timedelta(days=90)).isoformat(),
            "status": "Active",
        },
    )
    assert bg_create.status_code == 201
    bg_id = bg_create.json()["id"]
    assert bg_create.json()["margin_amount"] == pytest.approx(1_000_000.0)
    assert client.put(f"/bank-guarantees/{bg_id}", json={"status": "Released"}).json()["status"] == "Released"

    assert client.delete(f"/bank-guarantees/{bg_id}").status_code == 200
    assert client.delete(f"/bank-facilities/{fac_id}").status_code == 200
    assert client.delete(f"/ra-bills/{bill_id}").status_code == 200
    assert client.delete(f"/projects/{proj_id}").status_code == 200
    assert client.get(f"/projects/{proj_id}").status_code == 404


def test_csv_and_xlsx_import_with_rapidfuzz_mapping(client: TestClient):
    sample_csv = (REPO_DIR / "sample" / "projects.csv").read_bytes()
    res = client.post(
        "/import/csv?entity_type=projects",
        files={"file": ("projects.csv", sample_csv, "text/csv")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["entity_type"] == "projects"
    assert data["requires_confirmation"] is False
    assert data["imported_count"] == 5
    assert len(client.get("/projects").json()) == 5

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Job Title", "Customer Org", "Awarded Sum", "Spent To Date", "Commence Dt", "Curr State"])
    ws.append(["Metro Depot Civil", "DMRC", "45000000", "21000000", "2026-01-15", "Ongoing"])
    buf = io.BytesIO()
    wb.save(buf)

    res2 = client.post(
        "/import/csv?entity_type=projects",
        files={
            "file": (
                "ambiguous_projects.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert res2.status_code == 200
    d2 = res2.json()
    assert d2["requires_confirmation"] is True
    assert d2["imported_count"] == 0
    assert d2["row_count"] == 1

    confirm_res = client.post(
        "/import/csv/confirm",
        json={
            "entity_type": "projects",
            "filename": "ambiguous_projects.xlsx",
            "column_mapping": {
                "Job Title": "name",
                "Customer Org": "client_name",
                "Awarded Sum": "contract_value",
                "Spent To Date": "total_cost",
                "Commence Dt": "start_date",
                "Curr State": "status",
            },
        },
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["imported_count"] == 1
    assert len(client.get("/projects").json()) == 6

    form_confirm = client.post(
        "/import/csv",
        data={
            "entity_type": "projects",
            "confirm": "true",
            "column_mapping": json.dumps(
                {
                    "Job Title": "name",
                    "Customer Org": "client_name",
                    "Awarded Sum": "contract_value",
                    "Spent To Date": "total_cost",
                    "Commence Dt": "start_date",
                    "Curr State": "status",
                }
            ),
        },
        files={
            "file": (
                "ambiguous_projects.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert form_confirm.status_code == 200
    assert form_confirm.json()["imported_count"] == 1
    assert len(client.get("/projects").json()) == 7


def test_loa_new_project_20cr_extraction_and_full_simulation_flow(client: TestClient):
    seed_portfolio_via_api(client)

    loa_path = REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf"
    assert loa_path.exists()
    up_res = client.post(
        "/tender/upload",
        files={"file": ("LOA_New_Project_20Cr.pdf", loa_path.read_bytes(), "application/pdf")},
    )
    assert up_res.status_code == 201
    tender = up_res.json()
    tender_id = tender["id"]
    assert tender["page_count"] >= 3
    assert tender["extraction_source"] == "sample_hash"
    assert tender["is_scanned"] is False
    assert tender["manual_entry_required"] is False
    assert tender["extraction_warning"] == ""

    fields_by_name = {f["field_name"]: f for f in tender["fields"]}
    assert fields_by_name["contract_value"]["value"] == 200_000_000
    assert fields_by_name["duration_months"]["value"] == 24
    assert fields_by_name["start_date"]["value"] == "2027-01-01"
    assert fields_by_name["emd_amount"]["value"] == 2_000_000
    assert float(fields_by_name["pbg_pct"]["value"]) == pytest.approx(10.0)
    assert float(fields_by_name["retention_pct"]["value"]) == pytest.approx(5.0)
    assert fields_by_name["payment_terms_days"]["value"] == 60
    assert float(fields_by_name["mobilisation_advance_pct"]["value"]) == pytest.approx(5.0)
    assert fields_by_name["defect_liability_months"]["value"] == 12

    for fname in ("contract_value", "duration_months", "start_date", "emd_amount", "pbg_pct", "retention_pct", "payment_terms_days", "mobilisation_advance_pct", "defect_liability_months"):
        assert fields_by_name[fname]["status"] == "auto_verified"
        assert fields_by_name[fname]["verified"] is True
        assert fields_by_name[fname]["kind"] == "fact"
        assert fields_by_name[fname]["match_score"] >= 90.0

    # Verify GET /tender/{id} and GET /tender/{id}/pdf
    assert client.get(f"/tender/{tender_id}").status_code == 200
    pdf_res = client.get(f"/tender/{tender_id}/pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF-")

    # PUT /tender/{id}/fields preserves new metadata
    put_res = client.put(f"/tender/{tender_id}/fields", json={"fields": tender["fields"]})
    assert put_res.status_code == 200
    assert len(put_res.json()["fields"]) == 9

    # Baseline simulation -> REASSESS
    sim_res = client.post(
        "/simulate",
        json={
            "tender_id": tender_id,
            "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0},
        },
    )
    assert sim_res.status_code == 200
    sim = sim_res.json()
    assert sim["outcome"] == "REASSESS"
    assert len(sim["weekly_series"]) == 13
    assert len(sim["rules"]) == 4
    assert sim["disclaimer"] == DECISION_DISCLAIMER

    # Reverse simulation -> max safe contract value < ₹20 Cr
    rev_res = client.post("/simulate/reverse", json={"tender_id": tender_id})
    assert rev_res.status_code == 200
    rev = rev_res.json()
    assert 0 < rev["max_safe_contract_value"] < 200_000_000.0

    # Fix-it -> 5% PBG, 30-day payment terms, 10% mobilisation advance flip to PROCEED
    fix_res = client.post("/simulate/fix", json={"tender_id": tender_id})
    assert fix_res.status_code == 200
    fix = fix_res.json()
    assert fix["baseline_outcome"] == "REASSESS"
    assert len(fix["suggestions"]) == 3
    for sug in fix["suggestions"]:
        assert sug["new_outcome"] == "PROCEED"
        assert sug["flipped"] is True

    # Save decision with CA verification toggle & read back
    save_res = client.post(
        f"/decision/{tender_id}/save",
        json={
            "tender_id": tender_id,
            "simulation_result": sim,
            "assumptions": {
                "client_payment_lag_days": 15,
                "retention_release_months": 12,
                "monthly_cost_pct": 5.0,
                "bg_margin_pct": 20.0,
                "bg_commission_pct": 1.5,
                "min_cash_buffer_pct": 5.0,
            },
            "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0},
            "ca_verified": True,
            "notes": "Reviewed with CA; renegotiate PBG to 5%.",
        },
    )
    assert save_res.status_code == 200
    assert save_res.json()["ca_verified"] is True
    assert client.get(f"/decision/{tender_id}").json()["ca_verified"] is True

    # Export ReportLab PDF Decision Report
    rep_res = client.get(f"/report/{tender_id}/pdf")
    assert rep_res.status_code == 200
    assert rep_res.headers["content-type"] == "application/pdf"
    assert rep_res.content.startswith(b"%PDF-")

    doc = fitz.open(stream=rep_res.content, filetype="pdf")
    report_text = "\n".join(page.get_text("text") for page in doc)
    doc.close()
    assert "My Company" in report_text
    assert "REASSESS" in report_text
    assert "Decision support only. Not a credit score, lender approval or guaranteed bid recommendation." in report_text


def test_scanned_pdf_returns_empty_fields_and_warning(client: TestClient):
    scanned_path = REPO_DIR / "sample" / "TEST_Scanned_LOA_no_text.pdf"
    assert scanned_path.exists()
    res = client.post(
        "/tender/upload",
        files={"file": ("TEST_Scanned_LOA_no_text.pdf", scanned_path.read_bytes(), "application/pdf")},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["is_scanned"] is True
    assert data["manual_entry_required"] is True
    assert data["extraction_source"] == "scanned_no_text"
    assert "scanned" in data["extraction_warning"].lower()
    assert len(data["fields"]) == 9
    for f in data["fields"]:
        assert f["value"] is None
        assert f["status"] == "needs_review"
        assert f["verified"] is False
        assert f["match_score"] == 0.0


def test_non_sample_pdf_never_uses_fallback_when_ai_unavailable(client: TestClient):
    """Any custom PDF without GEMINI_API_KEY must NOT run regex fallback — must ask user to enter manually."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.drawString(50, 780, "LETTER OF ACCEPTANCE: Custom Rural Bridge Work")
    c.drawString(50, 755, "Issuing Authority: State Bridge Corporation")
    c.drawString(50, 730, "Accepted Contract Amount: Rs. 8,00,00,000")
    c.drawString(50, 705, "Time for Completion: 12 months")
    c.drawString(50, 680, "Performance Security: 5%")
    c.drawString(50, 655, "Retention Money: 5%")
    c.drawString(50, 630, "Payment Terms: 30 days")
    c.save()

    up = client.post(
        "/tender/upload",
        files={"file": ("custom_bridge.pdf", buf.getvalue(), "application/pdf")},
    )
    assert up.status_code == 201
    data = up.json()
    assert data["extraction_source"] == "manual_required"
    assert data["manual_entry_required"] is True
    assert data["is_scanned"] is False
    assert data["extraction_warning"] == "AI extraction unavailable, please enter manually"
    assert len(data["fields"]) == 9
    for f in data["fields"]:
        assert f["value"] is None
        assert f["status"] == "needs_review"
        assert f["verified"] is False
        assert f["match_score"] == 0.0


def test_empty_value_field_is_never_auto_verified():
    pages = [TenderPageText(page=1, text="1.1 Contract Value: Rs. 20,00,00,000")]
    fields = extractor._evaluate_and_build_fields(
        canonical_map={
            "contract_value": {
                "value": None,
                "source_quote": "1.1 Contract Value: Rs. 20,00,00,000",
                "page": 1,
            },
            "mobilisation_advance_pct": {
                "value": "",
                "source_quote": "1.1 Contract Value: Rs. 20,00,00,000",
                "page": 1,
            },
        },
        pages=pages,
    )
    by_name = {f.field_name: f for f in fields}
    assert by_name["contract_value"].value is None
    assert by_name["contract_value"].status == "needs_review"
    assert by_name["contract_value"].verified is False
    assert by_name["contract_value"].match_score == 0.0

    assert by_name["mobilisation_advance_pct"].value is None
    assert by_name["mobilisation_advance_pct"].status == "needs_review"
    assert by_name["mobilisation_advance_pct"].verified is False
    assert by_name["mobilisation_advance_pct"].match_score == 0.0


def test_gemini_crosscheck_disagreement_triggers_needs_review_and_alternative(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    """If Gemini confuses DLP (12 months) with duration_months, cross-check catches 24 and flags needs_review."""
    loa_path = REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf"

    def fake_gemini(_pages):
        return (
            {
                "title": "NH-52 Corridor",
                "client_name": "PWD Rajasthan",
                "fields": {
                    "contract_value": {
                        "value": 200000000,
                        "unit": "INR",
                        "source_quote": "1.1 Contract Value: The accepted Contract Value for the entire scope of work is Rs. 20,00,00,000",
                        "page": 1,
                        "clause_label": "Clause 1.1",
                        "is_derived": False,
                    },
                    "duration_months": {
                        "value": 12,
                        "unit": "months",
                        "source_quote": "3.2 Defect Liability Period (DLP): The Defect Liability Period (DLP) shall be 12 months after completion of",
                        "page": 2,
                        "clause_label": "Clause 3.2",
                        "is_derived": False,
                    },
                },
            },
            "gemini_success",
        )

    monkeypatch.setattr(extractor, "_call_gemini_extract", fake_gemini)

    up = client.post(
        "/tender/upload",
        files={"file": ("LOA_New_Project_20Cr.pdf", loa_path.read_bytes(), "application/pdf")},
    )
    assert up.status_code == 201
    data = up.json()
    assert data["extraction_source"] == "gemini"
    by_name = {f["field_name"]: f for f in data["fields"]}

    assert by_name["contract_value"]["status"] == "auto_verified"
    assert by_name["contract_value"]["verified"] is True

    # duration_months disagreed with deterministic cross-check (12 vs 24)
    dur = by_name["duration_months"]
    assert dur["value"] == 12
    assert dur["status"] == "needs_review"
    assert dur["verified"] is False
    assert dur["alternative_value"] == 24
    assert dur["alternative_display"] == "24 months"


def test_simulate_handles_null_optional_fields(client: TestClient):
    seed_portfolio_via_api(client)
    res = client.post(
        "/simulate",
        json={
            "tender_fields": [
                {"field_name": "contract_value", "value": 200_000_000, "verified": True},
                {"field_name": "duration_months", "value": 24, "verified": True},
                {"field_name": "pbg_pct", "value": 10.0, "verified": True},
                {"field_name": "retention_pct", "value": 5.0, "verified": True},
                {"field_name": "payment_terms_days", "value": 60, "verified": True},
                {"field_name": "mobilisation_advance_pct", "value": None, "verified": False},
                {"field_name": "emd_amount", "value": None, "verified": False},
            ],
            "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0},
        },
    )
    assert res.status_code == 200
    sim = res.json()
    assert sim["outcome"] in {"PROCEED", "REASSESS", "DEFER", "RENEGOTIATE"}
    # Ensure no negative mobilisation advance appears in ReasonCards
    for r in sim["reasons"]:
        assert "-1" not in r["summary"]
        assert "Not provided (0% assumed)" in r["summary"] or "mobilisation" not in r["summary"].lower() or "0%" in r["summary"]


def test_simulate_inputs_used_and_portfolio_mutation_sensitivity(client: TestClient):
    seeded = seed_portfolio_via_api(client)
    ra1_id = seeded["ra_bills"][0]["id"]
    proj3_id = seeded["projects"][2]["id"]

    loa_path = REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf"
    up_res = client.post(
        "/tender/upload",
        files={"file": ("LOA_New_Project_20Cr.pdf", loa_path.read_bytes(), "application/pdf")},
    )
    assert up_res.status_code == 201
    tender_id = up_res.json()["id"]

    # 1. Baseline simulation verifies inputs_used and itemized weekly_series
    sim1 = client.post(
        "/simulate",
        json={"tender_id": tender_id, "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0}},
    ).json()
    iu1 = sim1["inputs_used"]
    assert iu1 is not None
    assert iu1["ongoing_projects_count"] == 3
    assert iu1["total_projects_count"] == 5
    assert iu1["ra_bills_included_count"] == 4
    assert iu1["bgs_included_count"] == 3
    assert len(sim1["weekly_series"]) == 13
    for wk in sim1["weekly_series"]:
        net = (
            wk["opening_cash"]
            + wk["ra_receipts_total"]
            + wk["overdue_receipts"]
            + wk["retention_released"]
            + wk["new_project_inflows"]
            - wk["project_costs_total"]
            - wk["vendor_dues"]
            - wk["new_project_outflows"]
        )
        assert net == pytest.approx(wk["closing_cash"], abs=1e-2)
        assert wk["closing_cash"] == pytest.approx(wk["with_project_cash"], abs=1e-2)

    # Save & re-read decision preserves inputs_used and itemized weekly_series
    save_res = client.post(
        f"/decision/{tender_id}/save",
        json={
            "tender_id": tender_id,
            "simulation_result": sim1,
            "assumptions": {
                "client_payment_lag_days": 15,
                "retention_release_months": 12,
                "monthly_cost_pct": 5.0,
                "bg_margin_pct": 20.0,
                "bg_commission_pct": 1.5,
                "min_cash_buffer_pct": 5.0,
            },
            "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0},
            "ca_verified": False,
        },
    )
    assert save_res.status_code == 200
    dec = client.get(f"/decision/{tender_id}").json()
    assert dec["simulation_result"]["inputs_used"]["ongoing_projects_count"] == 3

    # 2. Updating RA bill raised_date shifts its ra_receipts_by_project week
    ra1_orig = client.get(f"/ra-bills/{ra1_id}").json()
    new_raised = (date.fromisoformat(ra1_orig["raised_date"]) + timedelta(days=21)).isoformat()
    assert client.put(f"/ra-bills/{ra1_id}", json={"raised_date": new_raised}).status_code == 200

    sim2 = client.post(
        "/simulate",
        json={"tender_id": tender_id, "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0}},
    ).json()
    assert sim2["weekly_series"] != sim1["weekly_series"]
    receipt_weeks_1 = [w["week"] for w in sim1["weekly_series"] if "NH-48 Highway Widening (Pkg III)" in w["ra_receipts_by_project"]]
    receipt_weeks_2 = [w["week"] for w in sim2["weekly_series"] if "NH-48 Highway Widening (Pkg III)" in w["ra_receipts_by_project"]]
    assert receipt_weeks_1 != receipt_weeks_2

    # 3. Deleting an ongoing project updates inputs_used counts and weekly cash projection
    assert client.delete(f"/projects/{proj3_id}").status_code == 200
    sim3 = client.post(
        "/simulate",
        json={"tender_id": tender_id, "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0}},
    ).json()
    iu3 = sim3["inputs_used"]
    assert iu3["ongoing_projects_count"] == 2
    assert iu3["total_projects_count"] == 4
    assert "Bhiwadi Industrial Logistics Park" not in iu3["ongoing_project_names"]
    assert "Bhiwadi Industrial Logistics Park" not in sim3["weekly_series"][0]["project_costs_by_project"]
    assert sim3["weekly_series"][12]["with_project_cash"] != sim2["weekly_series"][12]["with_project_cash"]


def test_crosscheck_pbg_10_pct_and_loa_fields():
    """cross_check_extract must extract 10% PBG (never 1%), contract_value, payment_terms_days, and duration_months."""
    pages_snippet = [
        TenderPageText(
            page=1,
            text="Performance Security equal to 10% of the contract value (Rs. 2,00,00,000).",
        )
    ]
    cc_snip = extractor.cross_check_extract(pages_snippet)
    assert cc_snip["pbg_pct"]["value"] == 10

    loa_pages = extractor.extract_pdf_pages(REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf")
    cc = extractor.cross_check_extract(loa_pages)
    assert cc["pbg_pct"]["value"] == 10
    assert cc["contract_value"]["value"] == 200_000_000
    assert cc["payment_terms_days"]["value"] == 60
    assert cc["duration_months"]["value"] == 24


def test_close_gap_endpoint_and_apply_rerun(client: TestClient):
    seed_portfolio_via_api(client)
    loa_path = REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf"
    up_res = client.post(
        "/tender/upload",
        files={"file": ("LOA_New_Project_20Cr.pdf", loa_path.read_bytes(), "application/pdf")},
    )
    tender_id = up_res.json()["id"]

    cg_res = client.post("/simulate/close-gap", json={"tender_id": tender_id})
    assert cg_res.status_code == 200
    cg = cg_res.json()
    assert cg["needed"] is True
    assert cg["baseline_outcome"] == "REASSESS"
    assert len(cg["levers"]) >= 4

    cc_lever = next(l for l in cg["levers"] if l["id"] == "additional_cc_od_limit")
    assert cc_lever["sufficient"] is True
    sim_applied = client.post(
        "/simulate",
        json={
            "tender_id": tender_id,
            "additional_cc_od_limit": cc_lever["apply_changes"]["additional_cc_od_limit"],
        },
    )
    assert sim_applied.status_code == 200
    assert sim_applied.json()["outcome"] == "PROCEED"


def test_data_readiness_missing_and_stale_warnings(client: TestClient):
    # Empty portfolio -> all 5 categories Missing + Assessment incomplete warning
    dash_empty = client.get("/dashboard").json()
    dr_empty = dash_empty["data_readiness"]
    assert len(dr_empty["items"]) == 5
    assert all(item["status"] == "Missing" for item in dr_empty["items"])
    assert any("Assessment incomplete: missing" in w for w in dr_empty["warnings"])

    # Seed data -> all 5 Provided, data_as_of set
    seed_portfolio_via_api(client)
    dash_full = client.get("/dashboard").json()
    assert dash_full["data_as_of"] is not None
    dr_full = dash_full["data_readiness"]
    assert all(item["status"] == "Provided" for item in dr_full["items"])
    assert dr_full["warnings"] == []

    # Simulate with as_of_date 60 days in the future -> >45 days stale warning
    future_as_of = (date.today() + timedelta(days=60)).isoformat()
    sim_stale = client.post(
        "/simulate",
        json={
            "tender_fields": [
                {"field_name": "contract_value", "value": 100_000_000, "verified": True},
                {"field_name": "duration_months", "value": 18, "verified": True},
                {"field_name": "pbg_pct", "value": 5.0, "verified": True},
                {"field_name": "retention_pct", "value": 5.0, "verified": True},
                {"field_name": "payment_terms_days", "value": 30, "verified": True},
            ],
            "scenario": {"delay_days": 0, "cost_overrun_pct": 0.0, "as_of_date": future_as_of},
        },
    ).json()
    assert sim_stale["data_readiness"] is not None
    assert any("Bank data last updated 60 days ago" in w for w in sim_stale["data_readiness"]["warnings"])


def test_settings_company_name_reset_and_empty_simulation(client: TestClient):
    # Default company name is "My Company"
    s0 = client.get("/settings").json()
    assert s0["company_name"] == "My Company"

    # Update company name
    s1 = client.put("/settings", json={"company_name": "Apex Infra Ltd"}).json()
    assert s1["company_name"] == "Apex Infra Ltd"
    assert client.get("/dashboard").json()["contractor_name"] == "Apex Infra Ltd"

    # Empty portfolio simulation does not crash (no div-by-zero / None errors)
    sim_empty = client.post(
        "/simulate",
        json={
            "tender_fields": [
                {"field_name": "contract_value", "value": 50_000_000, "verified": True},
                {"field_name": "duration_months", "value": 12, "verified": True},
                {"field_name": "pbg_pct", "value": 5.0, "verified": True},
                {"field_name": "retention_pct", "value": 5.0, "verified": True},
                {"field_name": "payment_terms_days", "value": 30, "verified": True},
            ]
        },
    )
    assert sim_empty.status_code == 200
    assert sim_empty.json()["outcome"] == "INCOMPLETE"

    # Seed portfolio then reset all data
    seed_portfolio_via_api(client)
    assert len(client.get("/projects").json()) == 5
    reset_res = client.post("/data/reset")
    assert reset_res.status_code == 200
    assert reset_res.json()["reset"] is True
    assert client.get("/projects").json() == []
    assert client.get("/ra-bills").json() == []
    assert client.get("/bank-facilities").json() == []
    assert client.get("/bank-guarantees").json() == []


def test_bg_register_without_bg_facility_limit_flags_incomplete(client: TestClient):
    today = date.today()
    # Add CC/OD facility and BG register entry, but NO BG facility limit
    assert client.post(
        "/bank-facilities",
        json={
            "bank_name": "SBI",
            "facility_type": "CC/OD",
            "limit_amount": 50_000_000.0,
            "used_amount": 10_000_000.0,
            "cash_in_hand": 15_000_000.0,
            "interest_rate_pct": 10.0,
        },
    ).status_code == 201
    assert client.post(
        "/bank-guarantees",
        json={
            "bg_number": "BG-SBI-001",
            "bank_name": "SBI",
            "amount": 10_000_000.0,
            "margin_pct": 20.0,
            "margin_amount": 2_000_000.0,
            "issue_date": today.isoformat(),
            "expiry_date": (today + timedelta(days=90)).isoformat(),
            "status": "Active",
        },
    ).status_code == 201

    dash = client.get("/dashboard").json()
    assert dash["bg_limit_provided"] is False
    assert any("Assessment incomplete: BG limit missing" in w for w in dash["data_readiness"]["warnings"])

    sim = client.post(
        "/simulate",
        json={
            "tender_fields": [
                {"field_name": "contract_value", "value": 100_000_000, "verified": True},
                {"field_name": "duration_months", "value": 18, "verified": True},
                {"field_name": "pbg_pct", "value": 10.0, "verified": True},
                {"field_name": "retention_pct", "value": 5.0, "verified": True},
                {"field_name": "payment_terms_days", "value": 30, "verified": True},
            ]
        },
    ).json()
    assert sim["bg_limit_provided"] is False
    assert sim["headline"] == "Assessment incomplete: BG limit missing"
    assert sim["outcome"] == "INCOMPLETE"


def test_auth_protection_login_logout_and_tenant_isolation(client: TestClient):
    # Unauthenticated client must get 401 on protected routes
    anon = TestClient(client.app)
    assert anon.get("/health").status_code == 200
    assert anon.get("/dashboard").status_code == 401
    assert anon.get("/projects").status_code == 401
    assert anon.get("/decisions").status_code == 401

    # Sign up a second contractor
    s2 = anon.post(
        "/auth/signup",
        json={
            "full_name": "Second Builder",
            "company_name": "Beta Infra Pvt Ltd",
            "email": "beta@infra.in",
            "password": "StrongPass9!",
        },
    )
    assert s2.status_code == 201
    tok2 = s2.json()["access_token"]
    assert s2.json()["contractor"]["name"] == "Beta Infra Pvt Ltd"

    # First contractor creates a project; second contractor cannot see it
    p1 = client.post(
        "/projects",
        json={
            "name": "Alpha Private Road",
            "client_name": "NHAI",
            "contract_value": 10_000_000.0,
            "total_cost": 8_000_000.0,
            "start_date": date.today().isoformat(),
            "status": "Ongoing",
        },
    )
    assert p1.status_code == 201
    p1_id = p1.json()["id"]

    assert anon.get("/projects", headers={"Authorization": f"Bearer {tok2}"}).json() == []
    assert anon.get(f"/projects/{p1_id}", headers={"Authorization": f"Bearer {tok2}"}).status_code == 404

    # Logout invalidates tok2; login issues a fresh token
    assert anon.post("/auth/logout", headers={"Authorization": f"Bearer {tok2}"}).status_code == 200
    assert anon.get("/auth/me", headers={"Authorization": f"Bearer {tok2}"}).status_code == 401

    bad_login = anon.post("/auth/login", json={"email": "beta@infra.in", "password": "wrong"})
    assert bad_login.status_code == 401

    good_login = anon.post("/auth/login", json={"email": "beta@infra.in", "password": "StrongPass9!", "remember_me": False})
    assert good_login.status_code == 200
    tok2_new = good_login.json()["access_token"]
    assert anon.get("/auth/me", headers={"Authorization": f"Bearer {tok2_new}"}).json()["contractor"]["name"] == "Beta Infra Pvt Ltd"


def test_onboarding_flow_and_incomplete_without_cc_od(client: TestClient):
    ob0 = client.get("/onboarding").json()
    assert ob0["ready_to_evaluate"] is False
    assert "CC/OD working capital limit" in ob0["missing_critical"]
    assert "Bank guarantee (BG) facility limit" in ob0["missing_critical"]

    ob1 = client.put(
        "/onboarding",
        json={
            "company_name": "Apex Civil Works",
            "contractor_type": "Civil & Highways",
            "city": "Pune",
            "onboarding_step": 2,
        },
    ).json()
    assert ob1["contractor"]["name"] == "Apex Civil Works"
    assert ob1["contractor"]["contractor_type"] == "Civil & Highways"
    assert ob1["profile_complete"] is True

    # Simulate with zero bank facilities -> must return INCOMPLETE, never DEFER/PROCEED
    sim = client.post(
        "/simulate",
        json={
            "tender_fields": [
                {"field_name": "contract_value", "value": 50_000_000, "verified": True},
                {"field_name": "duration_months", "value": 12, "verified": True},
                {"field_name": "pbg_pct", "value": 5.0, "verified": True},
                {"field_name": "retention_pct", "value": 5.0, "verified": True},
                {"field_name": "payment_terms_days", "value": 30, "verified": True},
            ]
        },
    ).json()
    assert sim["outcome"] == "INCOMPLETE"


def test_alert_dismiss_restore_and_no_duplicate_bg_prefix(client: TestClient):
    seed_portfolio_via_api(client)
    alerts = client.get("/alerts").json()
    assert len(alerts) == 4
    bg_alerts = [a for a in alerts if a["category"] == "bg_expiry"]
    assert bg_alerts
    assert not bg_alerts[0]["title"].startswith("BG BG-")

    first_key = alerts[0]["key"]
    assert client.post(f"/alerts/{first_key}/dismiss").status_code == 200
    assert len(client.get("/alerts").json()) == 3
    all_with_dismissed = client.get("/alerts?include_dismissed=true").json()
    assert len(all_with_dismissed) == 4
    assert any(a["key"] == first_key and a["dismissed"] is True for a in all_with_dismissed)

    assert client.post(f"/alerts/{first_key}/restore").status_code == 200
    assert len(client.get("/alerts").json()) == 4

    assert client.post("/alerts/dismiss-all").status_code == 200
    assert client.get("/alerts").json() == []


def test_saved_decisions_list_patch_delete_and_no_duplicates(client: TestClient):
    seed_portfolio_via_api(client)
    loa_pdf = REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf"
    with loa_pdf.open("rb") as f:
        up = client.post("/tender/upload", files={"file": ("LOA_New_Project_20Cr.pdf", f, "application/pdf")}).json()
    tid = up["id"]
    sim = client.post("/simulate", json={"tender_id": tid}).json()

    s1 = client.post(
        f"/decision/{tid}/save",
        json={"tender_id": tid, "simulation_result": sim, "assumptions": {}, "scenario": {}, "ca_verified": False, "notes": "First"},
    )
    assert s1.status_code == 200
    dec_id = s1.json()["id"]

    # Re-saving same tender must update rather than create duplicate
    s2 = client.post(
        f"/decision/{tid}/save",
        json={"tender_id": tid, "simulation_result": sim, "assumptions": {}, "scenario": {}, "ca_verified": True, "notes": "Updated"},
    )
    assert s2.status_code == 200
    assert s2.json()["id"] == dec_id

    listed = client.get("/decisions").json()
    assert len(listed) == 1
    assert listed[0]["notes"] == "Updated"
    assert listed[0]["company_name"] == "My Company"

    patched = client.patch(f"/decisions/{dec_id}", json={"notes": "Reviewed by CA"}).json()
    assert patched["notes"] == "Reviewed by CA"

    assert client.delete(f"/decisions/{dec_id}").status_code == 200
    assert client.get("/decisions").json() == []


def test_bank_guarantee_csv_dates_pct_and_pdf_extraction(client: TestClient):
    # 1. CSV with Indian dates (DD/MM/YYYY), % signs, and abbreviated headers (auto entity detection)
    bg_csv = (
        "BG No.,Issuing Bank,BG Value,Margin %,Issue Date,Valid Till,Status\n"
        "BG/2026/0099,HDFC Bank,Rs. 50 L,15%,10/01/2026,28/12/2027,Active\n"
    ).encode("utf-8")
    res_csv = client.post(
        "/import/csv?auto_import=false",
        files={"file": ("bg_sheet.csv", bg_csv, "text/csv")},
    )
    assert res_csv.status_code == 200
    data = res_csv.json()
    assert data["entity_type"] == "bank_guarantees"
    assert data["row_count"] == 1
    assert "bg_number" in data["available_target_fields"]

    col_map = {m["source_column"]: m["target_field"] for m in data["mappings"] if m["target_field"]}
    confirm_res = client.post(
        "/import/confirm",
        json={"entity_type": "bank_guarantees", "filename": "bg_sheet.csv", "column_mapping": col_map},
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["imported_count"] == 1

    bgs = client.get("/bank-guarantees").json()
    assert len(bgs) == 1
    assert bgs[0]["bg_number"] == "BG/2026/0099"
    assert bgs[0]["amount"] == pytest.approx(5_000_000.0)
    assert bgs[0]["margin_pct"] == pytest.approx(15.0)
    assert bgs[0]["margin_amount"] == pytest.approx(750_000.0)
    assert bgs[0]["issue_date"] == "2026-01-10"
    assert bgs[0]["expiry_date"] == "2027-12-28"

    # 2. Bank Guarantee PDF extraction into bank_guarantees
    pdf_buf = io.BytesIO()
    c = canvas.Canvas(pdf_buf, pagesize=A4)
    c.drawString(50, 760, "PERFORMANCE BANK GUARANTEE ADVICE")
    c.drawString(50, 735, "BG Number: BG-ICICI-7788")
    c.drawString(50, 715, "Issuing Bank: ICICI Bank")
    c.drawString(50, 695, "Guarantee Amount: Rs. 1.2 Cr")
    c.drawString(50, 675, "Cash Margin: 20%")
    c.drawString(50, 655, "Issue Date: 2026-02-01")
    c.drawString(50, 635, "Expiry Date: 2027-08-31")
    c.save()

    res_pdf = client.post(
        "/import/csv?entity_type=bank_guarantees&auto_import=true",
        files={"file": ("bg_advice.pdf", pdf_buf.getvalue(), "application/pdf")},
    )
    assert res_pdf.status_code == 200
    assert res_pdf.json()["imported_count"] == 1
    bgs_after = client.get("/bank-guarantees").json()
    assert any(b["bg_number"] == "BG-ICICI-7788" and b["amount"] == pytest.approx(12_000_000.0) for b in bgs_after)


def test_latest_tender_endpoint_for_results_refresh(client: TestClient):
    assert client.get("/tender/latest").status_code == 404
    loa_pdf = REPO_DIR / "sample" / "LOA_New_Project_20Cr.pdf"
    with loa_pdf.open("rb") as f:
        up = client.post("/tender/upload", files={"file": ("LOA_New_Project_20Cr.pdf", f, "application/pdf")}).json()
    latest = client.get("/tender/latest")
    assert latest.status_code == 200
    assert latest.json()["id"] == up["id"]

