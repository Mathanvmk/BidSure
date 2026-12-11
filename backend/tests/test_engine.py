"""Hand-computed unit tests for the BidSure deterministic financial engine."""

from __future__ import annotations

import hashlib
from datetime import date, timedelta
from pathlib import Path

import pymupdf
import pytest

from app.config import DECISION_DISCLAIMER
from app.engine.financial_engine import (
    extract_tender_params,
    find_max_safe_contract_value,
    project_13_weeks,
    run_fix_it,
    run_simulation,
)
from app.schemas import (
    Assumptions,
    BankFacilityOut,
    BankGuaranteeOut,
    ProjectOut,
    RABillOut,
    ScenarioParams,
    TenderField,
)
from app.seed.sample_data import (
    LOA_NEW_PROJECT_20CR_SHA256,
    SHARMA_LOA_20CR_SHA256,
    get_cached_sample_tender_fields,
    get_sample_bundle,
    get_sample_extraction_by_sha256,
)

AS_OF = date(2026, 12, 11)


def _make_tender(
    contract_value: float = 10_000_000.0,
    duration_months: int = 12,
    emd_amount: float = 100_000.0,
    pbg_pct: float = 10.0,
    retention_pct: float = 5.0,
    payment_terms_days: int = 30,
    mobilisation_advance_pct: float = 0.0,
) -> list[TenderField]:
    return [
        TenderField(field_name="contract_value", value=contract_value, verified=True),
        TenderField(field_name="duration_months", value=duration_months, verified=True),
        TenderField(field_name="emd_amount", value=emd_amount, verified=True),
        TenderField(field_name="pbg_pct", value=pbg_pct, verified=True),
        TenderField(field_name="retention_pct", value=retention_pct, verified=True),
        TenderField(field_name="payment_terms_days", value=payment_terms_days, verified=True),
        TenderField(
            field_name="mobilisation_advance_pct",
            value=mobilisation_advance_pct,
            verified=True,
        ),
    ]


def test_hand_computed_13_week_cash_projection():
    """Verify exact Week 1, Week 2, and RA receipt cash math by hand."""
    # Opening cash = 50,00,000 (₹50 L)
    # Ongoing project: ₹1,00,00,000, monthly_cost_pct=5%, cost_overrun=0%
    #   weekly_ongoing = 1,00,00,000 * 0.05 / 4.33 = 115,473.44
    # Pending RA bill: ₹20,00,000, retention 5% -> net = ₹19,00,000
    #   raised_date = AS_OF - 5d, client_lag = 15d, delay = 0d -> delta = 10d -> Week 2 (idx 1)
    # New project: ₹1,00,00,000, 10 months, 10% PBG = ₹10,00,000
    #   EMD = ₹1,00,000; BG margin 20% = ₹2,00,000; BG comm 1.5% = ₹15,000 -> W1 upfront = ₹3,15,000
    #   weekly_new = 1,00,00,000 * 0.05 / 4.33 = 115,473.44
    #   mob_adv = 10% = ₹10,00,000 -> Week 2 (idx 1)
    #   Month 1 RA bill (day 30): gross = 1,00,00,000 / 10 = ₹10,00,000
    #     net factor = 1 - 0.05 (ret) - 0.10 (mob) = 0.85 -> ₹8,50,000
    #     collected_day = 30 + 30 (terms) + 15 (lag) + 0 = 75 -> 75 // 7 = 10 -> Week 11 (idx 10)
    projects = [
        ProjectOut(
            id="p1",
            name="Road A",
            client_name="PWD",
            contract_value=10_000_000.0,
            start_date=AS_OF - timedelta(days=60),
            status="Ongoing",
        )
    ]
    bills = [
        RABillOut(
            id="b1",
            project_id="p1",
            bill_number="RA-1",
            amount=2_000_000.0,
            retention_pct=5.0,
            raised_date=AS_OF - timedelta(days=5),
            status="Pending",
        )
    ]
    assumptions = Assumptions(
        client_payment_lag_days=15,
        monthly_cost_pct=5.0,
        bg_margin_pct=20.0,
        bg_commission_pct=1.5,
        min_cash_buffer_pct=5.0,
    )
    scenario = ScenarioParams(delay_days=0, cost_overrun_pct=0.0, as_of_date=AS_OF)
    tender_params = {
        "contract_value": 10_000_000.0,
        "duration_months": 10,
        "emd_amount": 100_000.0,
        "pbg_pct": 10.0,
        "retention_pct": 5.0,
        "payment_terms_days": 30,
        "mobilisation_advance_pct": 10.0,
    }

    rows, _, _ = project_13_weeks(
        projects=projects,
        ra_bills=bills,
        opening_cash=5_000_000.0,
        tender_params=tender_params,
        assumptions=assumptions,
        scenario=scenario,
        include_new_project=True,
        as_of_date=AS_OF,
    )

    weekly_burn = 10_000_000.0 * 0.05 / 4.33
    expected_w1_out = 315_000.0 + 2 * weekly_burn
    assert rows[0]["inflow"] == pytest.approx(0.0, abs=0.01)
    assert rows[0]["outflow"] == pytest.approx(expected_w1_out, abs=0.05)
    assert rows[0]["cumulative_cash"] == pytest.approx(5_000_000.0 - expected_w1_out, abs=0.05)

    # Week 2: existing RA (19,00,000) + mob advance (10,00,000) = 29,00,000
    assert rows[1]["inflow"] == pytest.approx(2_900_000.0, abs=0.01)
    # Week 11 (index 10): new project Month 1 RA bill = 8,50,000
    assert rows[10]["inflow"] == pytest.approx(850_000.0, abs=0.01)


