from __future__ import annotations

import csv
import io
import re
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import pymupdf
from openpyxl import load_workbook
from rapidfuzz import fuzz, process

from app.schemas import CsvColumnMapping

CONFIDENCE_THRESHOLD = 80.0

ENTITY_FIELD_ALIASES: Dict[str, Dict[str, List[str]]] = {
    "projects": {
        "id": ["id", "project id", "code"],
        "name": ["name", "project name", "project", "work name", "title"],
        "client_name": ["client name", "client", "authority", "employer", "department"],
        "contract_value": ["contract value", "value", "contract amount", "awarded value", "budget"],
        "total_cost": ["total cost", "cost incurred", "cost to date", "actual cost", "spent", "cost"],
        "monthly_burn": ["monthly burn", "monthly cost", "burn rate", "monthly expense"],
        "retention_pct": ["retention pct", "retention %", "retention percentage", "retention rate"],
        "retention_held": ["retention held", "retention amount", "retention", "held retention"],
        "vendor_dues": ["vendor dues", "payables", "subcontractor dues", "dues"],
        "start_date": ["start date", "commencement date", "award date"],
        "end_date": ["end date", "completion date", "target completion"],
        "status": ["status", "project status", "state"],
    },
    "ra_bills": {
        "id": ["id", "bill id"],
        "project_id": ["project id", "proj id"],
        "project_name": ["project name", "project", "work name"],
        "bill_number": ["bill number", "bill no", "ra bill no", "invoice no", "ra no"],
        "amount": ["amount", "bill amount", "gross amount", "ra amount", "net amount"],
        "retention_pct": ["retention pct", "retention %", "retention percentage", "retention"],
        "raised_date": ["raised date", "bill date", "submission date", "date"],
        "due_date": ["due date", "expected payment date", "payment due date"],
        "paid_date": ["paid date", "received date", "settlement date"],
        "status": ["status", "bill status", "payment status"],
    },
    "bank_facilities": {
        "id": ["id", "facility id"],
        "bank_name": ["bank name", "bank", "lender", "institution"],
        "facility_type": ["facility type", "type", "account type", "facility"],
        "limit_amount": ["limit amount", "sanctioned limit", "limit", "credit limit", "total limit"],
        "used_amount": ["used amount", "utilized amount", "used", "utilized", "outstanding", "drawn"],
        "cash_in_hand": ["cash in hand", "cash balance", "available cash", "opening cash"],
        "interest_rate_pct": ["interest rate pct", "interest rate", "roi", "rate %"],
    },
    "bank_guarantees": {
        "id": ["id", "bg id"],
        "project_id": ["project id", "proj id"],
        "project_name": ["project name", "project", "work name", "contract name", "beneficiary"],
        "bg_number": [
            "bg number",
            "bg no",
            "bg ref",
            "bg reference",
            "guarantee number",
            "guarantee no",
            "reference no",
            "bg #",
        ],
        "bank_name": ["bank name", "bank", "issuing bank", "banker"],
        "amount": ["amount", "bg amount", "guarantee amount", "bg value", "value"],
        "margin_pct": ["margin pct", "margin %", "cash margin %", "fd margin %", "margin rate"],
        "margin_amount": [
            "margin amount",
            "margin blocked",
            "blocked margin",
            "fd margin",
            "cash margin",
            "margin money",
        ],
        "issue_date": ["issue date", "issued on", "date of issue", "start date", "effective date"],
        "expiry_date": [
            "expiry date",
            "expiry",
            "valid till",
            "valid upto",
            "valid up to",
            "validity date",
            "maturity date",
            "claim expiry date",
            "due date",
        ],
        "status": ["status", "bg status", "state"],
    },
}


def _clean_header(h: Any) -> str:
    return re.sub(r"[_\-\s\.]+", " ", str(h or "")).strip().lower()


