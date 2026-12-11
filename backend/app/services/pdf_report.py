from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

MANDATORY_DISCLAIMER = (
    "Decision support only. Not a credit score, lender approval or guaranteed bid recommendation."
)

NAVY_DARK = colors.HexColor("#0B1026")
NAVY_CARD = colors.HexColor("#121A3A")
GOLD_ACCENT = colors.HexColor("#F7B04A")
BORDER_HEX = colors.HexColor("#CBD5E1")
ROW_ALT = colors.HexColor("#F8FAFC")
TEXT_DARK = colors.HexColor("#0F172A")
TEXT_MUTED = colors.HexColor("#475569")

OUTCOME_COLORS = {
    "PROCEED": (colors.HexColor("#065F46"), colors.HexColor("#D1FAE5")),
    "REASSESS": (colors.HexColor("#92400E"), colors.HexColor("#FEF3C7")),
    "DEFER": (colors.HexColor("#991B1B"), colors.HexColor("#FEE2E2")),
    "RENEGOTIATE": (colors.HexColor("#3730A3"), colors.HexColor("#E0E7FF")),
}


def format_inr_pdf(amount: Optional[float]) -> str:
    """Format INR values cleanly using ASCII 'Rs.' so ReportLab built-in fonts never show missing glyphs."""
    if amount is None:
        return "N/A"
    sign = "-" if amount < 0 else ""
    val = abs(float(amount))
    if val >= 10_000_000:
        return f"{sign}Rs. {val / 10_000_000:.2f} Cr"
    if val >= 100_000:
        return f"{sign}Rs. {val / 100_000:.2f} L"
    return f"{sign}Rs. {val:,.0f}"


def _format_field_value(field_name: str, val: Any) -> str:
    if val is None or str(val).strip() == "":
        return "-"
    s = str(val).strip()
    if field_name in {"contract_value", "emd_amount"}:
        try:
            return format_inr_pdf(float(s))
        except ValueError:
            return s
    if field_name.endswith("_pct"):
        return f"{s}%"
    if field_name.endswith("_days"):
        return f"{s} days"
    if field_name.endswith("_months"):
        return f"{s} months"
    return s