def test_outcome_proceed():
    """Verify PROCEED when BG headroom, CC/OD capacity, 20% buffer, and 60d stress pass."""
    facilities = [
        BankFacilityOut(
            id="f1",
            bank_name="SBI",
            facility_type="CC/OD",
            limit_amount=20_000_000.0,
            used_amount=5_000_000.0,
            cash_in_hand=15_000_000.0,
        ),
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=20_000_000.0,
            used_amount=5_000_000.0,
            cash_in_hand=0.0,
        ),
    ]
    tender = _make_tender(contract_value=20_000_000.0, pbg_pct=10.0, emd_amount=200_000.0)
    res = run_simulation(
        projects=[],
        ra_bills=[],
        bank_facilities=facilities,
        bank_guarantees=[],
        tender_fields=tender,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.outcome == "PROCEED"
    assert all(r.passed for r in res.rules)
    assert len(res.weekly_series) == 13
    assert len(res.reasons) == 4
    assert res.disclaimer == DECISION_DISCLAIMER


def test_outcome_reassess_via_20pct_buffer():
    """Verify REASSESS when peak gap fits CC/OD headroom but leaves < 20% buffer."""
    # Opening cash = 0, CC/OD headroom = 1,00,00,000 (₹1 Cr), 20% buffer = ₹20 L (max comfortable = ₹80 L)
    # New project ₹5.2 Cr, 18 months, 10% PBG (₹52 L):
    #   BG margin 20% = 10.4L, comm 1.5% = 0.78L, EMD = 2L -> W1 upfront = 13.18L
    #   13w burn = 13 * (5.2Cr * 0.05 / 4.33) = 78.06L -> total gap ~91.24L (between ₹80 L and ₹1 Cr!)
    facilities = [
        BankFacilityOut(
            id="f1",
            bank_name="SBI",
            facility_type="CC/OD",
            limit_amount=10_000_000.0,
            used_amount=0.0,
            cash_in_hand=0.0,
        ),
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=20_000_000.0,
            used_amount=0.0,
            cash_in_hand=0.0,
        ),
    ]
    tender = _make_tender(
        contract_value=52_000_000.0,
        duration_months=18,
        emd_amount=200_000.0,
        pbg_pct=10.0,
        payment_terms_days=60,
    )
    res = run_simulation(
        projects=[],
        ra_bills=[],
        bank_facilities=facilities,
        bank_guarantees=[],
        tender_fields=tender,
        assumptions=Assumptions(min_cash_buffer_pct=0.0),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.outcome == "REASSESS"
    assert res.before_after.peak_funding_gap <= res.cc_od_headroom
    assert res.remaining_cc_od_buffer < 0.20 * res.cc_od_headroom


def test_outcome_reassess_via_60d_stress_failure():
    """Verify REASSESS when baseline has >=20% buffer, but 60-day stress test fails."""
    # Opening cash = ₹0, CC/OD headroom = ₹70 L (20% buffer = ₹14 L -> max baseline gap = ₹56 L).
    # Weekly burn (₹2 Cr + ₹4 Cr) = ₹6.93 L/wk; W1 upfront = ₹10.6 L -> W1 cash = -₹17.53 L.
    # Pending RA bill of ₹95 L (net ₹90.25 L) arrives in Week 2 at delay=0,
    # keeping baseline peak gap at ₹17.53 L (75% buffer >= 20%).
    # Under 60d stress, bill shifts to Week 10 -> W9 deficit hits ₹72.97 L > ₹70 L headroom!
    projects = [
        ProjectOut(
            id="p1",
            name="Road X",
            client_name="PWD",
            contract_value=20_000_000.0,
            start_date=AS_OF - timedelta(days=90),
            status="Ongoing",
        )
    ]
    bills = [
        RABillOut(
            id="b1",
            project_id="p1",
            bill_number="RA-3",
            amount=9_500_000.0,
            retention_pct=5.0,
            raised_date=AS_OF - timedelta(days=5),
            status="Pending",
        )
    ]
    facilities = [
        BankFacilityOut(
            id="f1",
            bank_name="SBI",
            facility_type="CC/OD",
            limit_amount=7_000_000.0,
            used_amount=0.0,
            cash_in_hand=0.0,
        ),
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=20_000_000.0,
            used_amount=0.0,
            cash_in_hand=0.0,
        ),
    ]
    tender = _make_tender(
        contract_value=40_000_000.0,
        duration_months=18,
        emd_amount=200_000.0,
        pbg_pct=10.0,
        payment_terms_days=60,
    )
    res = run_simulation(
        projects=projects,
        ra_bills=bills,
        bank_facilities=facilities,
        bank_guarantees=[],
        tender_fields=tender,
        assumptions=Assumptions(client_payment_lag_days=15, min_cash_buffer_pct=5.0),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.outcome == "REASSESS"
    assert res.remaining_cc_od_buffer >= 0.20 * res.cc_od_headroom
    assert res.stress_passed is False


def test_outcome_defer_cc_od_exceeded():
    """Verify DEFER when 13-week peak funding gap exceeds available CC/OD headroom."""
    facilities = [
        BankFacilityOut(
            id="f1",
            bank_name="SBI",
            facility_type="CC/OD",
            limit_amount=10_000_000.0,
            used_amount=8_000_000.0,
            cash_in_hand=500_000.0,
        ),
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=50_000_000.0,
            used_amount=0.0,
            cash_in_hand=0.0,
        ),
    ]
    tender = _make_tender(contract_value=50_000_000.0, emd_amount=500_000.0, pbg_pct=10.0)
    res = run_simulation(
        projects=[],
        ra_bills=[],
        bank_facilities=facilities,
        bank_guarantees=[],
        tender_fields=tender,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.outcome == "DEFER"
    assert res.before_after.peak_funding_gap > res.cc_od_headroom


def test_outcome_renegotiate_and_defer_on_bg_shortfall():
    """Verify RENEGOTIATE when 5% PBG resolves BG shortfall, and DEFER when even 5% fails."""
    # BG limit = 2.0 Cr, used = 0.8 Cr -> remaining = 1.2 Cr.
    # Project ₹20 Cr @ 10% PBG = ₹2.0 Cr -> bg_headroom = -0.8 Cr.
    # At 5% PBG = ₹1.0 Cr -> bg_headroom = +0.2 Cr >= 0 -> RENEGOTIATE!
    facilities_reneg = [
        BankFacilityOut(
            id="f1",
            bank_name="SBI",
            facility_type="CC/OD",
            limit_amount=100_000_000.0,
            used_amount=0.0,
            cash_in_hand=50_000_000.0,
        ),
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=20_000_000.0,
            used_amount=8_000_000.0,
            cash_in_hand=0.0,
        ),
    ]
    tender = _make_tender(contract_value=200_000_000.0, pbg_pct=10.0)
    res_reneg = run_simulation(
        projects=[],
        ra_bills=[],
        bank_facilities=facilities_reneg,
        bank_guarantees=[],
        tender_fields=tender,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res_reneg.bg_headroom < 0
    assert res_reneg.outcome == "RENEGOTIATE"

    # Now reduce BG limit to 1.5 Cr (remaining = 0.7 Cr < 1.0 Cr needed even at 5% PBG) -> DEFER!
    facilities_defer = [
        facilities_reneg[0],
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=15_000_000.0,
            used_amount=8_000_000.0,
            cash_in_hand=0.0,
        ),
    ]
    res_defer = run_simulation(
        projects=[],
        ra_bills=[],
        bank_facilities=facilities_defer,
        bank_guarantees=[],
        tender_fields=tender,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res_defer.bg_headroom < 0
    assert res_defer.outcome == "DEFER"


def test_reverse_binary_search_exact_boundary():
    """Verify find_max_safe_contract_value returns highest ₹1L increment passing PROCEED."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)
    scenario = ScenarioParams(as_of_date=AS_OF)

    rev = find_max_safe_contract_value(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )
    assert 100_000_000.0 < rev.max_safe_contract_value < 200_000_000.0

    # At max_safe_contract_value -> PROCEED
    at_limit = [
        f.model_copy(update={"value": rev.max_safe_contract_value})
        if f.field_name == "contract_value"
        else f
        for f in fields
    ]
    assert (
        run_simulation(
            bundle["projects"],
            bundle["ra_bills"],
            bundle["bank_facilities"],
            bundle["bank_guarantees"],
            at_limit,
            Assumptions(),
            scenario,
        ).outcome
        == "PROCEED"
    )

    # ₹1 Lakh above -> not PROCEED
    above_limit = [
        f.model_copy(update={"value": rev.max_safe_contract_value + 100_000.0})
        if f.field_name == "contract_value"
        else f
        for f in fields
    ]
    assert (
        run_simulation(
            bundle["projects"],
            bundle["ra_bills"],
            bundle["bank_facilities"],
            bundle["bank_guarantees"],
            above_limit,
            Assumptions(),
            scenario,
        ).outcome
        != "PROCEED"
    )


def test_sharma_constructions_demo_story_and_fix_its():
    """Verify the exact Sharma Constructions ₹20 Cr LOA demo story end-to-end."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)
    scenario = ScenarioParams(delay_days=0, cost_overrun_pct=0.0, as_of_date=AS_OF)

    baseline = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )
    assert baseline.outcome == "REASSESS"
    assert 14_500_000.0 <= baseline.before_after.peak_funding_gap <= 17_500_000.0
    assert baseline.bg_headroom == pytest.approx(4_000_000.0, abs=0.01)
    assert baseline.cc_od_headroom == pytest.approx(20_700_000.0, abs=0.01)

    fix_res = run_fix_it(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )
    assert fix_res.baseline_outcome == "REASSESS"
    assert len(fix_res.suggestions) == 3

    by_label = {s.label: s for s in fix_res.suggestions}
    assert by_label["Try 5% PBG instead of 10%"].new_outcome == "PROCEED"
    assert by_label["Try 5% PBG instead of 10%"].flipped is True
    assert by_label["Try 30-day payment terms"].new_outcome == "PROCEED"
    assert by_label["Try 30-day payment terms"].flipped is True
    assert by_label["Try 10% mobilisation advance"].new_outcome == "PROCEED"
    assert by_label["Try 10% mobilisation advance"].flipped is True

    # Severe stress (60d delay + 5% cost overrun) -> DEFER
    severe = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(delay_days=60, cost_overrun_pct=5.0, as_of_date=AS_OF),
    )
    assert severe.outcome == "DEFER"