def _serialize_cell(val: Any) -> Any:
    if val is None:
        return ""
    if isinstance(val, (datetime, date)):
        return val.strftime("%Y-%m-%d")
    return str(val).strip() if isinstance(val, str) else val


def _normalize_date_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.date().isoformat()
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, (int, float)) and 20000 <= float(val) <= 80000:
        # Excel 1900-based serial date fallback
        base = date(1899, 12, 30)
        return (base + timedelta(days=int(val))).isoformat()

    raw = str(val).strip()
    if not raw or raw.lower() in {"none", "null", "na", "n/a", "-"}:
        return None

    for fmt in (
        "%Y-%m-%d",
        "%Y/%m/%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%d.%m.%Y",
        "%d-%b-%Y",
        "%d %b %Y",
        "%d %B %Y",
        "%b %d, %Y",
        "%B %d, %Y",
        "%m/%d/%Y",
    ):
        try:
            return datetime.strptime(raw[:32], fmt).date().isoformat()
        except ValueError:
            continue

    iso_match = re.search(r"(\d{4})-(\d{2})-(\d{2})", raw)
    if iso_match:
        return iso_match.group(0)
    return raw


def _decode_csv_text(content: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "utf-16", "cp1252", "latin-1"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    return content.decode("utf-8", errors="replace")


def _extract_bg_rows_from_pdf(content: bytes) -> Tuple[List[str], List[Dict[str, Any]]]:
    """Extract tabular rows or single/multi BG metadata from a PDF file."""
    doc = pymupdf.open(stream=content, filetype="pdf")
    try:
        # 1. Try PyMuPDF table detection across pages first
        for page in doc:
            try:
                finder = page.find_tables()
                tables = finder.tables if finder else []
            except Exception:
                tables = []
            for tbl in tables:
                data = tbl.extract() or []
                clean_rows = [
                    [str(c or "").replace("\n", " ").strip() for c in row]
                    for row in data
                    if any(str(c or "").strip() for c in row)
                ]
                if len(clean_rows) >= 2:
                    raw_headers = clean_rows[0]
                    headers = [
                        h if h else f"col_{i+1}" for i, h in enumerate(raw_headers)
                    ]
                    rows: List[Dict[str, Any]] = []
                    for r in clean_rows[1:]:
                        row_dict = {
                            headers[i]: (r[i] if i < len(r) else "")
                            for i in range(len(headers))
                        }
                        if any(str(v).strip() for v in row_dict.values()):
                            rows.append(row_dict)
                    if rows:
                        return headers, rows

        # 2. Fallback: extract BG fields from narrative / letter PDF text
        full_text = "\n".join(page.get_text("text") or "" for page in doc).strip()
    finally:
        doc.close()

    if not full_text:
        raise ValueError(
            "Scanned or image-only PDF has no extractable text. Export as CSV/Excel or enter the BG manually."
        )

    bg_no_match = re.search(
        r"(?:BG\s*(?:No\.?|Number|Ref(?:erence)?)|Bank Guarantee\s*(?:No\.?|Number))[\s:\-#]*([A-Z0-9][A-Z0-9\-/]{3,35})",
        full_text,
        flags=re.IGNORECASE,
    )
    bank_match = re.search(
        r"(?:Issuing Bank|Bank Name|Name of Bank|Issued by)[\s:\-]+([A-Za-z0-9 &().\-]{3,60})",
        full_text,
        flags=re.IGNORECASE,
    ) or re.search(
        r"\b(State Bank of India|SBI|HDFC Bank|ICICI Bank|Axis Bank|Bank of Baroda|Punjab National Bank|PNB|Kotak Mahindra|IndusInd|Yes Bank|Canara Bank|Union Bank)\b",
        full_text,
        flags=re.IGNORECASE,
    )
    amt_match = re.search(
        r"(?:Guarantee Amount|BG Amount|Sum\s*of|Amount|Value)[\s:\-]*(?:Rs\.?|INR|₹)?\s*([0-9][0-9,]*(?:\.[0-9]+)?(?:\s*(?:Cr|Crore|Lakh|Lac|L))?)",
        full_text,
        flags=re.IGNORECASE,
    )
    margin_pct_match = re.search(
        r"(?:Margin|Cash Margin|FD Margin)[\s:\-]*([0-9]+(?:\.[0-9]+)?)\s*%",
        full_text,
        flags=re.IGNORECASE,
    )
    issue_match = re.search(
        r"(?:Issue Date|Date of Issue|Issued On|Dated)[\s:\-]*([0-9]{1,4}[\-/\.][0-9A-Za-z]{1,9}[\-/\.][0-9]{2,4}|[0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{4})",
        full_text,
        flags=re.IGNORECASE,
    )
    expiry_match = re.search(
        r"(?:Expiry Date|Valid\s*(?:Till|Up\s*to)|Date of Expiry|Claim Date)[\s:\-]*([0-9]{1,4}[\-/\.][0-9A-Za-z]{1,9}[\-/\.][0-9]{2,4}|[0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{4})",
        full_text,
        flags=re.IGNORECASE,
    )
    proj_match = re.search(
        r"(?:Project|Work|Contract|Tender)[\s:\-]+([^\n]{4,80})",
        full_text,
        flags=re.IGNORECASE,
    )

    if not (bg_no_match or amt_match):
        raise ValueError(
            "Could not detect a Bank Guarantee table or BG number/amount in this PDF. Upload a CSV/Excel file or add the BG manually."
        )

    headers = [
        "bg_number",
        "bank_name",
        "project_name",
        "amount",
        "margin_pct",
        "issue_date",
        "expiry_date",
        "status",
    ]
    parsed_row = {
        "bg_number": (bg_no_match.group(1).strip() if bg_no_match else "BG-PDF-1"),
        "bank_name": (bank_match.group(1).strip() if bank_match else ""),
        "project_name": (proj_match.group(1).strip() if proj_match else ""),
        "amount": (amt_match.group(1).strip() if amt_match else "0"),
        "margin_pct": (margin_pct_match.group(1).strip() if margin_pct_match else "20"),
        "issue_date": (_normalize_date_str(issue_match.group(1)) if issue_match else date.today().isoformat()) or date.today().isoformat(),
        "expiry_date": (_normalize_date_str(expiry_match.group(1)) if expiry_match else date.today().isoformat()) or date.today().isoformat(),
        "status": "Active",
    }
    return headers, [parsed_row]


def parse_tabular_file(filename: str, content: bytes) -> Tuple[List[str], List[Dict[str, Any]]]:
    """Parse .csv, .xlsx, or table/BG .pdf bytes into (headers, row_dicts)."""
    lower_name = (filename or "").lower()
    if lower_name.endswith(".pdf") or content[:4] == b"%PDF":
        return _extract_bg_rows_from_pdf(content)

    if lower_name.endswith(".xlsx") or lower_name.endswith(".xlsm") or content[:2] == b"PK":
        try:
            wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        except Exception as exc:
            raise ValueError(f"Could not read Excel workbook: {exc}") from exc
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        raw_headers = None
        for candidate in rows_iter:
            if candidate and any(v is not None and str(v).strip() != "" for v in candidate):
                raw_headers = candidate
                break
        if not raw_headers:
            wb.close()
            return [], []
        # Trim trailing empty header columns
        last_non_empty = len(raw_headers) - 1
        while last_non_empty >= 0 and (raw_headers[last_non_empty] is None or str(raw_headers[last_non_empty]).strip() == ""):
            last_non_empty -= 1
        trimmed_headers = raw_headers[: last_non_empty + 1]
        headers = [str(h).strip() if h is not None and str(h).strip() else f"col_{i+1}" for i, h in enumerate(trimmed_headers)]
        rows: List[Dict[str, Any]] = []
        for row_vals in rows_iter:
            if row_vals is None or all(v is None or str(v).strip() == "" for v in row_vals):
                continue
            row_dict = {
                headers[i]: _serialize_cell(row_vals[i] if i < len(row_vals) else "")
                for i in range(len(headers))
            }
            rows.append(row_dict)
        wb.close()
        return headers, rows

    if lower_name.endswith(".xls"):
        raise ValueError(
            "Legacy binary .xls files are not supported directly. Please save as .xlsx or .csv and upload again."
        )

    text = _decode_csv_text(content)
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        return [], []
    delimiter = ","
    try:
        dialect = csv.Sniffer().sniff("\n".join(lines[:5]), delimiters=",;\t|")
        delimiter = dialect.delimiter
    except Exception:
        delimiter = ","

    reader = csv.DictReader(io.StringIO("\n".join(lines)), delimiter=delimiter)
    if not reader.fieldnames:
        return [], []
    headers = [h.strip() for h in reader.fieldnames if h is not None and h.strip() != ""]
    rows = []
    for raw_row in reader:
        cleaned = {
            k.strip(): (v.strip() if isinstance(v, str) else v)
            for k, v in raw_row.items()
            if k is not None and k.strip() != ""
        }
        if any(str(v or "").strip() != "" for v in cleaned.values()):
            rows.append(cleaned)
    return headers, rows


def infer_entity_type(headers: List[str]) -> str:
    """Choose the entity type whose field aliases best match the file headers."""
    best_entity = "projects"
    best_total = -1.0
    cleaned_headers = [_clean_header(h) for h in headers if _clean_header(h)]
    if not cleaned_headers:
        return best_entity

    for entity_type, field_map in ENTITY_FIELD_ALIASES.items():
        all_aliases = [alias for aliases in field_map.values() for alias in aliases]
        total_score = 0.0
        for h in cleaned_headers:
            match = process.extractOne(h, all_aliases, scorer=fuzz.WRatio)
            if match:
                total_score += float(match[1])
        avg_score = total_score / len(cleaned_headers)
        if avg_score > best_total:
            best_total = avg_score
            best_entity = entity_type
    return best_entity


def suggest_column_mappings(
    headers: List[str],
    rows: List[Dict[str, Any]],
    entity_type: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Use rapidfuzz to suggest column -> canonical field mappings with confidence scores.
    Flags low-confidence (<80%) or unmapped headers for user confirmation.
    """
    resolved_entity = entity_type if entity_type in ENTITY_FIELD_ALIASES else infer_entity_type(headers)
    field_aliases = ENTITY_FIELD_ALIASES[resolved_entity]

    alias_lookup: Dict[str, str] = {}
    choices: List[str] = []
    for canon_field, aliases in field_aliases.items():
        for alias in aliases:
            alias_lookup[alias] = canon_field
            choices.append(alias)

    mappings: List[CsvColumnMapping] = []
    used_targets: set[str] = set()
    requires_confirmation = False

    for header in headers:
        cleaned = _clean_header(header)
        best_field: Optional[str] = None
        confidence = 0.0

        if cleaned in field_aliases:
            best_field = cleaned
            confidence = 100.0
        else:
            for canon_field, aliases in field_aliases.items():
                if cleaned in aliases:
                    best_field = canon_field
                    confidence = 100.0
                    break

        if best_field is None and choices and cleaned:
            match = process.extractOne(cleaned, choices, scorer=fuzz.WRatio)
            if match:
                matched_alias, score, _ = match
                confidence = round(float(score), 1)
                if confidence >= 55.0:
                    best_field = alias_lookup[matched_alias]

        if best_field and best_field in used_targets:
            best_field = None
            confidence = min(confidence, 60.0)
        elif best_field:
            used_targets.add(best_field)

        low_conf = best_field is None or confidence < CONFIDENCE_THRESHOLD
        if low_conf:
            requires_confirmation = True

        samples: List[str] = []
        for r in rows[:5]:
            val = str(r.get(header, "") or "").strip()
            if val and val not in samples:
                samples.append(val)
            if len(samples) >= 2:
                break

        mappings.append(
            CsvColumnMapping(
                source_column=header,
                target_field=best_field,
                confidence=round(confidence, 1),
                needs_confirmation=low_conf,
                sample_values=samples,
            )
        )

    return {
        "entity_type": resolved_entity,
        "mappings": mappings,
        "requires_confirmation": requires_confirmation,
        "available_target_fields": list(field_aliases.keys()),
        "row_count": len(rows),
        "preview_rows": rows[:5],
        "rows": rows,
    }


def coerce_float(val: Any, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    if isinstance(val, (int, float)):
        return float(val)
    text = re.sub(r"[₹$,%\s]", "", str(val)).strip()
    text = re.sub(r"^(?:rs\.?|inr)", "", text, flags=re.IGNORECASE).strip()
    m = re.match(r"^(-?[0-9]+(?:\.[0-9]+)?)(cr|crore|lakh|lac|l)?$", text, flags=re.IGNORECASE)
    if not m:
        try:
            return float(text)
        except ValueError:
            return default
    num = float(m.group(1))
    unit = (m.group(2) or "").lower()
    if unit.startswith("cr"):
        return num * 10_000_000.0
    if unit.startswith("l"):
        return num * 100_000.0
    return num


def coerce_record(
    raw_row: Dict[str, Any],
    column_mapping: Dict[str, Optional[str]],
    entity_type: str,
) -> Dict[str, Any]:
    """Map one raw row into canonical schema fields for the target entity."""
    mapped: Dict[str, Any] = {}
    for src_col, target_field in column_mapping.items():
        if not target_field:
            continue
        if src_col in raw_row:
            mapped[target_field] = raw_row[src_col]

    float_fields = {
        "contract_value",
        "total_cost",
        "monthly_burn",
        "retention_pct",
        "retention_held",
        "vendor_dues",
        "amount",
        "limit_amount",
        "used_amount",
        "cash_in_hand",
        "interest_rate_pct",
        "margin_pct",
        "margin_amount",
    }
    for f in float_fields:
        if f in mapped:
            mapped[f] = coerce_float(mapped[f], 0.0)

    date_fields = {
        "start_date",
        "end_date",
        "raised_date",
        "due_date",
        "paid_date",
        "issue_date",
        "expiry_date",
    }
    for df in date_fields:
        if df in mapped:
            mapped[df] = _normalize_date_str(mapped[df])

    if entity_type == "ra_bills":
        if not mapped.get("paid_date"):
            mapped["paid_date"] = None
        if not mapped.get("due_date"):
            mapped["due_date"] = None
    elif entity_type == "bank_guarantees":
        amt = float(mapped.get("amount", 0.0))
        if "margin_pct" not in mapped or float(mapped.get("margin_pct") or 0.0) <= 0.0:
            if float(mapped.get("margin_amount") or 0.0) > 0.0 and amt > 0.0:
                mapped["margin_pct"] = round((float(mapped["margin_amount"]) / amt) * 100.0, 2)
            else:
                mapped["margin_pct"] = 20.0
        if "margin_amount" not in mapped or float(mapped.get("margin_amount") or 0.0) == 0.0:
            mpct = float(mapped.get("margin_pct", 20.0))
            mapped["margin_amount"] = round(amt * (mpct / 100.0), 2)
    elif entity_type == "projects":
        if not mapped.get("end_date"):
            mapped["end_date"] = None
    elif entity_type == "bank_facilities":
        ftype = str(mapped.get("facility_type", "CC/OD")).strip().upper()
        if ftype in {"CC", "OD", "CC_OD", "CC/OD"}:
            mapped["facility_type"] = "CC/OD"
        elif ftype == "BG":
            mapped["facility_type"] = "BG"
        elif ftype == "CASH":
            mapped["facility_type"] = "Cash"

    return mapped
