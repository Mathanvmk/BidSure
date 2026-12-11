"""Generate tuned Sharma Constructions CSVs and sample LOA / scanned PDFs."""

from __future__ import annotations

import csv
import io
from datetime import date, timedelta
from pathlib import Path

from PIL import Image, ImageDraw
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

SAMPLE_DIR = Path(__file__).resolve().parent


def generate_csvs(as_of: date | None = None) -> None:
    """Write projects, RA bills, bank facilities, and bank guarantees CSV files."""
    today = as_of or date.today()

    projects_rows = [
        {
            "id": "proj-1",
            "name": "NH-48 Highway Widening (Pkg III)",
            "client_name": "National Highways Authority of India (NHAI)",
            "contract_value": 35000000,
            "total_cost": 30200000,
            "monthly_burn": 0,
            "retention_pct": 5.0,
            "retention_held": 1800000,
            "vendor_dues": 1000000,
            "start_date": (today - timedelta(days=180)).isoformat(),
            "end_date": (today + timedelta(days=180)).isoformat(),
            "status": "Ongoing",
        },
        {
            "id": "proj-2",
            "name": "Jaipur Municipal Ring Road",
            "client_name": "Jaipur Development Authority (JDA)",
            "contract_value": 25000000,
            "total_cost": 21500000,
            "monthly_burn": 0,
            "retention_pct": 5.0,
            "retention_held": 1200000,
            "vendor_dues": 600000,
            "start_date": (today - timedelta(days=140)).isoformat(),
            "end_date": (today + timedelta(days=160)).isoformat(),
            "status": "Ongoing",
        },
        {
            "id": "proj-3",
            "name": "Bhiwadi Industrial Logistics Park",
            "client_name": "RIICO Rajasthan",
            "contract_value": 20000000,
            "total_cost": 17400000,
            "monthly_burn": 0,
            "retention_pct": 5.0,
            "retention_held": 1000000,
            "vendor_dues": 400000,
            "start_date": (today - timedelta(days=90)).isoformat(),
            "end_date": (today + timedelta(days=210)).isoformat(),
            "status": "Ongoing",
        },
        {
            "id": "proj-4",
            "name": "Alwar District Hospital Annex",
            "client_name": "Rajasthan PWD",
            "contract_value": 95000000,
            "total_cost": 82200000,
            "monthly_burn": 0,
            "retention_pct": 5.0,
            "retention_held": 3800000,
            "vendor_dues": 0,
            "start_date": (today - timedelta(days=780)).isoformat(),
            "end_date": (today - timedelta(days=410)).isoformat(),
            "status": "Completed",
        },
        {
            "id": "proj-5",
            "name": "Kota Smart City Drainage Phase I",
            "client_name": "Kota Smart City Ltd",
            "contract_value": 72000000,
            "total_cost": 63400000,
            "monthly_burn": 0,
            "retention_pct": 5.0,
            "retention_held": 0,
            "vendor_dues": 0,
            "start_date": (today - timedelta(days=920)).isoformat(),
            "end_date": (today - timedelta(days=560)).isoformat(),
            "status": "Completed",
        },
    ]
    _write_csv(SAMPLE_DIR / "projects.csv", projects_rows)

    ra_bills_rows = [
        {
            "id": "ra-1",
            "project_id": "proj-1",
            "project_name": "NH-48 Highway Widening (Pkg III)",
            "bill_number": "RA-11",
            "amount": 6000000,
            "retention_pct": 5.0,
            "raised_date": (today - timedelta(days=10)).isoformat(),
            "due_date": (today + timedelta(days=5)).isoformat(),
            "paid_date": "",
            "status": "Pending",
        },
        {
            "id": "ra-2",
            "project_id": "proj-2",
            "project_name": "Jaipur Municipal Ring Road",
            "bill_number": "RA-08",
            "amount": 4500000,
            "retention_pct": 5.0,
            "raised_date": (today - timedelta(days=5)).isoformat(),
            "due_date": (today + timedelta(days=10)).isoformat(),
            "paid_date": "",
            "status": "Pending",
        },
        {
            "id": "ra-3",
            "project_id": "proj-3",
            "project_name": "Bhiwadi Industrial Logistics Park",
            "bill_number": "RA-04",
            "amount": 3500000,
            "retention_pct": 5.0,
            "raised_date": (today - timedelta(days=1)).isoformat(),
            "due_date": (today + timedelta(days=14)).isoformat(),
            "paid_date": "",
            "status": "Pending",
        },
        {
            "id": "ra-4",
            "project_id": "proj-2",
            "project_name": "Jaipur Municipal Ring Road",
            "bill_number": "RA-05",
            "amount": 4200000,
            "retention_pct": 5.0,
            "raised_date": (today - timedelta(days=68)).isoformat(),
            "due_date": (today - timedelta(days=38)).isoformat(),
            "paid_date": "",
            "status": "Overdue",
        },
    ]
    _write_csv(SAMPLE_DIR / "ra_bills.csv", ra_bills_rows)

    bank_facilities_rows = [
        {
            "id": "fac-1",
            "bank_name": "State Bank of India (SBI)",
            "facility_type": "CC/OD",
            "limit_amount": 35000000,
            "used_amount": 30500000,
            "cash_in_hand": 8000000,
            "interest_rate_pct": 10.25,
        },
        {
            "id": "fac-2",
            "bank_name": "HDFC Bank",
            "facility_type": "CC/OD",
            "limit_amount": 20000000,
            "used_amount": 6500000,
            "cash_in_hand": 3000000,
            "interest_rate_pct": 10.75,
        },
        {
            "id": "fac-3",
            "bank_name": "State Bank of India (SBI)",
            "facility_type": "BG",
            "limit_amount": 50000000,
            "used_amount": 26000000,
            "cash_in_hand": 0,
            "interest_rate_pct": 1.5,
        },
    ]
    _write_csv(SAMPLE_DIR / "bank_facilities.csv", bank_facilities_rows)

    bg_rows = [
        {
            "id": "bg-1",
            "project_id": "proj-1",
            "project_name": "NH-48 Highway Widening (Pkg III)",
            "bg_number": "BG-SBI-2024-118",
            "bank_name": "State Bank of India (SBI)",
            "amount": 11000000,
            "margin_pct": 20.0,
            "margin_amount": 2200000,
            "issue_date": (today - timedelta(days=347)).isoformat(),
            "expiry_date": (today + timedelta(days=18)).isoformat(),
            "status": "Active",
        },
        {
            "id": "bg-2",
            "project_id": "proj-2",
            "project_name": "Jaipur Municipal Ring Road",
            "bg_number": "BG-SBI-2024-245",
            "bank_name": "State Bank of India (SBI)",
            "amount": 8500000,
            "margin_pct": 20.0,
            "margin_amount": 1700000,
            "issue_date": (today - timedelta(days=220)).isoformat(),
            "expiry_date": (today + timedelta(days=145)).isoformat(),
            "status": "Active",
        },
        {
            "id": "bg-3",
            "project_id": "proj-3",
            "project_name": "Bhiwadi Industrial Logistics Park",
            "bg_number": "BG-SBI-2025-032",
            "bank_name": "State Bank of India (SBI)",
            "amount": 6500000,
            "margin_pct": 20.0,
            "margin_amount": 1300000,
            "issue_date": (today - timedelta(days=100)).isoformat(),
            "expiry_date": (today + timedelta(days=265)).isoformat(),
            "status": "Active",
        },
    ]
    _write_csv(SAMPLE_DIR / "bank_guarantees.csv", bg_rows)