def test_sample_pdfs_hash_and_verbatim_source_quotes():
    """Verify SHA-256 hash lookup, verbatim quotes for both LOAs, and 0-text scanned PDF."""
    sample_dir = Path(__file__).resolve().parents[2] / "sample"

    for filename, expected_sha in [
        ("LOA_New_Project_20Cr.pdf", LOA_NEW_PROJECT_20CR_SHA256),
        ("sharma_constructions_loa_20cr.pdf", SHARMA_LOA_20CR_SHA256),
    ]:
        pdf_path = sample_dir / filename
        assert pdf_path.exists()
        actual_sha = hashlib.sha256(pdf_path.read_bytes()).hexdigest()
        assert actual_sha == expected_sha

        extraction = get_sample_extraction_by_sha256(actual_sha)
        assert extraction is not None

        doc = pymupdf.open(str(pdf_path))
        assert len(doc) == 3
        for item in extraction["fields"]:
            page_text = doc[item["page"] - 1].get_text("text")
            assert item["source_quote"] in page_text, (
                f"{filename}: quote for {item['field_name']} missing on page {item['page']}"
            )

    scanned_path = sample_dir / "TEST_Scanned_LOA_no_text.pdf"
    assert scanned_path.exists()
    scanned_doc = pymupdf.open(str(scanned_path))
    total_text = "".join(p.get_text("text") for p in scanned_doc).strip()
    assert total_text == ""


