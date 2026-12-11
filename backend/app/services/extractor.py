from __future__ import annotations

import hashlib
import json
import logging
import os
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pymupdf as fitz
from dotenv import load_dotenv
from rapidfuzz import fuzz, process

from app.config import KEY_REQUIRED_TENDER_FIELDS, get_settings
from app.schemas import TenderField, TenderPageText
from app.seed.sample_data import get_sample_extraction_by_sha256

load_dotenv(override=False)

logger = logging.getLogger("bidsure.extractor")

STANDARD_FIELD_ALIASES: Dict[str, List[str]] = {
    "contract_value": [
        "contract value",
        "accepted contract amount",
        "accepted contract value",
        "contract price",
        "letter of acceptance value",
        "loa value",
        "awarded value",
        "tender value",
        "total contract sum",
        "accepted bid price",
    ],
    "duration_months": [
        "duration months",
        "completion period",
        "time for completion",
        "contract duration",
        "project duration",
        "stipulated period of completion",
        "period of completion",
        "contract period",
    ],
    "start_date": [
        "start date",
        "commencement date",
        "date of commencement",
        "date of start",
    ],
    "emd_amount": [
        "emd",
        "earnest money deposit",
        "bid security",
        "earnest money",
        "emd amount",
    ],
    "pbg_pct": [
        "pbg",
        "performance bank guarantee",
        "performance security",
        "security deposit",
        "performance guarantee",
        "pbg percentage",
        "initial performance security",
    ],
    "retention_pct": [
        "retention",
        "retention money",
        "retention percentage",
        "retention deduction",
        "security retention",
        "ra bill retention",
    ],
    "payment_terms_days": [
        "payment terms",
        "payment terms days",
        "ra bill payment",
        "payment period",
        "credit period",
        "time for payment",
        "bill settlement period",
        "payment cycle",
    ],
    "mobilisation_advance_pct": [
        "mobilisation advance",
        "mobilization advance",
        "mob advance",
        "advance payment",
        "mobilisation advance percentage",
    ],
    "defect_liability_months": [
        "defect liability period",
        "defect liability months",
        "dlp",
        "defects liability period",
        "maintenance period",
        "warranty period",
    ],
}

FIELD_ORDER: Tuple[str, ...] = (
    "contract_value",
    "duration_months",
    "start_date",
    "emd_amount",
    "pbg_pct",
    "retention_pct",
    "payment_terms_days",
    "mobilisation_advance_pct",
    "defect_liability_months",
)

FIELD_LABELS: Dict[str, str] = {
    "contract_value": "Contract Value (INR)",
    "duration_months": "Duration (Months)",
    "start_date": "Start Date",
    "emd_amount": "EMD Amount (INR)",
    "pbg_pct": "Performance Bank Guarantee (%)",
    "retention_pct": "Retention Money (%)",
    "payment_terms_days": "Payment Terms (Days)",
    "mobilisation_advance_pct": "Mobilisation Advance (%)",
    "defect_liability_months": "Defect Liability Period (Months)",
}

FIELD_UNITS: Dict[str, str] = {
    "contract_value": "INR",
    "duration_months": "months",
    "start_date": "date",
    "emd_amount": "INR",
    "pbg_pct": "%",
    "retention_pct": "%",
    "payment_terms_days": "days",
    "mobilisation_advance_pct": "%",
    "defect_liability_months": "months",
}

AUTO_VERIFY_QUOTE_THRESHOLD = 90.0
MIN_EXTRACTABLE_TEXT_CHARS = 40

WORD_NUMBERS: Dict[str, int] = {
    "zero": 0,
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "thirteen": 13,
    "fourteen": 14,
    "fifteen": 15,
    "sixteen": 16,
    "seventeen": 17,
    "eighteen": 18,
    "nineteen": 19,
    "twenty": 20,
    "twenty-one": 21,
    "twenty one": 21,
    "twenty-two": 22,
    "twenty two": 22,
    "twenty-four": 24,
    "twenty four": 24,
    "thirty": 30,
    "thirty-six": 36,
    "thirty six": 36,
    "forty": 40,
    "forty-five": 45,
    "forty five": 45,
    "fifty": 50,
    "sixty": 60,
    "seventy": 70,
    "seventy-five": 75,
    "seventy five": 75,
    "eighty": 80,
    "ninety": 90,
    "hundred": 100,
    "one hundred": 100,
    "one hundred twenty": 120,
}


@dataclass
class ExtractionOutput:
    title: str
    client_name: str
    pages: List[TenderPageText]
    fields: List[TenderField]
    extraction_source: str
    extraction_warning: str = ""
    is_scanned: bool = False
    manual_entry_required: bool = False