def _write_csv(path: Path, rows: list[dict]) -> None:
    if not rows:
        return
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def generate_loa_pdf(as_of: date | None = None) -> Path:
    """Create the legacy 3-page ₹20 Cr LOA PDF (sharma_constructions_loa_20cr.pdf)."""
    today = as_of or date(2026, 12, 11)
    pdf_path = SAMPLE_DIR / "sharma_constructions_loa_20cr.pdf"

    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=A4,
        rightMargin=20 * mm,
        leftMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title="Letter of Acceptance - NH-21 Four-Laning Corridor",
        author="Rajasthan State Road Development & Construction Corporation Ltd.",
    )

    styles = getSampleStyleSheet()
    header_style = ParagraphStyle(
        "LoaHeader",
        parent=styles["Heading1"],
        fontSize=14,
        leading=18,
        textColor=colors.HexColor("#0B1026"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "LoaSub",
        parent=styles["Heading2"],
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#1E293B"),
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "LoaBody",
        parent=styles["BodyText"],
        fontSize=10,
        leading=14.5,
        spaceAfter=6,
    )

    story = []
    story.append(
        Paragraph(
            "RAJASTHAN STATE ROAD DEVELOPMENT & CONSTRUCTION CORPORATION LTD.",
            header_style,
        )
    )
    story.append(
        Paragraph(
            "Office of the Chief Project Manager (Highways), Setu Bhawan, Jaipur - 302004",
            body_style,
        )
    )
    story.append(Spacer(1, 4 * mm))
    story.append(
        Paragraph(
            f"<b>Ref No:</b> RSRDC/NH-21/LOA/2026/418 &nbsp;&nbsp;&nbsp;&nbsp; <b>Date:</b> {today.isoformat()}",
            body_style,
        )
    )
    story.append(Paragraph("<b>LETTER OF ACCEPTANCE (LOA)</b>", sub_style))
    story.append(
        Paragraph(
            "<b>To:</b><br/>M/s Sharma Constructions<br/>Plot 42, Tonk Road Industrial Estate, Jaipur - 302018",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "<b>Subject:</b> Four-Laning and Strengthening of NH-21 Bypass Corridor (Package IV, Ch. 18+400 to Ch. 34+900) on EPC Mode.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "Dear Sir/Madam,<br/>With reference to your financial bid opened on the e-Procurement portal, "
            "the Competent Authority is pleased to issue this Letter of Acceptance (LOA) for execution of the above work "
            "subject to the commercial and technical terms stated below.",
            body_style,
        )
    )
    story.append(Paragraph("1. Contract Price and Completion Schedule", sub_style))
    story.append(
        Paragraph(
            "1.1 Accepted Contract Value: The total accepted contract price is Rs. 20,00,00,000 (Rupees Twenty Crore Only), "
            "inclusive of all applicable GST, royalties, and statutory levies.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "1.2 Stipulated Duration: The entire work shall be completed within a stipulated contract duration of 18 months "
            "from the Appointed Date.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            f"1.3 Commencement / Start Date: Mobilisation at site shall commence with effect from {(today + timedelta(days=7)).isoformat()} "
            "upon submission of Performance Security.",
            body_style,
        )
    )

    summary_table = Table(
        [
            ["Clause", "Particulars", "Accepted Terms"],
            ["1.1", "Accepted Contract Value", "Rs. 20,00,00,000 (Rs. 20.00 Cr)"],
            ["1.2", "Contract Duration", "18 months"],
            ["2.1", "Earnest Money Deposit (EMD)", "Rs. 25,00,000 (Rs. 25.00 Lakhs)"],
            ["2.2", "Performance Bank Guarantee (PBG)", "10% of Contract Value (Rs. 2.00 Cr)"],
        ],
        colWidths=[22 * mm, 75 * mm, 70 * mm],
    )
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0B1026")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(Spacer(1, 3 * mm))
    story.append(summary_table)

    story.append(PageBreak())
    story.append(Paragraph("2. Earnest Money Deposit and Performance Security", sub_style))
    story.append(
        Paragraph(
            "2.1 Earnest Money Deposit (EMD): The contractor has furnished / shall maintain an Earnest Money Deposit (EMD) of "
            "Rs. 25,00,000 (Rupees Twenty Five Lakhs Only) valid until signing of the Contract Agreement.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "2.2 Performance Bank Guarantee (PBG): Within 15 days of receipt of this LOA, the contractor shall submit an "
            "irrevocable Performance Bank Guarantee equal to 10% of the Contract Value (Rs. 2,00,00,000) from a Scheduled Commercial Bank, "
            "valid up to 60 days beyond the Defect Liability Period.",
            body_style,
        )
    )
    story.append(Paragraph("3. Retention Money and Defect Liability Period", sub_style))
    story.append(
        Paragraph(
            "3.1 Retention Money Deduction: A retention deduction of 5% shall be withheld from each Running Account (RA) bill "
            "certified by the Engineer-in-Charge until completion.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "3.2 Defect Liability Period (DLP): The Defect Liability Period shall be 12 months from the date of issuance of the "
            "Completion Certificate. Retention money shall be released after successful expiry of the DLP.",
            body_style,
        )
    )

    story.append(PageBreak())
    story.append(Paragraph("4. Running Account (RA) Billing & Payment Terms", sub_style))
    story.append(
        Paragraph(
            "4.1 Payment Terms: Certified Running Account (RA) bills shall be paid within 60 days from the date of submission "
            "of complete measurement books and tax invoice to the Employer.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "4.2 Mobilisation Advance: Under this contract, 0% mobilisation advance is payable by the Employer. The contractor "
            "must arrange initial working capital independently.",
            body_style,
        )
    )
    story.append(Paragraph("5. General Conditions & Acceptance", sub_style))
    story.append(
        Paragraph(
            "5.1 Liquidated Damages: Delay in achieving milestones shall attract liquidated damages at 0.05% of Contract Value "
            "per day, capped at 10% of Contract Value.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "5.2 Duplicate Acceptance: Please return a signed copy of this LOA within 7 days as confirmation of acceptance.",
            body_style,
        )
    )
    story.append(Spacer(1, 10 * mm))
    story.append(Paragraph("For Rajasthan State Road Development & Construction Corp. Ltd.", body_style))
    story.append(Paragraph("<b>Chief Project Manager (Highways)</b>", body_style))

    doc.build(story)
    return pdf_path


def generate_new_project_loa_pdf() -> Path:
    """Create sample/LOA_New_Project_20Cr.pdf with realistic distractors and exact target terms."""
    pdf_path = SAMPLE_DIR / "LOA_New_Project_20Cr.pdf"
    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=A4,
        rightMargin=20 * mm,
        leftMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title="Letter of Acceptance - NH-52 Six-Lane Flyover & Approaches",
        author="Public Works Department (NH Division), Government of Rajasthan",
    )

    styles = getSampleStyleSheet()
    header_style = ParagraphStyle(
        "NewLoaHeader",
        parent=styles["Heading1"],
        fontSize=14,
        leading=18,
        textColor=colors.HexColor("#0B1026"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "NewLoaSub",
        parent=styles["Heading2"],
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#1E293B"),
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "NewLoaBody",
        parent=styles["BodyText"],
        fontSize=10,
        leading=14.5,
        spaceAfter=6,
    )

    story = []

    # --- PAGE 1 ---
    story.append(
        Paragraph(
            "PUBLIC WORKS DEPARTMENT (NATIONAL HIGHWAYS DIVISION), RAJASTHAN",
            header_style,
        )
    )
    story.append(
        Paragraph(
            "Nirman Bhawan, Jacob Road, Civil Lines, Jaipur - 302006",
            body_style,
        )
    )
    story.append(Spacer(1, 4 * mm))
    story.append(
        Paragraph(
            "<b>Letter Ref:</b> PWD/NH-52/LOA/2026-27/904 &nbsp;&nbsp;&nbsp;&nbsp; <b>Letter Date:</b> 2026-12-05",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "<b>Tender Notice Date:</b> 2026-10-18 &nbsp;&nbsp;&nbsp;&nbsp; <b>Bid Opening Date:</b> 2026-11-22",
            body_style,
        )
    )
    story.append(Paragraph("<b>LETTER OF ACCEPTANCE (LOA)</b>", sub_style))
    story.append(
        Paragraph(
            "<b>To:</b><br/>M/s Sharma Constructions<br/>Plot 42, Tonk Road Industrial Estate, Jaipur - 302018",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "<b>Subject:</b> Construction of Six-Lane Elevated Corridor & Approaches on NH-52 (Ch. 102+000 to Ch. 108+500) on EPC Basis.",
            body_style,
        )
    )
    story.append(Paragraph("1. Contract Price, Period & Commencement", sub_style))
    story.append(
        Paragraph(
            "1.1 Contract Value: The accepted Contract Value for the entire scope of work is Rs. 20,00,00,000 "
            "(Rupees Twenty Crore Only), inclusive of GST and all statutory taxes.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "1.2 Contract Period: The entire project works shall be completed within 24 months from the Date of Commencement.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "1.3 Date of Commencement: The official Date of Commencement of works shall be 01 January 2027 (2027-01-01), "
            "subject to submission of Performance Security.",
            body_style,
        )
    )

    summary_table = Table(
        [
            ["Clause", "Key Commercial Term", "Approved Value"],
            ["1.1", "Accepted Contract Value", "Rs. 20,00,00,000"],
            ["1.2", "Completion / Contract Period", "24 months"],
            ["1.3", "Date of Commencement", "01 January 2027 (2027-01-01)"],
            ["2.1", "Earnest Money Deposit (EMD)", "Rs. 20,00,000"],
            ["2.2", "Performance Bank Guarantee (PBG)", "10% of Contract Value"],
        ],
        colWidths=[22 * mm, 80 * mm, 65 * mm],
    )
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0B1026")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(Spacer(1, 3 * mm))
    story.append(summary_table)

    # --- PAGE 2 ---
    story.append(PageBreak())
    story.append(Paragraph("2. Earnest Money Deposit and Performance Security", sub_style))
    story.append(
        Paragraph(
            "2.1 Earnest Money Deposit (EMD): The Bidder has deposited Earnest Money Deposit (EMD) amounting to "
            "Rs. 20,00,000 (Rupees Twenty Lakhs Only), which shall remain valid until execution of the Contract Agreement.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "2.2 Performance Security (PBG): Within 14 days of issue of this LOA, the Contractor shall furnish a "
            "Performance Bank Guarantee (PBG) equivalent to 10% of the Contract Value from a Nationalised or Scheduled Bank.",
            body_style,
        )
    )
    story.append(Paragraph("3. Retention Money & Defect Liability Period", sub_style))
    story.append(
        Paragraph(
            "3.1 Retention Money: Retention money at the rate of 5% shall be deducted from each Running Account (RA) bill "
            "certified by the Engineer.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "3.2 Defect Liability Period (DLP): The Defect Liability Period (DLP) shall be 12 months after completion "
            "of the entire works and issuance of the Taking-Over Certificate.",
            body_style,
        )
    )

    # --- PAGE 3 ---
    story.append(PageBreak())
    story.append(Paragraph("4. Billing, Payment Terms & Mobilisation Advance", sub_style))
    story.append(
        Paragraph(
            "4.1 Payment Terms: Certified RA bills shall be paid within sixty (60) days after RA bill certification "
            "and submission of GST tax invoice.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "4.2 Mobilisation Advance: An interest-bearing Mobilisation Advance of 5% of the Contract Value shall be payable "
            "against submission of an unconditional Bank Guarantee of equal amount.",
            body_style,
        )
    )
    story.append(Paragraph("5. Acceptance & Execution", sub_style))
    story.append(
        Paragraph(
            "5.1 Delay Damages: Delay in milestone completion attracts liquidated damages of 0.05% per day, capped at 10%.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "5.2 Sign and return duplicate copy by 2026-12-15 as token of unconditional acceptance.",
            body_style,
        )
    )
    story.append(Spacer(1, 10 * mm))
    story.append(Paragraph("Chief Engineer (NH), Public Works Department, Rajasthan", body_style))

    doc.build(story)
    return pdf_path


def generate_scanned_no_text_pdf() -> Path:
    """Create sample/TEST_Scanned_LOA_no_text.pdf as an image-only PDF with zero extractable text."""
    pdf_path = SAMPLE_DIR / "TEST_Scanned_LOA_no_text.pdf"

    # Render synthetic scanned document page into an RGB raster image (no vector text layer)
    img = Image.new("RGB", (1240, 1754), color=(246, 244, 238))
    draw = ImageDraw.Draw(img)
    draw.rectangle([70, 70, 1170, 1684], outline=(110, 110, 110), width=3)
    draw.text((120, 130), "SCANNED LETTER OF ACCEPTANCE (IMAGE ONLY)", fill=(35, 35, 35))
    draw.line([(120, 165), (1100, 165)], fill=(90, 90, 90), width=2)
    lines = [
        "Ref: PWD/SCAN/2026/001",
        "Contractor: M/s Sharma Constructions",
        "Contract Value: Rs. 15,00,00,000 (Scanned Stamp / Unselectable Raster)",
        "Duration: 18 Months   |   PBG: 10%   |   Retention: 5%",
        "Payment Terms: 45 Days from certification",
        "[Stamp & Signature Seal - No OCR Text Layer Present]",
    ]
    y = 240
    for line in lines:
        draw.text((120, y), line, fill=(55, 55, 55))
        y += 55

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    c = canvas.Canvas(str(pdf_path), pagesize=A4)
    page_w, page_h = A4
    c.drawImage(ImageReader(buf), 0, 0, width=page_w, height=page_h)
    c.showPage()
    c.save()
    return pdf_path


if __name__ == "__main__":
    generate_csvs()
    p1 = generate_loa_pdf()
    p2 = generate_new_project_loa_pdf()
    p3 = generate_scanned_no_text_pdf()
    print(f"Generated CSVs, {p1.name}, {p2.name}, {p3.name}")