def test_none_and_negative_mobilisation_advance_handling():
    """Verify None/empty/negative mobilisation_advance_pct never produces negative math or reason text."""
    bundle = get_sample_bundle(as_of=AS_OF)
    for bad_val in (None, "", -1, -5.0):
        fields = [
            TenderField(field_name="contract_value", value=100_000_000, verified=True),
            TenderField(field_name="duration_months", value=18, verified=True),
            TenderField(field_name="emd_amount", value=1_000_000, verified=True),
            TenderField(field_name="pbg_pct", value=10.0, verified=True),
            TenderField(field_name="retention_pct", value=5.0, verified=True),
            TenderField(field_name="payment_terms_days", value=30, verified=True),
            TenderField(field_name="mobilisation_advance_pct", value=bad_val, verified=False),
        ]
        params, _ = extract_tender_params(fields)
        assert params["mobilisation_advance_pct"] == 0.0

        res = run_simulation(
            projects=bundle["projects"],
            ra_bills=bundle["ra_bills"],
            bank_facilities=bundle["bank_facilities"],
            bank_guarantees=bundle["bank_guarantees"],
            tender_fields=fields,
            assumptions=Assumptions(),
            scenario=ScenarioParams(as_of_date=AS_OF),
        )
        week1_reason = res.reasons[3]
        assert "Not provided (0% assumed)" in week1_reason.summary
        assert week1_reason.inputs["mobilisation_advance_pct"] == 0.0
        assert "-" not in str(week1_reason.inputs["mobilisation_advance_pct"])