def get_gemini_config() -> Tuple[str, str]:
    load_dotenv(override=False)
    settings = get_settings()
    api_key = (os.getenv("GEMINI_API_KEY") or settings.gemini_api_key or "").strip()
    model_name = (os.getenv("GEMINI_MODEL") or settings.gemini_model or "gemini-2.5-flash").strip()
    return api_key, model_name or "gemini-2.5-flash"


def log_gemini_startup_status() -> None:
    api_key, model_name = get_gemini_config()
    logger.info(
        "BidSure extractor startup: GEMINI_API_KEY=%s, GEMINI_MODEL=%s",
        "set" if bool(api_key) else "missing",
        model_name,
    )


def _normalize_ws(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def _format_inr_display(amount: float) -> str:
    if amount >= 10_000_000:
        return f"₹{amount:,.0f} (₹{amount / 10_000_000:.2f} Cr)"
    if amount >= 100_000:
        return f"₹{amount:,.0f} (₹{amount / 100_000:.2f} L)"
    return f"₹{amount:,.0f}"


def _format_display_value(field_name: str, val: Any) -> str:
    if val is None or val == "":
        return ""
    if field_name in {"contract_value", "emd_amount"}:
        try:
            return _format_inr_display(float(val))
        except (TypeError, ValueError):
            return str(val)
    if field_name.endswith("_pct"):
        try:
            return f"{float(val):g}%"
        except (TypeError, ValueError):
            return str(val)
    if field_name in {"duration_months", "defect_liability_months"}:
        return f"{val} months"
    if field_name == "payment_terms_days":
        return f"{val} days"
    return str(val)


def extract_pdf_bytes_and_pages(source: str | Path | bytes) -> Tuple[bytes, List[TenderPageText]]:
    """Read raw PDF bytes, compute pages via PyMuPDF, and return (pdf_bytes, pages)."""
    if isinstance(source, (bytes, bytearray)):
        pdf_bytes = bytes(source)
    else:
        pdf_bytes = Path(source).read_bytes()

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages: List[TenderPageText] = []
    try:
        for idx, page in enumerate(doc, start=1):
            text = page.get_text("text") or ""
            pages.append(TenderPageText(page=idx, text=text))
    finally:
        doc.close()
    return pdf_bytes, pages


def extract_pdf_pages(source: str | Path | bytes) -> List[TenderPageText]:
    _, pages = extract_pdf_bytes_and_pages(source)
    return pages


def map_label_to_standard_field(raw_label: str) -> Tuple[Optional[str], float]:
    """Use rapidfuzz to map arbitrary clause/label aliases to a canonical field name."""
    cleaned = _normalize_ws(raw_label).lower()
    if not cleaned:
        return None, 0.0
    if cleaned in STANDARD_FIELD_ALIASES:
        return cleaned, 100.0

    for std_field, aliases in STANDARD_FIELD_ALIASES.items():
        if cleaned in aliases:
            return std_field, 100.0

    alias_to_field: Dict[str, str] = {}
    choices: List[str] = []
    for std_field, aliases in STANDARD_FIELD_ALIASES.items():
        for alias in aliases:
            alias_to_field[alias] = std_field
            choices.append(alias)

    best = process.extractOne(cleaned, choices, scorer=fuzz.WRatio)
    if best is None:
        return None, 0.0
    matched_alias, score, _ = best
    if score < 70.0:
        return None, float(score)
    return alias_to_field[matched_alias], float(score)


def parse_indian_money(raw_val: Any) -> Optional[int]:
    """Deterministically parse INR money values into integer rupees."""
    if raw_val is None or isinstance(raw_val, bool):
        return None
    if isinstance(raw_val, (int, float)):
        return int(round(float(raw_val)))
    text = str(raw_val).strip()
    if not text:
        return None

    m = re.search(
        r"([0-9][0-9,]*(?:\.[0-9]+)?)\s*(crores?|cr\.?|lakhs?|lacs?|l\b|million|mn)?",
        text,
        flags=re.IGNORECASE,
    )
    if not m:
        return None
    try:
        base = float(m.group(1).replace(",", ""))
    except ValueError:
        return None

    unit = (m.group(2) or "").lower().rstrip(".")
    if unit.startswith("cr"):
        return int(round(base * 10_000_000.0))
    if unit.startswith("la") or unit == "l":
        return int(round(base * 100_000.0))
    if unit.startswith("m"):
        return int(round(base * 1_000_000.0))
    return int(round(base))


def parse_percentage(raw_val: Any) -> Optional[float]:
    if raw_val is None or isinstance(raw_val, bool):
        return None
    if isinstance(raw_val, (int, float)):
        val = float(raw_val)
        return int(val) if val.is_integer() else round(val, 2)
    text = str(raw_val).strip()
    if not text:
        return None
    m = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*%?", text)
    if not m:
        return None
    val = float(m.group(1))
    return int(val) if val.is_integer() else round(val, 2)


def parse_integer_duration(raw_val: Any, default_unit: str = "months") -> Optional[int]:
    if raw_val is None or isinstance(raw_val, bool):
        return None
    if isinstance(raw_val, (int, float)):
        return int(round(float(raw_val)))
    text = _normalize_ws(str(raw_val)).lower()
    if not text:
        return None

    m = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*(years?|yrs?|months?|mos?\.?|days?)?", text)
    if m:
        val = float(m.group(1))
        unit = (m.group(2) or default_unit).lower()
        if default_unit == "months" and unit.startswith("y"):
            return int(round(val * 12))
        if default_unit == "days" and unit.startswith("m"):
            return int(round(val * 30))
        return int(round(val))

    for word, num in sorted(WORD_NUMBERS.items(), key=lambda kv: -len(kv[0])):
        if re.search(rf"\b{re.escape(word)}\b", text):
            if default_unit == "months" and ("year" in text or "yr" in text):
                return num * 12
            return num
    return None


def parse_date_to_iso(raw_val: Any) -> Optional[str]:
    if raw_val is None or isinstance(raw_val, bool):
        return None
    text = _normalize_ws(str(raw_val))
    if not text:
        return None

    iso_m = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text)
    if iso_m:
        try:
            return datetime.strptime(iso_m.group(1), "%Y-%m-%d").strftime("%Y-%m-%d")
        except ValueError:
            pass

    cleaned = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", text, flags=re.IGNORECASE)
    cleaned = cleaned.replace(",", " ")
    cleaned = _normalize_ws(cleaned)

    formats = (
        "%d %B %Y",
        "%d %b %Y",
        "%B %d %Y",
        "%b %d %Y",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%d-%b-%Y",
        "%d-%B-%Y",
        "%Y/%m/%d",
    )
    for fmt in formats:
        try:
            return datetime.strptime(cleaned, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue

    # Extract embedded date phrase inside longer sentence
    phrase_m = re.search(
        r"\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|"
        r"Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b",
        cleaned,
        flags=re.IGNORECASE,
    )
    if phrase_m:
        return parse_date_to_iso(phrase_m.group(1))
    return None


def _normalize_typed_value(field_name: str, raw_val: Any) -> Any:
    if raw_val is None or raw_val == "":
        return None
    if field_name in {"contract_value", "emd_amount"}:
        return parse_indian_money(raw_val)
    if field_name in {"pbg_pct", "retention_pct", "mobilisation_advance_pct"}:
        return parse_percentage(raw_val)
    if field_name in {"duration_months", "defect_liability_months"}:
        return parse_integer_duration(raw_val, "months")
    if field_name == "payment_terms_days":
        return parse_integer_duration(raw_val, "days")
    if field_name == "start_date":
        return parse_date_to_iso(raw_val)
    return _normalize_ws(str(raw_val)) or None


def _value_matches_quote(field_name: str, val: Any, source_quote: str) -> bool:
    """Verify that the normalized value (or Indian/date/word-number equivalent) appears inside source_quote."""
    if val is None or val == "" or not source_quote:
        return False
    norm_quote = _normalize_ws(source_quote).lower()
    compact_quote = re.sub(r",", "", norm_quote)

    if field_name in {"contract_value", "emd_amount"}:
        num = int(round(float(val)))
        if re.search(rf"(?<!\d){num}(?!\d)", compact_quote):
            return True
        if num >= 10_000_000:
            cr = num / 10_000_000.0
            cr_tokens = {f"{cr:g}", f"{cr:.2f}", f"{cr:.1f}"}
            for tok in cr_tokens:
                if re.search(rf"(?<!\d){re.escape(tok)}\s*(?:cr|crore)", norm_quote):
                    return True
        if num >= 100_000:
            lakh = num / 100_000.0
            lakh_tokens = {f"{lakh:g}", f"{lakh:.2f}", f"{lakh:.1f}"}
            for tok in lakh_tokens:
                if re.search(rf"(?<!\d){re.escape(tok)}\s*(?:l|lac|lakh)", norm_quote):
                    return True
        return False

    if field_name in {"pbg_pct", "retention_pct", "mobilisation_advance_pct"}:
        num_f = float(val)
        tokens = {f"{num_f:g}", f"{num_f:.1f}", f"{num_f:.2f}"}
        for tok in tokens:
            if re.search(rf"(?<!\d){re.escape(tok)}\s*(?:%|percent|per cent)", norm_quote):
                return True
        for word, w_num in WORD_NUMBERS.items():
            if float(w_num) == num_f and re.search(rf"\b{re.escape(word)}\b\s*(?:%|percent|per cent)", norm_quote):
                return True
        return False

    if field_name in {"duration_months", "payment_terms_days", "defect_liability_months"}:
        num_i = int(val)
        if re.search(rf"(?<!\d){num_i}(?!\d)", compact_quote):
            return True
        for word, w_num in WORD_NUMBERS.items():
            if w_num == num_i and re.search(rf"\b{re.escape(word)}\b", norm_quote):
                return True
        return False

    if field_name == "start_date":
        iso_str = str(val)
        if iso_str in norm_quote:
            return True
        try:
            dt = datetime.strptime(iso_str, "%Y-%m-%d")
        except ValueError:
            return False
        candidates = {
            dt.strftime("%d %B %Y").lower(),
            dt.strftime("%d %b %Y").lower(),
            f"{dt.day} {dt.strftime('%B').lower()} {dt.year}",
            f"{dt.day} {dt.strftime('%b').lower()} {dt.year}",
            dt.strftime("%d-%m-%Y"),
            dt.strftime("%d/%m/%Y"),
            dt.strftime("%B %d, %Y").lower(),
            f"{dt.strftime('%B').lower()} {dt.day}, {dt.year}",
        }
        return any(c in norm_quote for c in candidates)

    return str(val).lower() in norm_quote


def verify_quote_in_pages(
    source_quote: str,
    page_num: int,
    pages: List[TenderPageText],
) -> Tuple[float, int]:
    """Return (rapidfuzz_partial_score, matched_page) checking page text."""
    norm_quote = _normalize_ws(source_quote).lower()
    if not norm_quote or not pages:
        return 0.0, max(1, page_num or 1)

    page_map = {p.page: _normalize_ws(p.text).lower() for p in pages}
    best_score = 0.0
    best_page = page_num if page_num in page_map else pages[0].page

    if page_num in page_map and page_map[page_num]:
        best_score = float(fuzz.partial_ratio(norm_quote, page_map[page_num]))

    if best_score < AUTO_VERIFY_QUOTE_THRESHOLD:
        for pno, ptext in page_map.items():
            if not ptext:
                continue
            score = float(fuzz.partial_ratio(norm_quote, ptext))
            if score > best_score:
                best_score = score
                best_page = pno

    return round(best_score, 1), best_page


def _values_disagree(field_name: str, val_a: Any, val_b: Any) -> bool:
    if val_a is None or val_b is None:
        return False
    if field_name == "start_date":
        return str(val_a) != str(val_b)
    try:
        return abs(float(val_a) - float(val_b)) > 1e-4
    except (TypeError, ValueError):
        return str(val_a).strip().lower() != str(val_b).strip().lower()


def _split_clauses(text: str) -> List[str]:
    """Split PDF page text into clauses without breaking on 'Rs.', 'Cr.', 'No.', or '1.1'."""
    if not text:
        return []
    raw_lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    joined = _normalize_ws(text)
    # Split only on ';' or on '.' followed by space+uppercase when not preceded by common abbreviations or digits
    sent_chunks = re.split(
        r"(?<!\bRs)(?<!\bCr)(?<!\bNo)(?<!\bDr)(?<!\bMr)(?<!\bMs)(?<!\bLtd)(?<!\bPvt)(?<!\d)\.\s+|;\s+",
        joined,
    )
    return raw_lines + [c.strip() for c in sent_chunks if c.strip()]


def cross_check_extract(pages: List[TenderPageText]) -> Dict[str, Dict[str, Any]]:
    """
    Deterministic regex + keyword second-opinion extractor over page-numbered PDF text.
    Respects strict disambiguation rules (DLP vs contract duration, Date of Commencement vs letter date).
    """
    found: Dict[str, Dict[str, Any]] = {}

    money_pat = re.compile(
        r"(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]+)?(?:\s*(?:Crores?|Cr\.?|Lakhs?|Lacs?))?)"
        r"|([0-9][0-9,]*(?:\.[0-9]+)?\s*(?:Crores?|Cr\.?|Lakhs?|Lacs?))",
        re.IGNORECASE,
    )
    emd_money_pat = re.compile(
        r"(?:earnest\s+money(?:\s+deposit)?|emd|bid\s+security)[^₹RI0-9]{0,60}?"
        r"(?:(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]+)?(?:\s*(?:Crores?|Cr\.?|Lakhs?|Lacs?))?)"
        r"|([0-9][0-9,]*(?:\.[0-9]+)?\s*(?:Crores?|Cr\.?|Lakhs?|Lacs?)))",
        re.IGNORECASE,
    )
    pct_pat = re.compile(r"([0-9]+(?:\.[0-9]+)?)\s*(?:%|percent|per cent)", re.IGNORECASE)
    pbg_pct_pat = re.compile(
        r"(?:performance\s+(?:bank\s+guarantee|security|guarantee)|pbg|security\s+deposit)"
        r"[^%\n]{0,90}?([0-9]+(?:\.[0-9]+)?)\s*(?:%|percent|per\s+cent)",
        re.IGNORECASE,
    )
    days_pat = re.compile(
        r"(?:([0-9]+)|(?:[a-z\-]+\s*\(\s*([0-9]+)\s*\))|(thirty|forty[- ]five|sixty|ninety))\s*(?:calendar\s+|working\s+)?days",
        re.IGNORECASE,
    )
    months_pat = re.compile(
        r"(?:([0-9]+)|(?:[a-z\-]+\s*\(\s*([0-9]+)\s*\)))\s*(?:months?|mos\.?|years?|yrs?)",
        re.IGNORECASE,
    )
    date_pat = re.compile(
        r"(\d{4}-\d{2}-\d{2}|"
        r"\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|"
        r"Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[,]?\s+\d{4}|"
        r"\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        re.IGNORECASE,
    )

    # Pass 1: Extract contract_value first (needed if PBG is stated only in INR and needs %)
    for page_obj in pages:
        pno = page_obj.page
        for sent in _split_clauses(page_obj.text or ""):
            s_clean = _normalize_ws(sent)
            if not s_clean:
                continue
            low = s_clean.lower()

            if (
                "contract_value" not in found
                and any(
                    k in low
                    for k in (
                        "accepted contract value",
                        "contract value",
                        "accepted contract price",
                        "contract price",
                    )
                )
                and not any(
                    excl in low
                    for excl in (
                        "pbg",
                        "performance bank guarantee",
                        "performance security",
                        "mobilisation advance",
                        "liquidated damages",
                        "% of the contract value",
                        "% of contract value",
                    )
                )
            ):
                m = money_pat.search(s_clean)
                if m:
                    val = parse_indian_money(m.group(1) or m.group(2))
                    if val and val > 0:
                        found["contract_value"] = {"value": val, "source_quote": s_clean[:240], "page": pno}

    contract_val = (found.get("contract_value") or {}).get("value")

    # Pass 2: Extract remaining fields with disambiguation
    for page_obj in pages:
        pno = page_obj.page
        chunks = _split_clauses(page_obj.text or "")

        for chunk in chunks:
            s_clean = _normalize_ws(chunk)
            if not s_clean:
                continue
            low = s_clean.lower()

            # Duration (Contract / Completion Period) - NEVER DLP / "after completion"
            if "duration_months" not in found:
                is_dlp_clause = any(k in low for k in ("defect liability", "dlp", "maintenance period", "after completion"))
                if not is_dlp_clause and any(
                    k in low
                    for k in (
                        "completed within",
                        "completion period",
                        "contract period",
                        "time for completion",
                        "duration of work",
                        "period of completion",
                    )
                ):
                    m = months_pat.search(s_clean)
                    if m:
                        parsed_m = parse_integer_duration(m.group(0), "months")
                        if parsed_m is not None:
                            found["duration_months"] = {"value": parsed_m, "source_quote": s_clean[:240], "page": pno}

            # Defect Liability Period
            if "defect_liability_months" not in found and any(
                k in low for k in ("defect liability", "dlp", "after completion", "maintenance period")
            ):
                m = months_pat.search(s_clean)
                if m:
                    parsed_m = parse_integer_duration(m.group(0), "months")
                    if parsed_m is not None:
                        found["defect_liability_months"] = {"value": parsed_m, "source_quote": s_clean[:240], "page": pno}

            # Date of Commencement (NEVER Letter / Reference / Issue Date)
            if "start_date" not in found and any(
                k in low for k in ("date of commencement", "commencement date", "commence with effect from", "date of start")
            ):
                m = date_pat.search(s_clean)
                if m:
                    iso_dt = parse_date_to_iso(m.group(1))
                    if iso_dt:
                        found["start_date"] = {"value": iso_dt, "source_quote": s_clean[:240], "page": pno}

            # EMD
            if "emd_amount" not in found and any(k in low for k in ("earnest money", "emd", "bid security")):
                m = emd_money_pat.search(s_clean) or money_pat.search(s_clean)
                if m:
                    val = parse_indian_money(m.group(1) or m.group(2))
                    if val is not None:
                        found["emd_amount"] = {"value": val, "source_quote": s_clean[:240], "page": pno}

            # PBG %
            if "pbg_pct" not in found and any(
                k in low for k in ("performance bank guarantee", "performance security", "pbg", "security deposit")
            ):
                mp = pbg_pct_pat.search(s_clean) or pct_pat.search(s_clean)
                if mp:
                    found["pbg_pct"] = {
                        "value": parse_percentage(mp.group(1)),
                        "source_quote": s_clean[:240],
                        "page": pno,
                        "is_derived": False,
                    }
                elif contract_val:
                    mm = money_pat.search(s_clean)
                    if mm:
                        pbg_amt = parse_indian_money(mm.group(1) or mm.group(2))
                        if pbg_amt:
                            pct = round((pbg_amt / float(contract_val)) * 100.0, 2)
                            found["pbg_pct"] = {
                                "value": int(pct) if pct.is_integer() else pct,
                                "source_quote": s_clean[:240],
                                "page": pno,
                                "is_derived": True,
                            }

            # Retention %
            if "retention_pct" not in found and "retention" in low:
                mp = pct_pat.search(s_clean)
                if mp:
                    found["retention_pct"] = {"value": parse_percentage(mp.group(1)), "source_quote": s_clean[:240], "page": pno}

            # Payment Terms (Days)
            if "payment_terms_days" not in found and any(
                k in low for k in ("payment terms", "ra bill", "ra bills", "paid within", "bill certification", "credit period")
            ):
                md = days_pat.search(s_clean)
                if md:
                    raw_d = md.group(1) or md.group(2) or md.group(3) or md.group(0)
                    parsed_d = parse_integer_duration(raw_d, "days")
                    if parsed_d is not None:
                        found["payment_terms_days"] = {"value": parsed_d, "source_quote": s_clean[:240], "page": pno}

            # Mobilisation Advance % (only if explicitly stated; never assume 0 if omitted)
            if "mobilisation_advance_pct" not in found and any(
                k in low for k in ("mobilisation advance", "mobilization advance", "mob advance")
            ):
                mp = pct_pat.search(s_clean)
                if mp:
                    found["mobilisation_advance_pct"] = {
                        "value": parse_percentage(mp.group(1)),
                        "source_quote": s_clean[:240],
                        "page": pno,
                    }

    return found


def _call_gemini_extract(pages: List[TenderPageText]) -> Tuple[Optional[Dict[str, Any]], str]:
    """
    Call Gemini for JSON-only tender field extraction.
    Returns (parsed_payload_or_none, status_tag).
    """
    api_key, model_name = get_gemini_config()
    if not api_key:
        return None, "missing_key"

    joined_pages = "\n\n".join(f"--- PAGE {p.page} ---\n{p.text}" for p in pages)
    prompt = (
        "You are an expert Indian construction contract parser. Extract commercial terms from the Letter of Acceptance / Tender PDF text.\n"
        "Return ONLY valid JSON with keys: `title`, `client_name`, and `fields` (mapping each canonical field_name to "
        "`{value, unit, source_quote, page, clause_label, is_derived}`).\n\n"
        "Canonical field_name keys:\n"
        "- `contract_value`: integer INR (e.g. 'Rs. 20,00,00,000' or 'Rs 20 Cr' -> 200000000)\n"
        "- `duration_months`: integer months for contract/completion period ('completed within N months', 'Contract Period'). "
        "NEVER use Defect Liability Period or 'N months after completion'!\n"
        "- `start_date`: ISO yyyy-mm-dd for 'Date of Commencement' (e.g. '01 January 2027' -> '2027-01-01'). "
        "NEVER use letter/reference/tender issue date!\n"
        "- `emd_amount`: integer INR for EMD / Bid Security\n"
        "- `pbg_pct`: percentage number (e.g. 10 for 10%, NOT 0.10) for Performance Bank Guarantee / Performance Security / Security Deposit. "
        "If only a rupee amount is given, compute % of contract_value and set `is_derived: true`.\n"
        "- `retention_pct`: percentage number deducted from each RA bill\n"
        "- `payment_terms_days`: integer days to pay after RA bill certification (parse word-numbers like 'sixty (60) days' -> 60)\n"
        "- `mobilisation_advance_pct`: percentage number if explicitly stated; if NOT stated in the document, return `null` (NEVER 0 by default!)\n"
        "- `defect_liability_months`: integer months for Defect Liability Period / DLP after completion\n\n"
        "Rules:\n"
        "- `source_quote` MUST be an exact verbatim substring from the specified `page` text containing the value.\n"
        "- `is_derived` MUST be `false` unless computed from another number.\n"
        "- If a field is absent, set `value: null` and `source_quote: \"\"`.\n\n"
        f"{joined_pages[:45000]}"
    )

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key, http_options={"timeout": 20000})
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.0,
                response_mime_type="application/json",
            ),
        )
        raw_text = (response.text or "").strip()
        if not raw_text:
            logger.warning("Gemini extraction returned empty response (gemini_timeout_or_error)")
            return None, "gemini_timeout_or_error"
        if raw_text.startswith("```"):
            raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.DOTALL).strip()
        data = json.loads(raw_text)
        if isinstance(data, dict):
            return data, "gemini_success"
    except Exception as exc:
        logger.warning("Gemini extraction failed (gemini_timeout_or_error): %s", exc)
        return None, "gemini_timeout_or_error"
    return None, "gemini_timeout_or_error"


