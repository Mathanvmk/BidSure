"""Tuned Sharma Constructions sample portfolio and SHA-256 keyed LOA extraction caches."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from app.config import KEY_REQUIRED_TENDER_FIELDS
from app.schemas import (
    BankFacilityOut,
    BankGuaranteeOut,
    ProjectOut,
    RABillOut,
    TenderField,
)

LOA_NEW_PROJECT_20CR_SHA256 = (
    "9e78dc35b2eb3ef168e05b5641f827ac9c9bde86e566a58626e74d7673c3b821"
)
SHARMA_LOA_20CR_SHA256 = (
    "a5ea188946dcf58d33a290932e3159099dfe20861ae6f7093c8f2afa1a0c7137"
)


def get_sample_projects(as_of: date | None = None) -> list[ProjectOut]:
    """Return 3 ongoing and 2 completed projects for Sharma Constructions."""
    today = as_of or date.today()
    return [
        ProjectOut(
            id="proj-1",
            name="NH-48 Highway Widening (Pkg III)",
            client_name="National Highways Authority of India (NHAI)",
            contract_value=35_000_000.0,
            total_cost=30_200_000.0,
            monthly_burn=3_300_000.0,
            retention_pct=5.0,
            retention_held=1_800_000.0,
            vendor_dues=1_000_000.0,
            start_date=today - timedelta(days=180),
            end_date=today + timedelta(days=180),
            status="Ongoing",
        ),
        ProjectOut(
            id="proj-2",
            name="Jaipur Municipal Ring Road",
            client_name="Jaipur Development Authority (JDA)",
            contract_value=25_000_000.0,
            total_cost=21_500_000.0,
            monthly_burn=0.0,
            retention_pct=5.0,
            retention_held=1_200_000.0,
            vendor_dues=600_000.0,
            start_date=today - timedelta(days=140),
            end_date=today + timedelta(days=160),
            status="Ongoing",
        ),
        ProjectOut(
            id="proj-3",
            name="Bhiwadi Industrial Logistics Park",
            client_name="RIICO Rajasthan",
            contract_value=20_000_000.0,
            total_cost=17_400_000.0,
            monthly_burn=0.0,
            retention_pct=5.0,
            retention_held=1_000_000.0,
            vendor_dues=400_000.0,
            start_date=today - timedelta(days=90),
            end_date=today + timedelta(days=210),
            status="Ongoing",
        ),
        ProjectOut(
            id="proj-4",
            name="Alwar District Hospital Annex",
            client_name="Rajasthan PWD",
            contract_value=95_000_000.0,
            total_cost=82_200_000.0,
            monthly_burn=0.0,
            retention_pct=5.0,
            retention_held=3_800_000.0,
            vendor_dues=0.0,
            start_date=today - timedelta(days=780),
            end_date=today - timedelta(days=410),
            status="Completed",
        ),
        ProjectOut(
            id="proj-5",
            name="Kota Smart City Drainage Phase I",
            client_name="Kota Smart City Ltd",
            contract_value=72_000_000.0,
            total_cost=63_400_000.0,
            monthly_burn=0.0,
            retention_pct=5.0,
            retention_held=0.0,
            vendor_dues=0.0,
            start_date=today - timedelta(days=920),
            end_date=today - timedelta(days=560),
            status="Completed",
        ),
    ]


def get_sample_ra_bills(as_of: date | None = None) -> list[RABillOut]:
    """Return RA bills including near-term receivables and a 60+ day overdue bill."""
    today = as_of or date.today()
    return [
        RABillOut(
            id="ra-1",
            project_id="proj-1",
            project_name="NH-48 Highway Widening (Pkg III)",
            bill_number="RA-11",
            amount=6_000_000.0,
            retention_pct=5.0,
            raised_date=today - timedelta(days=10),
            due_date=today + timedelta(days=5),
            paid_date=None,
            status="Pending",
        ),
        RABillOut(
            id="ra-2",
            project_id="proj-2",
            project_name="Jaipur Municipal Ring Road",
            bill_number="RA-08",
            amount=4_500_000.0,
            retention_pct=5.0,
            raised_date=today - timedelta(days=5),
            due_date=today + timedelta(days=10),
            paid_date=None,
            status="Pending",
        ),
        RABillOut(
            id="ra-3",
            project_id="proj-3",
            project_name="Bhiwadi Industrial Logistics Park",
            bill_number="RA-04",
            amount=3_500_000.0,
            retention_pct=5.0,
            raised_date=today - timedelta(days=1),
            due_date=today + timedelta(days=14),
            paid_date=None,
            status="Pending",
        ),
        RABillOut(
            id="ra-4",
            project_id="proj-2",
            project_name="Jaipur Municipal Ring Road",
            bill_number="RA-05",
            amount=4_200_000.0,
            retention_pct=5.0,
            raised_date=today - timedelta(days=68),
            due_date=today - timedelta(days=38),
            paid_date=None,
            status="Overdue",
        ),
    ]


def get_sample_bank_facilities() -> list[BankFacilityOut]:
    """Return CC/OD and BG bank facilities tuned for Sharma Constructions."""
    return [
        BankFacilityOut(
            id="fac-1",
            bank_name="State Bank of India (SBI)",
            facility_type="CC/OD",
            limit_amount=35_000_000.0,
            used_amount=30_500_000.0,
            cash_in_hand=8_000_000.0,
            interest_rate_pct=10.25,
        ),
        BankFacilityOut(
            id="fac-2",
            bank_name="HDFC Bank",
            facility_type="CC/OD",
            limit_amount=20_000_000.0,
            used_amount=3_800_000.0,
            cash_in_hand=3_000_000.0,
            interest_rate_pct=10.75,
        ),
        BankFacilityOut(
            id="fac-3",
            bank_name="State Bank of India (SBI)",
            facility_type="BG",
            limit_amount=50_000_000.0,
            used_amount=26_000_000.0,
            cash_in_hand=0.0,
            interest_rate_pct=1.5,
        ),
    ]


def get_sample_bank_guarantees(as_of: date | None = None) -> list[BankGuaranteeOut]:
    """Return active BGs totaling ₹2.60 Cr, including one expiring in 18 days."""
    today = as_of or date.today()
    return [
        BankGuaranteeOut(
            id="bg-1",
            project_id="proj-1",
            project_name="NH-48 Highway Widening (Pkg III)",
            bg_number="BG-SBI-2024-118",
            bank_name="State Bank of India (SBI)",
            amount=11_000_000.0,
            margin_pct=20.0,
            margin_amount=2_200_000.0,
            issue_date=today - timedelta(days=347),
            expiry_date=today + timedelta(days=18),
            status="Active",
        ),
        BankGuaranteeOut(
            id="bg-2",
            project_id="proj-2",
            project_name="Jaipur Municipal Ring Road",
            bg_number="BG-SBI-2024-245",
            bank_name="State Bank of India (SBI)",
            amount=8_500_000.0,
            margin_pct=20.0,
            margin_amount=1_700_000.0,
            issue_date=today - timedelta(days=220),
            expiry_date=today + timedelta(days=145),
            status="Active",
        ),
        BankGuaranteeOut(
            id="bg-3",
            project_id="proj-3",
            project_name="Bhiwadi Industrial Logistics Park",
            bg_number="BG-SBI-2025-032",
            bank_name="State Bank of India (SBI)",
            amount=6_500_000.0,
            margin_pct=20.0,
            margin_amount=1_300_000.0,
            issue_date=today - timedelta(days=100),
            expiry_date=today + timedelta(days=265),
            status="Active",
        ),
    ]


# Cached extraction matching sample/LOA_New_Project_20Cr.pdf verbatim
NEW_PROJECT_LOA_EXTRACTION: dict[str, Any] = {
    "title": "NH-52 Six-Lane Elevated Corridor & Approaches - ₹20 Cr LOA",
    "client_name": "Public Works Department (NH Division), Rajasthan",
    "fields": [
        {
            "field_name": "contract_value",
            "label": "Contract Value (INR)",
            "value": 200_000_000,
            "display_value": "₹20,00,00,000 (₹20.00 Cr)",
            "unit": "INR",
            "source_quote": "1.1 Contract Value: The accepted Contract Value for the entire scope of work is Rs. 20,00,00,000",
            "page": 1,
            "clause_label": "Clause 1.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "duration_months",
            "label": "Duration (Months)",
            "value": 24,
            "display_value": "24 months",
            "unit": "months",
            "source_quote": "completed within 24 months from the Date of",
            "page": 1,
            "clause_label": "Clause 1.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "start_date",
            "label": "Start Date",
            "value": "2027-01-01",
            "display_value": "2027-01-01",
            "unit": "date",
            "source_quote": "01 January 2027 (2027-01-01)",
            "page": 1,
            "clause_label": "Clause 1.3",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "emd_amount",
            "label": "EMD Amount (INR)",
            "value": 2_000_000,
            "display_value": "₹20,00,000 (₹20.00 L)",
            "unit": "INR",
            "source_quote": "Rs. 20,00,000 (Rupees Twenty Lakhs Only), which shall remain valid until execution of the Contract",
            "page": 2,
            "clause_label": "Clause 2.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "pbg_pct",
            "label": "Performance Bank Guarantee (%)",
            "value": 10.0,
            "display_value": "10%",
            "unit": "%",
            "source_quote": "Performance Bank Guarantee (PBG) equivalent to 10% of the Contract Value from a Nationalised or",
            "page": 2,
            "clause_label": "Clause 2.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "retention_pct",
            "label": "Retention Money (%)",
            "value": 5.0,
            "display_value": "5%",
            "unit": "%",
            "source_quote": "3.1 Retention Money: Retention money at the rate of 5% shall be deducted from each Running Account",
            "page": 2,
            "clause_label": "Clause 3.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "payment_terms_days",
            "label": "Payment Terms (Days)",
            "value": 60,
            "display_value": "60 days",
            "unit": "days",
            "source_quote": "Certified RA bills shall be paid within sixty (60) days after RA bill certification",
            "page": 3,
            "clause_label": "Clause 4.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "mobilisation_advance_pct",
            "label": "Mobilisation Advance (%)",
            "value": 5.0,
            "display_value": "5%",
            "unit": "%",
            "source_quote": "4.2 Mobilisation Advance: An interest-bearing Mobilisation Advance of 5% of the Contract Value shall be",
            "page": 3,
            "clause_label": "Clause 4.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "defect_liability_months",
            "label": "Defect Liability Period (Months)",
            "value": 12,
            "display_value": "12 months",
            "unit": "months",
            "source_quote": "3.2 Defect Liability Period (DLP): The Defect Liability Period (DLP) shall be 12 months after completion of",
            "page": 2,
            "clause_label": "Clause 3.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
    ],
}

# Cached extraction matching sample/sharma_constructions_loa_20cr.pdf verbatim
SHARMA_LEGACY_LOA_EXTRACTION: dict[str, Any] = {
    "title": "NH-21 Four-Laning Corridor (Package IV) - ₹20 Cr LOA",
    "client_name": "Rajasthan State Road Development & Construction Corporation Ltd.",
    "fields": [
        {
            "field_name": "contract_value",
            "label": "Contract Value (INR)",
            "value": 200_000_000,
            "display_value": "₹20,00,00,000 (₹20.00 Cr)",
            "unit": "INR",
            "source_quote": "Accepted Contract Value: The total accepted contract price is Rs. 20,00,00,000",
            "page": 1,
            "clause_label": "Clause 1.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "duration_months",
            "label": "Duration (Months)",
            "value": 18,
            "display_value": "18 months",
            "unit": "months",
            "source_quote": "18 months",
            "page": 1,
            "clause_label": "Clause 1.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "start_date",
            "label": "Start Date",
            "value": "2026-12-18",
            "display_value": "2026-12-18",
            "unit": "date",
            "source_quote": "commence with effect from 2026-12-18 upon",
            "page": 1,
            "clause_label": "Clause 1.3",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "emd_amount",
            "label": "EMD Amount (INR)",
            "value": 2_500_000,
            "display_value": "₹25,00,000 (₹25.00 L)",
            "unit": "INR",
            "source_quote": "Deposit (EMD) of Rs. 25,00,000 (Rupees Twenty Five Lakhs Only)",
            "page": 2,
            "clause_label": "Clause 2.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "pbg_pct",
            "label": "Performance Bank Guarantee (%)",
            "value": 10.0,
            "display_value": "10%",
            "unit": "%",
            "source_quote": "an irrevocable Performance Bank Guarantee equal to 10% of the Contract Value (Rs. 2,00,00,000)",
            "page": 2,
            "clause_label": "Clause 2.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "retention_pct",
            "label": "Retention Money (%)",
            "value": 5.0,
            "display_value": "5%",
            "unit": "%",
            "source_quote": "A retention deduction of 5% shall be withheld from each Running Account",
            "page": 2,
            "clause_label": "Clause 3.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "payment_terms_days",
            "label": "Payment Terms (Days)",
            "value": 60,
            "display_value": "60 days",
            "unit": "days",
            "source_quote": "Certified Running Account (RA) bills shall be paid within 60 days from the date of",
            "page": 3,
            "clause_label": "Clause 4.1",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "mobilisation_advance_pct",
            "label": "Mobilisation Advance (%)",
            "value": 0.0,
            "display_value": "0%",
            "unit": "%",
            "source_quote": "Under this contract, 0% mobilisation advance is payable by the Employer.",
            "page": 3,
            "clause_label": "Clause 4.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
        {
            "field_name": "defect_liability_months",
            "label": "Defect Liability Period (Months)",
            "value": 12,
            "display_value": "12 months",
            "unit": "months",
            "source_quote": "The Defect Liability Period shall be 12 months from the date of issuance",
            "page": 2,
            "clause_label": "Clause 3.2",
            "status": "auto_verified",
            "verified": True,
            "kind": "fact",
            "is_derived": False,
        },
    ],
}

SAMPLE_LOA_EXTRACTIONS_BY_SHA256: dict[str, dict[str, Any]] = {
    LOA_NEW_PROJECT_20CR_SHA256: NEW_PROJECT_LOA_EXTRACTION,
    SHARMA_LOA_20CR_SHA256: SHARMA_LEGACY_LOA_EXTRACTION,
}

# Primary cached sample extraction alias
CACHED_SAMPLE_LOA_EXTRACTION: dict[str, Any] = NEW_PROJECT_LOA_EXTRACTION


def get_sample_extraction_by_sha256(sha256_hex: str) -> dict[str, Any] | None:
    """Return cached extraction JSON ONLY if pdf bytes SHA-256 matches a bundled sample LOA."""
    return SAMPLE_LOA_EXTRACTIONS_BY_SHA256.get(sha256_hex.lower())


def build_tender_fields_from_extraction(
    extraction: dict[str, Any],
    verified: bool | None = None,
) -> list[TenderField]:
    """Convert a cached sample extraction dictionary into TenderField models."""
    return [
        TenderField(
            field_name=item["field_name"],
            label=item["label"],
            value=item["value"],
            display_value=item["display_value"],
            unit=item.get("unit", ""),
            source_quote=item["source_quote"],
            page=item["page"],
            clause_label=item.get("clause_label", ""),
            status=item.get("status", "auto_verified"),
            verified=item.get("verified", True) if verified is None else verified,
            kind=item.get("kind", "fact"),
            match_score=100.0,
            required=item["field_name"] in KEY_REQUIRED_TENDER_FIELDS,
            is_derived=item.get("is_derived", False),
        )
        for item in extraction["fields"]
    ]


def get_cached_sample_tender_fields(
    verified: bool | None = None,
    sha256_hex: str | None = None,
) -> list[TenderField]:
    """Return TenderField models from a bundled sample LOA extraction."""
    extraction = (
        get_sample_extraction_by_sha256(sha256_hex)
        if sha256_hex
        else NEW_PROJECT_LOA_EXTRACTION
    ) or NEW_PROJECT_LOA_EXTRACTION
    return build_tender_fields_from_extraction(extraction, verified=verified)


def get_sample_bundle(as_of: date | None = None) -> dict[str, Any]:
    """Return complete Sharma Constructions portfolio dictionary."""
    return {
        "projects": get_sample_projects(as_of=as_of),
        "ra_bills": get_sample_ra_bills(as_of=as_of),
        "bank_facilities": get_sample_bank_facilities(),
        "bank_guarantees": get_sample_bank_guarantees(as_of=as_of),
        "tender_extraction": NEW_PROJECT_LOA_EXTRACTION,
    }