def test_weekly_breakdown_accounting_identity_and_inputs_used():
    """Verify exact per-week breakdown sums and InputsUsedSummary on Sharma Constructions."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)
    res = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )

    assert res.inputs_used is not None
    assert res.inputs_used.ongoing_projects_count == 3
    assert res.inputs_used.total_projects_count == 5
    assert res.inputs_used.ra_bills_included_count == 4
    assert res.inputs_used.total_ra_bills_count == 4
    assert res.inputs_used.included_ra_bill_numbers == ["RA-11", "RA-08", "RA-04", "RA-05"]
    assert res.inputs_used.bgs_included_count == 3
    assert res.inputs_used.total_bgs_count == 3
    assert res.inputs_used.opening_cash == pytest.approx(11_000_000.0, abs=0.01)

    for idx, pt in enumerate(res.weekly_series):
        assert pt.closing_cash == pytest.approx(pt.with_project_cash, abs=0.01)
        assert pt.ra_receipts_total == pytest.approx(sum(pt.ra_receipts_by_project.values()), abs=0.01)
        assert pt.project_costs_total == pytest.approx(sum(pt.project_costs_by_project.values()), abs=0.01)
        recomputed = (
            pt.opening_cash
            + pt.ra_receipts_total
            + pt.overdue_receipts
            + pt.retention_released
            + pt.new_project_inflows
            - pt.project_costs_total
            - pt.vendor_dues
            - pt.new_project_outflows
        )
        assert recomputed == pytest.approx(pt.closing_cash, abs=0.02)
        if idx > 0:
            assert pt.opening_cash == pytest.approx(res.weekly_series[idx - 1].closing_cash, abs=0.01)


def test_deleting_ongoing_project_changes_inputs_used_and_cash_flow():
    """Prove deleting an ongoing project updates inputs_used, costs, vendor dues, and cash."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)
    scenario = ScenarioParams(as_of_date=AS_OF)

    full_res = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )

    # Remove proj-1 ("NH-48 Highway Widening (Pkg III)")
    reduced_projects = [p for p in bundle["projects"] if p.id != "proj-1"]
    reduced_res = run_simulation(
        projects=reduced_projects,
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )

    assert full_res.inputs_used is not None and reduced_res.inputs_used is not None
    assert reduced_res.inputs_used.ongoing_projects_count == 2
    assert "NH-48 Highway Widening (Pkg III)" not in reduced_res.inputs_used.ongoing_project_names
    assert "NH-48 Highway Widening (Pkg III)" not in reduced_res.weekly_series[0].project_costs_by_project
    assert reduced_res.weekly_series[0].vendor_dues < full_res.weekly_series[0].vendor_dues
    assert reduced_res.weekly_series[-1].with_project_cash > full_res.weekly_series[-1].with_project_cash