def _build_empty_manual_fields() -> List[TenderField]:
    fields: List[TenderField] = []
    for fname in FIELD_ORDER:
        fields.append(
            TenderField(
                field_name=fname,
                label=FIELD_LABELS[fname],
                value=None,
                display_value="",
                unit=FIELD_UNITS[fname],
                source_quote="",
                page=1,
                clause_label="",
                status="needs_review",
                verified=False,
                kind="estimate",
                match_score=0.0,
                required=fname in KEY_REQUIRED_TENDER_FIELDS,
                alternative_value=None,
                alternative_display="",
                is_derived=False,
            )
        )
    return fields


def _canonicalize_raw_fields(raw_payload: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    raw_fields_obj = raw_payload.get("fields", raw_payload) if isinstance(raw_payload, dict) else {}
    canonical_map: Dict[str, Dict[str, Any]] = {}

    if isinstance(raw_fields_obj, dict):
        for raw_key, payload in raw_fields_obj.items():
            if not isinstance(payload, dict):
                continue
            std_key, _ = map_label_to_standard_field(raw_key)
            target_key = std_key or raw_key
            if target_key in FIELD_LABELS and target_key not in canonical_map:
                canonical_map[target_key] = payload
    elif isinstance(raw_fields_obj, list):
        for item in raw_fields_obj:
            if not isinstance(item, dict):
                continue
            raw_key = str(item.get("field_name") or item.get("label") or "")
            std_key, _ = map_label_to_standard_field(raw_key)
            target_key = std_key or raw_key
            if target_key in FIELD_LABELS and target_key not in canonical_map:
                canonical_map[target_key] = item

    return canonical_map


def _evaluate_and_build_fields(
    canonical_map: Dict[str, Dict[str, Any]],
    pages: List[TenderPageText],
    cross_check_map: Optional[Dict[str, Dict[str, Any]]] = None,
) -> List[TenderField]:
    """Apply strict server-side normalization, quote verification, and cross-check disagreement logic."""
    tender_fields: List[TenderField] = []
    for fname in FIELD_ORDER:
        entry = canonical_map.get(fname, {})
        raw_val = entry.get("value")
        typed_val = _normalize_typed_value(fname, raw_val)
        quote = _normalize_ws(str(entry.get("source_quote") or ""))
        page_num = int(entry.get("page") or 1)
        clause_label = _normalize_ws(str(entry.get("clause_label") or ""))
        is_derived = bool(entry.get("is_derived", False))
        unit = str(entry.get("unit") or FIELD_UNITS[fname])

        if typed_val is None or typed_val == "":
            tender_fields.append(
                TenderField(
                    field_name=fname,
                    label=FIELD_LABELS[fname],
                    value=None,
                    display_value="",
                    unit=unit,
                    source_quote=quote,
                    page=max(1, page_num),
                    clause_label=clause_label,
                    status="needs_review",
                    verified=False,
                    kind="estimate",
                    match_score=0.0,
                    required=fname in KEY_REQUIRED_TENDER_FIELDS,
                    alternative_value=None,
                    alternative_display="",
                    is_derived=False,
                )
            )
            continue

        quote_score, matched_page = verify_quote_in_pages(quote, page_num, pages) if quote else (0.0, max(1, page_num))
        value_in_quote = _value_matches_quote(fname, typed_val, quote)

        if not value_in_quote:
            match_score = round(min(quote_score * 0.5, 49.0), 1)
        else:
            match_score = round(quote_score, 1)

        alt_val = None
        alt_display = ""
        has_disagreement = False
        if cross_check_map and fname in cross_check_map:
            cc_val = _normalize_typed_value(fname, cross_check_map[fname].get("value"))
            if cc_val is not None and _values_disagree(fname, typed_val, cc_val):
                has_disagreement = True
                alt_val = cc_val
                alt_display = _format_display_value(fname, cc_val)

        can_auto_verify = (
            typed_val is not None
            and not is_derived
            and value_in_quote
            and quote_score >= AUTO_VERIFY_QUOTE_THRESHOLD
            and not has_disagreement
        )

        status = "auto_verified" if can_auto_verify else "needs_review"
        verified = can_auto_verify
        kind = "fact" if not is_derived else "estimate"
        display_val = _format_display_value(fname, typed_val)

        tender_fields.append(
            TenderField(
                field_name=fname,
                label=FIELD_LABELS[fname],
                value=typed_val,
                display_value=display_val,
                unit=unit,
                source_quote=quote,
                page=matched_page,
                clause_label=clause_label,
                status=status,
                verified=verified,
                kind=kind,
                match_score=match_score,
                required=fname in KEY_REQUIRED_TENDER_FIELDS,
                alternative_value=alt_val,
                alternative_display=alt_display,
                is_derived=is_derived,
            )
        )

    return tender_fields


def extract_tender_fields(
    source: str | Path | bytes,
    filename: str = "tender.pdf",
) -> ExtractionOutput:
    """
    Extract page-numbered text and structured TenderField list from a Tender / LOA PDF.
    - Detects scanned / zero-text PDFs cleanly.
    - Runs Gemini extraction + deterministic cross-check when GEMINI_API_KEY is configured.
    - Falls back ONLY via exact SHA-256 hash match for bundled sample PDFs; otherwise requires manual entry.
    """
    pdf_bytes, pages = extract_pdf_bytes_and_pages(source)
    default_title = Path(filename).stem.replace("_", " ").replace("-", " ").title()

    total_chars = sum(len(re.sub(r"\s+", "", p.text or "")) for p in pages)
    if total_chars < MIN_EXTRACTABLE_TEXT_CHARS:
        logger.info("Extraction outcome=scanned_no_text filename=%s chars=%d", filename, total_chars)
        return ExtractionOutput(
            title=default_title,
            client_name="",
            pages=pages,
            fields=_build_empty_manual_fields(),
            extraction_source="scanned_no_text",
            extraction_warning="Scanned PDF detected (no extractable text). Please enter tender terms manually.",
            is_scanned=True,
            manual_entry_required=True,
        )

    gemini_payload, gemini_tag = _call_gemini_extract(pages)
    if gemini_payload is not None:
        canonical_map = _canonicalize_raw_fields(gemini_payload)
        cc_map = cross_check_extract(pages)
        fields = _evaluate_and_build_fields(canonical_map, pages, cross_check_map=cc_map)
        title = str(gemini_payload.get("title") or default_title).strip() or default_title
        client_name = str(gemini_payload.get("client_name") or "").strip()
        logger.info("Extraction outcome=gemini_success filename=%s", filename)
        return ExtractionOutput(
            title=title,
            client_name=client_name,
            pages=pages,
            fields=fields,
            extraction_source="gemini",
            extraction_warning="",
            is_scanned=False,
            manual_entry_required=False,
        )

    # Gemini missing, failed, or timed out -> SHA-256 hash-only fallback for bundled sample PDFs
    sha256_hex = hashlib.sha256(pdf_bytes).hexdigest()
    sample_payload = get_sample_extraction_by_sha256(sha256_hex)
    if sample_payload is not None:
        logger.info(
            "Extraction outcome=sample_hash_fallback filename=%s sha256=%s gemini_tag=%s",
            filename,
            sha256_hex[:12],
            gemini_tag,
        )
        canonical_map = _canonicalize_raw_fields(sample_payload)
        fields = _evaluate_and_build_fields(canonical_map, pages, cross_check_map=None)
        title = str(sample_payload.get("title") or default_title).strip() or default_title
        client_name = str(sample_payload.get("client_name") or "").strip()
        return ExtractionOutput(
            title=title,
            client_name=client_name,
            pages=pages,
            fields=fields,
            extraction_source="sample_hash",
            extraction_warning="",
            is_scanned=False,
            manual_entry_required=False,
        )

    # Non-sample custom PDF when AI is unavailable -> return empty fields & manual-entry warning
    logger.warning(
        "Extraction outcome=ai_unavailable_manual filename=%s sha256=%s gemini_tag=%s",
        filename,
        sha256_hex[:12],
        gemini_tag,
    )
    return ExtractionOutput(
        title=default_title,
        client_name="",
        pages=pages,
        fields=_build_empty_manual_fields(),
        extraction_source="manual_required",
        extraction_warning="AI extraction unavailable, please enter manually",
        is_scanned=False,
        manual_entry_required=True,
    )
