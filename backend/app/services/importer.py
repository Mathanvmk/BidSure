from __future__ import annotations

import csv
import io
import re
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple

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
        "project_name": ["project name", "project", "work name"],
        "bg_number": ["bg number", "bg no", "guarantee number", "reference no"],
        "bank_name": ["bank name", "bank", "issuing bank"],
        "amount": ["amount", "bg amount", "guarantee amount", "value"],
        "margin_pct": ["margin pct", "margin %", "cash margin %"],
        "margin_amount": ["margin amount", "margin blocked", "blocked margin", "fd margin", "cash margin"],
        "issue_date": ["issue date", "issued on", "start date"],
        "expiry_date": ["expiry date", "valid till", "maturity date", "due date"],
        "status": ["status", "bg status"],
    },
}


def _clean_header(h: Any) -> str:
    return re.sub(r"[_\-\s]+", " ", str(h or "")).strip().lower()


def _serialize_cell(val: Any) -> Any:
    if val is None:
        return ""
    if isinstance(val, (datetime, date)):
        return val.strftime("%Y-%m-%d")
    return str(val).strip() if isinstance(val, str) else val


def parse_tabular_file(filename: str, content: bytes) -> Tuple[List[str], List[Dict[str, Any]]]:
    """Parse .csv or .xlsx bytes into (headers, row_dicts)."""
    lower_name = (filename or "").lower()
    if lower_name.endswith(".xlsx") or lower_name.endswith(".xlsm"):
        wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        raw_headers = next(rows_iter, None)
        if not raw_headers:
            wb.close()
            return [], []
        headers = [str(h).strip() if h is not None else f"col_{i+1}" for i, h in enumerate(raw_headers)]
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

    text = content.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        return [], []
    headers = [h.strip() for h in reader.fieldnames if h is not None]
    rows = []
    for raw_row in reader:
        cleaned = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k is not None}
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

        mappings.append(
            CsvColumnMapping(
                source_column=header,
                target_field=best_field,
                confidence=round(confidence, 1),
                needs_confirmation=low_conf,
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
    text = re.sub(r"[₹$,\s]", "", str(val)).strip()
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

    if entity_type == "ra_bills":
        if not mapped.get("paid_date"):
            mapped["paid_date"] = None
        if not mapped.get("due_date"):
            mapped["due_date"] = None
    elif entity_type == "bank_guarantees":
        if "margin_amount" not in mapped or mapped["margin_amount"] == 0.0:
            amt = float(mapped.get("amount", 0.0))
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