def test_changing_ra_bill_raised_date_shifts_contribution_week():
    """Prove changing an RA bill raised_date shifts its ra_receipts_by_project week and cash."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)
    scenario = ScenarioParams(as_of_date=AS_OF)

    orig_res = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )
    # Originally ra-1 (NH-48, ₹60L gross = ₹57L net) raised AS_OF-10d -> +15d lag -> Day 5 (Week 1, idx 0)
    assert orig_res.weekly_series[0].ra_receipts_by_project.get("NH-48 Highway Widening (Pkg III)") == pytest.approx(5_700_000.0, abs=0.01)

    # Shift ra-1 raised_date to AS_OF + 20d -> +15d lag -> Day 35 (Week 6, idx 5)
    shifted_bills = [
        b.model_copy(update={"raised_date": AS_OF + timedelta(days=20)}) if b.id == "ra-1" else b
        for b in bundle["ra_bills"]
    ]
    shifted_res = run_simulation(
        projects=bundle["projects"],
        ra_bills=shifted_bills,
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=scenario,
    )
    assert "NH-48 Highway Widening (Pkg III)" not in shifted_res.weekly_series[0].ra_receipts_by_project
    assert shifted_res.weekly_series[5].ra_receipts_by_project.get("NH-48 Highway Widening (Pkg III)") == pytest.approx(5_700_000.0, abs=0.01)
    assert shifted_res.weekly_series[0].with_project_cash < orig_res.weekly_series[0].with_project_cash


def test_retention_released_within_13_week_horizon():
    """Verify completed project retention_held is credited in the release week."""
    # end_date = AS_OF - 330d, retention_release_months = 12 (360d) -> release at AS_OF + 30d -> Week 5 (idx 4)
    projects = [
        ProjectOut(
            id="p-ret",
            name="Completed Bridge Project",
            client_name="PWD",
            contract_value=50_000_000.0,
            retention_pct=5.0,
            retention_held=2_500_000.0,
            start_date=AS_OF - timedelta(days=700),
            end_date=AS_OF - timedelta(days=330),
            status="Completed",
        )
    ]
    facilities = [
        BankFacilityOut(
            id="f1",
            bank_name="SBI",
            facility_type="CC/OD",
            limit_amount=20_000_000.0,
            used_amount=0.0,
            cash_in_hand=10_000_000.0,
        ),
        BankFacilityOut(
            id="f2",
            bank_name="SBI",
            facility_type="BG",
            limit_amount=30_000_000.0,
            used_amount=0.0,
            cash_in_hand=0.0,
        ),
    ]
    res = run_simulation(
        projects=projects,
        ra_bills=[],
        bank_facilities=facilities,
        bank_guarantees=[],
        tender_fields=_make_tender(contract_value=10_000_000.0),
        assumptions=Assumptions(retention_release_months=12),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.weekly_series[4].retention_released == pytest.approx(2_500_000.0, abs=0.01)
    assert sum(w.retention_released for w in res.weekly_series) == pytest.approx(2_500_000.0, abs=0.01)


def test_overdue_receivables_included_and_delay_shifts_without_extra_inflow():
    """Overdue unpaid RA bills land at overdue_collection_days (default 21d) and delay_days shifts them later."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)

    res0 = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(overdue_collection_days=21),
        scenario=ScenarioParams(delay_days=0, as_of_date=AS_OF),
    )
    # ra-4 (₹42L, 5% retention -> ₹39.9L net) lands at day 21 -> Week 4 (index 3)
    assert res0.inputs_used.ra_bills_included_count == 4
    assert res0.weekly_series[3].overdue_receipts == pytest.approx(3_990_000.0, abs=0.01)
    total_overdue_0 = sum(w.overdue_receipts for w in res0.weekly_series)
    assert total_overdue_0 == pytest.approx(3_990_000.0, abs=0.01)

    # With 20d delay -> 21 + 20 = 41d -> Week 6 (index 5), same total
    res20 = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(overdue_collection_days=21),
        scenario=ScenarioParams(delay_days=20, as_of_date=AS_OF),
    )
    assert res20.weekly_series[3].overdue_receipts == 0.0
    assert res20.weekly_series[5].overdue_receipts == pytest.approx(3_990_000.0, abs=0.01)
    assert sum(w.overdue_receipts for w in res20.weekly_series) <= total_overdue_0 + 0.01

    # With 75d delay -> 21 + 75 = 96d >= 91d horizon -> 0 overdue inflow in 13 weeks
    res75 = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(overdue_collection_days=21),
        scenario=ScenarioParams(delay_days=75, as_of_date=AS_OF),
    )
    assert sum(w.overdue_receipts for w in res75.weekly_series) == 0.0