def generate_decision_report_pdf(
    contractor: Dict[str, Any],
    tender: Dict[str, Any],
    fields: List[Dict[str, Any]],
    simulation: Dict[str, Any],
    decision: Optional[Dict[str, Any]] = None,
) -> bytes:
    """Build a branded BidSure Decision Report PDF and return its bytes."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
        title="BidSure Decision Report",
        author="BidSure",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "BidSureTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        textColor=colors.white,
        leading=22,
    )
    subtitle_style = ParagraphStyle(
        "BidSureSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        textColor=colors.HexColor("#CBD5E1"),
        leading=12,
    )
    section_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        textColor=NAVY_DARK,
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "BodySmall",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        textColor=TEXT_DARK,
        leading=11.5,
    )
    muted_style = ParagraphStyle(
        "MutedSmall",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        textColor=TEXT_MUTED,
        leading=10.5,
    )

    story: List[Any] = []

    # 1. Branded Header
    contractor_name = contractor.get("name", "Sharma Constructions")
    tender_title = tender.get("title") or tender.get("filename") or "Tender Evaluation"
    generated_at = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    ca_verified = bool((decision or {}).get("ca_verified", False))
    ca_badge = "CA VERIFIED" if ca_verified else "PENDING CA REVIEW"

    header_table = Table(
        [
            [
                Paragraph("<b>BidSure</b> Decision Support Report", title_style),
                Paragraph(f"<b>{ca_badge}</b><br/>{generated_at}", subtitle_style),
            ],
            [
                Paragraph(
                    f"Contractor: <b>{contractor_name}</b> | Project: <b>{tender_title}</b>",
                    subtitle_style,
                ),
                Paragraph(
                    f"GSTIN: {contractor.get('gstin') or '07AABCS1429B1Z5'}",
                    subtitle_style,
                ),
            ],
        ],
        colWidths=[122 * mm, 56 * mm],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY_DARK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, 0), 10),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 10),
                ("LINEBELOW", (0, 1), (-1, 1), 2, GOLD_ACCENT),
            ]
        )
    )
    story.append(header_table)
    story.append(Spacer(1, 8))

    # 2. Decision Outcome Banner
    outcome = str(simulation.get("outcome") or (decision or {}).get("outcome") or "REASSESS").upper()
    fg_col, bg_col = OUTCOME_COLORS.get(outcome, OUTCOME_COLORS["REASSESS"])
    max_safe = (decision or {}).get("max_safe_contract_value") or simulation.get("max_safe_contract_value")
    max_safe_text = f"Max Safe Contract Value: <b>{format_inr_pdf(max_safe)}</b>" if max_safe else ""

    outcome_style = ParagraphStyle(
        "OutcomeStyle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=13,
        textColor=fg_col,
        leading=16,
    )
    banner_table = Table(
        [
            [
                Paragraph(f"RECOMMENDED DECISION: {outcome}", outcome_style),
                Paragraph(max_safe_text, body_style),
            ]
        ],
        colWidths=[108 * mm, 70 * mm],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), bg_col),
                ("BOX", (0, 0), (-1, -1), 1, fg_col),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(banner_table)
    story.append(Spacer(1, 6))

    # Key Reasons
    reasons = simulation.get("reasons") or []
    if reasons:
        story.append(Paragraph("Key Decision Drivers", section_style))
        for r in reasons[:4]:
            title = r.get("title", "")
            summary = r.get("summary", "")
            story.append(Paragraph(f"• <b>{title}:</b> {summary}", body_style))
        story.append(Spacer(1, 4))

    # 3. Verified Inputs with Source Quotes
    story.append(Paragraph("Verified Tender Inputs & Source Traceability", section_style))
    input_rows: List[List[Any]] = [
        [
            Paragraph("<b>Field</b>", body_style),
            Paragraph("<b>Value</b>", body_style),
            Paragraph("<b>Type</b>", body_style),
            Paragraph("<b>Source Quote & Page</b>", body_style),
        ]
    ]
    for f in fields:
        fname = f.get("field_name", "")
        label = f.get("label") or fname.replace("_", " ").title()
        val_txt = _format_field_value(fname, f.get("value"))
        kind = str(f.get("kind", "fact")).upper()
        verified_mark = "Verified" if f.get("verified") else str(f.get("status", "Needs review"))
        quote = str(f.get("source_quote") or "-")
        if len(quote) > 120:
            quote = quote[:117] + "..."
        page_no = f.get("page", 1)
        input_rows.append(
            [
                Paragraph(label, body_style),
                Paragraph(f"<b>{val_txt}</b>", body_style),
                Paragraph(f"{kind}<br/><i>{verified_mark}</i>", muted_style),
                Paragraph(f"\"{quote}\" (p.{page_no})", muted_style),
            ]
        )
    inputs_table = Table(input_rows, colWidths=[42 * mm, 32 * mm, 26 * mm, 78 * mm], repeatRows=1)
    inputs_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER_HEX),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ROW_ALT]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(inputs_table)
    story.append(Spacer(1, 6))

    # 4. Rule Checklist
    rules = simulation.get("rules") or []
    if rules:
        story.append(Paragraph("Financial Guardrail Rule Checklist", section_style))
        rule_rows: List[List[Any]] = [
            [
                Paragraph("<b>Rule</b>", body_style),
                Paragraph("<b>Status</b>", body_style),
                Paragraph("<b>Observed vs Limit / Detail</b>", body_style),
            ]
        ]
        for rule in rules:
            passed = bool(rule.get("passed"))
            status_txt = "PASS" if passed else "FAIL"
            status_col = "#065F46" if passed else "#991B1B"
            detail = rule.get("message") or rule.get("detail") or ""
            rule_name = rule.get("name") or rule.get("rule_name") or rule.get("code") or "Rule"
            rule_rows.append(
                [
                    Paragraph(str(rule_name), body_style),
                    Paragraph(f"<font color='{status_col}'><b>{status_txt}</b></font>", body_style),
                    Paragraph(str(detail), muted_style),
                ]
            )
        rules_table = Table(rule_rows, colWidths=[52 * mm, 20 * mm, 106 * mm], repeatRows=1)
        rules_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_HEX),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ROW_ALT]),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(rules_table)
        story.append(Spacer(1, 6))

    # 5. Before / After Impact Table
    before_after = simulation.get("before_after") or {}
    if before_after:
        story.append(Paragraph("Before vs After Impact Summary", section_style))
        ba_rows: List[List[Any]] = [
            [
                Paragraph("<b>Metric</b>", body_style),
                Paragraph("<b>Baseline (Without Project)</b>", body_style),
                Paragraph("<b>With New Project</b>", body_style),
            ]
        ]

        def _extract_pair(before_key: str, after_key: str) -> tuple[Any, Any]:
            return before_after.get(before_key), before_after.get(after_key)

        metric_defs = [
            ("Lowest Cash Point", "baseline_lowest_cash_point", "lowest_cash_point"),
            ("Peak Funding Gap", "peak_funding_gap_before", "peak_funding_gap"),
            ("Bank Guarantee Used", "bg_used_before", "bg_used_after"),
            ("CC/OD Utilized Peak", "cc_od_used_before", "cc_od_used_after"),
        ]
        for label, b_key, a_key in metric_defs:
            b_val, a_val = _extract_pair(b_key, a_key)
            ba_rows.append(
                [
                    Paragraph(label, body_style),
                    Paragraph(format_inr_pdf(b_val) if isinstance(b_val, (int, float)) else str(b_val or "-"), body_style),
                    Paragraph(format_inr_pdf(a_val) if isinstance(a_val, (int, float)) else str(a_val or "-"), body_style),
                ]
            )

        ba_table = Table(ba_rows, colWidths=[64 * mm, 57 * mm, 57 * mm], repeatRows=1)
        ba_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_HEX),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ROW_ALT]),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(ba_table)
        story.append(Spacer(1, 6))

    # 6. 13-Week Cash Flow Summary
    weekly_series = simulation.get("weekly_series") or []
    if weekly_series:
        story.append(Paragraph("13-Week Liquidity Projection Summary", section_style))
        wk_rows: List[List[Any]] = [
            [
                Paragraph("<b>Week</b>", body_style),
                Paragraph("<b>Baseline Cash</b>", body_style),
                Paragraph("<b>With Project</b>", body_style),
                Paragraph("<b>CC/OD Headroom Floor</b>", body_style),
            ]
        ]
        for pt in weekly_series[:13]:
            wk_label = pt.get("label") or pt.get("week_label") or f"W{pt.get('week', '')}"
            base_c = pt.get("baseline_cash") if pt.get("baseline_cash") is not None else pt.get("baseline")
            proj_c = pt.get("with_project_cash") if pt.get("with_project_cash") is not None else pt.get("with_project")
            limit_c = pt.get("cc_od_limit_line")
            wk_rows.append(
                [
                    Paragraph(str(wk_label), muted_style),
                    Paragraph(format_inr_pdf(base_c) if isinstance(base_c, (int, float)) else "-", muted_style),
                    Paragraph(format_inr_pdf(proj_c) if isinstance(proj_c, (int, float)) else "-", body_style),
                    Paragraph(format_inr_pdf(limit_c) if isinstance(limit_c, (int, float)) else "-", muted_style),
                ]
            )
        wk_table = Table(wk_rows, colWidths=[36 * mm, 47 * mm, 47 * mm, 48 * mm], repeatRows=1)
        wk_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_HEX),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ROW_ALT]),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(wk_table)
        story.append(Spacer(1, 8))

    # 7. Mandatory Disclaimer
    disc_table = Table(
        [[Paragraph(f"<b>Disclaimer:</b> {MANDATORY_DISCLAIMER}", muted_style)]],
        colWidths=[178 * mm],
    )
    disc_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F1F5F9")),
                ("BOX", (0, 0), (-1, -1), 0.6, BORDER_HEX),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(disc_table)

    doc.build(story)
    return buf.getvalue()