def test_bg_margin_weighted_avg_and_estimate_default_tag():
    """bg_margin_pct defaults to 'estimate', and uses weighted average from BG register when present."""
    from app.config import DEFAULT_ASSUMPTIONS

    assert DEFAULT_ASSUMPTIONS["kinds"]["bg_margin_pct"] == "estimate"

    bundle = get_sample_bundle(as_of=AS_OF)
    # Give BGs 10% (₹1 Cr) and 30% (₹1 Cr) -> weighted avg = 20%; try 15% (₹1 Cr) & 25% (₹3 Cr) -> 22.5%
    bgs = [
        BankGuaranteeOut(
            id="bg-w1",
            project_id="proj-1",
            project_name="Proj 1",
            bg_number="BG-1",
            bank_name="SBI",
            amount=10_000_000.0,
            margin_pct=15.0,
            margin_amount=1_500_000.0,
            issue_date=AS_OF - timedelta(days=90),
            expiry_date=AS_OF + timedelta(days=120),
            status="Active",
        ),
        BankGuaranteeOut(
            id="bg-w2",
            project_id="proj-2",
            project_name="Proj 2",
            bg_number="BG-2",
            bank_name="SBI",
            amount=30_000_000.0,
            margin_pct=25.0,
            margin_amount=7_500_000.0,
            issue_date=AS_OF - timedelta(days=90),
            expiry_date=AS_OF + timedelta(days=120),
            status="Active",
        ),
    ]
    res = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bgs,
        tender_fields=_make_tender(contract_value=100_000_000.0, pbg_pct=10.0),
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.effective_bg_margin_pct == pytest.approx(22.5, abs=0.01)
    assert res.bg_margin_source == "from uploaded BG register"
    assert res.inputs_used.effective_bg_margin_pct == pytest.approx(22.5, abs=0.01)
    assert res.inputs_used.bg_margin_source == "from uploaded BG register"
    assert "22.5%" in res.reasons[3].summary


def test_close_gap_search_on_reassess_and_proceed():
    """Verify deterministic close-gap search returns exact engine-verified levers and skips when PROCEED."""
    from app.engine.financial_engine import compute_close_gap

    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)

    # 1. Baseline REASSESS produces close_gap levers
    res = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.outcome == "REASSESS"
    assert res.close_gap is not None
    assert res.close_gap.needed is True
    by_id = {l.id: l for l in res.close_gap.levers}
    assert "mobilisation_advance_pct" in by_id
    assert "payment_terms_days" in by_id
    assert "additional_cc_od_limit" in by_id
    assert "additional_bg_limit" in by_id

    # Hand-checked: 5.5% mob advance or ~45d payment terms or +₹2L CC/OD limit flips to PROCEED
    mob_lever = by_id["mobilisation_advance_pct"]
    assert mob_lever.sufficient is True
    assert mob_lever.status_label == "sufficient on its own"
    assert 5.0 < mob_lever.required_value <= 6.0
    assert "60-day delay stress:" in mob_lever.risks_that_remain

    terms_lever = by_id["payment_terms_days"]
    assert terms_lever.sufficient is True
    assert 30 <= terms_lever.required_value < 60

    cc_lever = by_id["additional_cc_od_limit"]
    assert cc_lever.sufficient is True
    assert cc_lever.required_value >= 100_000.0
    # Re-running with that exact CC/OD addition produces PROCEED, while ₹1L less does not
    from app.engine.financial_engine import with_facility_additions
    assert (
        run_simulation(
            projects=bundle["projects"],
            ra_bills=bundle["ra_bills"],
            bank_facilities=with_facility_additions(bundle["bank_facilities"], cc_lever.required_value, 0.0),
            bank_guarantees=bundle["bank_guarantees"],
            tender_fields=fields,
            assumptions=Assumptions(),
            scenario=ScenarioParams(as_of_date=AS_OF),
            include_close_gap=False,
        ).outcome
        == "PROCEED"
    )
    assert (
        run_simulation(
            projects=bundle["projects"],
            ra_bills=bundle["ra_bills"],
            bank_facilities=with_facility_additions(bundle["bank_facilities"], max(0.0, cc_lever.required_value - 100_000.0), 0.0),
            bank_guarantees=bundle["bank_guarantees"],
            tender_fields=fields,
            assumptions=Assumptions(),
            scenario=ScenarioParams(as_of_date=AS_OF),
            include_close_gap=False,
        ).outcome
        != "PROCEED"
    )

    # 2. When outcome is PROCEED, close_gap is not needed
    proceed_fields = _make_tender(contract_value=50_000_000.0, pbg_pct=5.0, payment_terms_days=30, mobilisation_advance_pct=10.0)
    cg_proceed = compute_close_gap(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bundle["bank_facilities"],
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=proceed_fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert cg_proceed.needed is False
    assert cg_proceed.levers == []


def test_close_gap_bg_shortfall_and_combined_option():
    """When BG limit binds, additional BG limit is sufficient on its own and combined option is returned if needed."""
    bundle = get_sample_bundle(as_of=AS_OF)
    # Tight BG limit: 50L headroom vs 2.0 Cr PBG needed -> shortfall 1.5 Cr
    tight_facs = [f.model_copy() for f in bundle["bank_facilities"]]
    tight_facs[2].limit_amount = 31_000_000.0  # used = 26M, headroom = 5M, new PBG = 20M -> shortfall 15M
    fields = get_cached_sample_tender_fields(verified=True)
    res = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=tight_facs,
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res.outcome in {"RENEGOTIATE", "DEFER"}
    assert res.close_gap is not None
    by_id = {l.id: l for l in res.close_gap.levers}
    assert by_id["additional_bg_limit"].required_value == pytest.approx(15_000_000.0, abs=100_000.0)
    assert by_id["mobilisation_advance_pct"].sufficient is False
    assert by_id["mobilisation_advance_pct"].status_label == "does not address the BG shortfall"
    assert res.close_gap.levers[0].id == "additional_bg_limit"
    assert "Bank Guarantee Headroom Check" in res.close_gap.blocking_rule
    assert "combined_advance_and_terms" in by_id


def test_missing_bg_limit_not_treated_as_zero_and_defer_headline():
    """Missing BG facility limit must not trigger a confident DEFER from 0; negative BG headroom names BG rule."""
    bundle = get_sample_bundle(as_of=AS_OF)
    fields = get_cached_sample_tender_fields(verified=True)

    # 1. No BG facility record (only CC/OD facilities) even though BGs exist
    no_bg_facs = [f for f in bundle["bank_facilities"] if f.facility_type != "BG"]
    res_missing = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=no_bg_facs,
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res_missing.bg_limit_provided is False
    assert res_missing.outcome != "DEFER"
    assert res_missing.headline == "Assessment incomplete: BG limit missing"

    # 2. BG facility present, peak gap within CC/OD headroom, but BG headroom is negative and 5% PBG also negative -> DEFER naming BG
    bg_defer_facs = [f.model_copy() for f in bundle["bank_facilities"]]
    bg_defer_facs[2].limit_amount = 28_000_000.0  # used=26M, headroom=2M; even 5% PBG (10M) exceeds 2M -> DEFER
    small_gap_fields = _make_tender(contract_value=200_000_000.0, pbg_pct=10.0, payment_terms_days=30, mobilisation_advance_pct=10.0)
    res_bg_defer = run_simulation(
        projects=bundle["projects"],
        ra_bills=bundle["ra_bills"],
        bank_facilities=bg_defer_facs,
        bank_guarantees=bundle["bank_guarantees"],
        tender_fields=small_gap_fields,
        assumptions=Assumptions(),
        scenario=ScenarioParams(as_of_date=AS_OF),
    )
    assert res_bg_defer.outcome == "DEFER"
    assert res_bg_defer.headline.startswith("Defer: BG headroom is negative by")
    assert "Funding Gap Exceeds Bank Limits" not in res_bg_defer.headline
