from __future__ import annotations

import os
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Generator, Optional
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    event,
)
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, relationship, sessionmaker

from app.config import DEFAULT_CONTRACTOR_NAME, get_settings


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:8]}"


def get_upload_dir() -> Path:
    settings = get_settings()
    raw_dir = os.getenv("UPLOAD_DIR") or settings.upload_dir or "./uploads"
    upload_dir = Path(raw_dir).resolve()
    upload_dir.mkdir(parents=True, exist_ok=True)
    return upload_dir


def _normalize_database_url(raw_url: Optional[str]) -> str:
    settings = get_settings()
    candidate = raw_url if raw_url is not None else (os.getenv("DATABASE_URL") or settings.database_url)
    if not candidate or not candidate.strip():
        db_path = os.getenv("BIDSURE_DB_PATH") or settings.sqlite_path or "./bidsure.db"
        return f"sqlite:///{db_path}"
    url = candidate.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://") and "+psycopg" not in url:
        url = "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


class Base(DeclarativeBase):
    pass


class ContractorModel(Base):
    __tablename__ = "contractors"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(255), nullable=False, default=DEFAULT_CONTRACTOR_NAME)
    gstin = Column(String(64), nullable=True)
    city = Column(String(128), nullable=True)
    contractor_type = Column(String(128), nullable=False, default="")
    business_details_json = Column(Text, nullable=False, default="{}")
    onboarding_completed = Column(Boolean, nullable=False, default=False)
    onboarding_step = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class UserModel(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id", ondelete="CASCADE"), nullable=False)
    full_name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(512), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class SessionModel(Base):
    __tablename__ = "sessions"

    token = Column(String(128), primary_key=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    remember_me = Column(Boolean, nullable=False, default=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class AlertDismissalModel(Base):
    __tablename__ = "alert_dismissals"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id", ondelete="CASCADE"), nullable=False, default=1)
    alert_key = Column(String(255), nullable=False, index=True)
    dismissed_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    resolved = Column(Boolean, nullable=False, default=False)


class ProjectModel(Base):
    __tablename__ = "projects"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id"), nullable=False, default=1)
    name = Column(String(255), nullable=False)
    client_name = Column(String(255), nullable=False, default="")
    contract_value = Column(Float, nullable=False, default=0.0)
    total_cost = Column(Float, nullable=False, default=0.0)
    monthly_burn = Column(Float, nullable=False, default=0.0)
    retention_pct = Column(Float, nullable=False, default=5.0)
    retention_held = Column(Float, nullable=False, default=0.0)
    vendor_dues = Column(Float, nullable=False, default=0.0)
    start_date = Column(String(32), nullable=False)
    end_date = Column(String(32), nullable=True)
    status = Column(String(64), nullable=False, default="Ongoing")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class RABillModel(Base):
    __tablename__ = "ra_bills"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id"), nullable=False, default=1)
    project_id = Column(String(64), nullable=False, default="")
    project_name = Column(String(255), nullable=False, default="")
    bill_number = Column(String(128), nullable=False)
    amount = Column(Float, nullable=False, default=0.0)
    retention_pct = Column(Float, nullable=False, default=5.0)
    raised_date = Column(String(32), nullable=False)
    due_date = Column(String(32), nullable=True)
    paid_date = Column(String(32), nullable=True)
    status = Column(String(64), nullable=False, default="Pending")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class BankFacilityModel(Base):
    __tablename__ = "bank_facilities"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id"), nullable=False, default=1)
    bank_name = Column(String(255), nullable=False)
    facility_type = Column(String(32), nullable=False)  # CC/OD | BG | Cash
    limit_amount = Column(Float, nullable=False, default=0.0)
    used_amount = Column(Float, nullable=False, default=0.0)
    cash_in_hand = Column(Float, nullable=False, default=0.0)
    interest_rate_pct = Column(Float, nullable=False, default=10.5)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class BankGuaranteeModel(Base):
    __tablename__ = "bank_guarantees"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id"), nullable=False, default=1)
    project_id = Column(String(64), nullable=False, default="")
    project_name = Column(String(255), nullable=False, default="")
    bg_number = Column(String(128), nullable=False)
    bank_name = Column(String(255), nullable=False, default="")
    amount = Column(Float, nullable=False, default=0.0)
    margin_pct = Column(Float, nullable=False, default=20.0)
    margin_amount = Column(Float, nullable=False, default=0.0)
    issue_date = Column(String(32), nullable=False)
    expiry_date = Column(String(32), nullable=False)
    status = Column(String(64), nullable=False, default="Active")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class TenderModel(Base):
    __tablename__ = "tenders"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id"), nullable=False, default=1)
    filename = Column(String(512), nullable=False)
    title = Column(String(512), nullable=False, default="New Tender")
    client_name = Column(String(255), nullable=False, default="")
    file_path = Column(String(1024), nullable=False)
    storage_url = Column(String(1024), nullable=True)
    page_count = Column(Integer, nullable=False, default=1)
    pages_json = Column(Text, nullable=False, default="[]")
    extraction_source = Column(String(64), nullable=False, default="gemini")
    extraction_warning = Column(Text, nullable=False, default="")
    is_scanned = Column(Boolean, nullable=False, default=False)
    manual_entry_required = Column(Boolean, nullable=False, default=False)
    uploaded_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)

    fields = relationship("TenderFieldModel", back_populates="tender", cascade="all, delete-orphan")


class TenderFieldModel(Base):
    __tablename__ = "tender_fields"

    id = Column(String(64), primary_key=True)
    tender_id = Column(String(64), ForeignKey("tenders.id", ondelete="CASCADE"), nullable=False)
    field_name = Column(String(128), nullable=False)
    label = Column(String(255), nullable=False, default="")
    value_json = Column(Text, nullable=False, default="null")
    display_value = Column(String(512), nullable=False, default="")
    unit = Column(String(64), nullable=False, default="")
    source_quote = Column(Text, nullable=False, default="")
    page = Column(Integer, nullable=False, default=1)
    clause_label = Column(String(128), nullable=False, default="")
    status = Column(String(64), nullable=False, default="needs_review")
    verified = Column(Boolean, nullable=False, default=False)
    kind = Column(String(32), nullable=False, default="fact")
    match_score = Column(Float, nullable=False, default=0.0)
    required = Column(Boolean, nullable=False, default=False)
    alternative_value_json = Column(Text, nullable=False, default="null")
    alternative_display = Column(String(512), nullable=False, default="")
    is_derived = Column(Boolean, nullable=False, default=False)
    sort_order = Column(Integer, nullable=False, default=0)

    tender = relationship("TenderModel", back_populates="fields")


class ScenarioModel(Base):
    __tablename__ = "scenarios"

    id = Column(String(64), primary_key=True)
    tender_id = Column(String(64), ForeignKey("tenders.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False, default="Baseline")
    delay_days = Column(Integer, nullable=False, default=0)
    cost_overrun_pct = Column(Float, nullable=False, default=0.0)
    assumptions_json = Column(Text, nullable=False, default="{}")
    result_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)


class DecisionModel(Base):
    __tablename__ = "decisions"

    id = Column(String(64), primary_key=True)
    contractor_id = Column(Integer, ForeignKey("contractors.id", ondelete="CASCADE"), nullable=False, default=1)
    tender_id = Column(String(64), ForeignKey("tenders.id", ondelete="CASCADE"), nullable=False, unique=True)
    tender_title = Column(String(512), nullable=False, default="")
    company_name = Column(String(255), nullable=False, default="")
    contract_value = Column(Float, nullable=False, default=0.0)
    outcome = Column(String(64), nullable=False)
    ca_verified = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=False, default="")
    assumptions_json = Column(Text, nullable=False, default="{}")
    scenario_json = Column(Text, nullable=False, default="{}")
    tender_fields_json = Column(Text, nullable=False, default="[]")
    data_readiness_json = Column(Text, nullable=False, default="{}")
    result_json = Column(Text, nullable=False, default="{}")
    saved_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)


_engine: Optional[Engine] = None
_SessionLocal: Optional[sessionmaker] = None
_current_db_url: Optional[str] = None
_initialized_urls: set[str] = set()


def _create_sa_engine(db_url: str) -> Engine:
    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    eng = create_engine(db_url, connect_args=connect_args, future=True, pool_pre_ping=True)
    if db_url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return eng


def get_engine() -> Engine:
    global _engine, _SessionLocal, _current_db_url
    desired_url = _normalize_database_url(None)
    if _engine is None or _current_db_url != desired_url:
        try:
            _engine = _create_sa_engine(desired_url)
            if not desired_url.startswith("sqlite"):
                with _engine.connect():
                    pass
        except Exception:
            desired_url = _normalize_database_url("")
            _engine = _create_sa_engine(desired_url)
        _current_db_url = desired_url
        _SessionLocal = sessionmaker(bind=_engine, autocommit=False, autoflush=False, expire_on_commit=False)
    return _engine


def reset_engine(database_url: Optional[str] = None) -> Engine:
    global _engine, _SessionLocal, _current_db_url
    if _engine is not None:
        _engine.dispose()
    resolved = _normalize_database_url(database_url)
    _engine = _create_sa_engine(resolved)
    _current_db_url = resolved
    _SessionLocal = sessionmaker(bind=_engine, autocommit=False, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(bind=_engine)
    _initialized_urls.add(str(_engine.url))
    with _SessionLocal() as db:
        ensure_default_contractor(db)
    return _engine


def get_session_factory() -> sessionmaker:
    get_engine()
    assert _SessionLocal is not None
    return _SessionLocal


def _ensure_sqlite_columns(eng: Engine) -> None:
    if not str(eng.url).startswith("sqlite"):
        return
    migrations = {
        "contractors": {
            "contractor_type": "VARCHAR(128) NOT NULL DEFAULT ''",
            "business_details_json": "TEXT NOT NULL DEFAULT '{}'",
            "onboarding_completed": "BOOLEAN NOT NULL DEFAULT 0",
            "onboarding_step": "INTEGER NOT NULL DEFAULT 1",
        },
        "tenders": {
            "extraction_warning": "TEXT NOT NULL DEFAULT ''",
            "is_scanned": "BOOLEAN NOT NULL DEFAULT 0",
            "manual_entry_required": "BOOLEAN NOT NULL DEFAULT 0",
        },
        "tender_fields": {
            "unit": "VARCHAR(64) NOT NULL DEFAULT ''",
            "clause_label": "VARCHAR(128) NOT NULL DEFAULT ''",
            "alternative_value_json": "TEXT NOT NULL DEFAULT 'null'",
            "alternative_display": "VARCHAR(512) NOT NULL DEFAULT ''",
            "is_derived": "BOOLEAN NOT NULL DEFAULT 0",
        },
        "decisions": {
            "contractor_id": "INTEGER NOT NULL DEFAULT 1",
            "company_name": "VARCHAR(255) NOT NULL DEFAULT ''",
            "contract_value": "FLOAT NOT NULL DEFAULT 0.0",
            "tender_fields_json": "TEXT NOT NULL DEFAULT '[]'",
            "data_readiness_json": "TEXT NOT NULL DEFAULT '{}'",
        },
    }
    with eng.begin() as conn:
        for table, cols in migrations.items():
            rows = conn.exec_driver_sql(f"PRAGMA table_info({table})").fetchall()
            existing = {r[1] for r in rows}
            for col_name, col_def in cols.items():
                if col_name not in existing:
                    conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")


def init_db() -> None:
    eng = get_engine()
    Base.metadata.create_all(bind=eng)
    _ensure_sqlite_columns(eng)
    get_upload_dir()
    factory = get_session_factory()
    with factory() as db:
        ensure_default_contractor(db)
    _initialized_urls.add(str(eng.url))


def init_db_if_needed() -> None:
    eng = get_engine()
    url_str = str(eng.url)
    if url_str not in _initialized_urls:
        init_db()


def ensure_default_contractor(db: Session) -> ContractorModel:
    contractor = db.query(ContractorModel).filter(ContractorModel.id == 1).first()
    if contractor is None:
        contractor = (
            db.query(ContractorModel)
            .filter(ContractorModel.name == DEFAULT_CONTRACTOR_NAME)
            .first()
        )
    if contractor is None:
        contractor = ContractorModel(
            id=1,
            name=DEFAULT_CONTRACTOR_NAME,
            gstin="",
            city="",
        )
        db.add(contractor)
        db.commit()
        db.refresh(contractor)
    return contractor


def get_db() -> Generator[Session, None, None]:
    init_db_if_needed()
    factory = get_session_factory()
    db = factory()
    try:
        yield db
    finally:
        db.close()


def _get_supabase_client():
    settings = get_settings()
    supabase_url = (os.getenv("SUPABASE_URL") or settings.supabase_url or "").strip()
    supabase_key = (os.getenv("SUPABASE_KEY") or settings.supabase_key or "").strip()
    if not supabase_url or not supabase_key:
        return None
    try:
        from supabase import create_client
        return create_client(supabase_url, supabase_key)
    except Exception:
        return None


def save_uploaded_file(filename: str, content: bytes) -> tuple[str, Optional[str]]:
    """Save file locally under UPLOAD_DIR and mirror to Supabase Storage if configured."""
    upload_dir = get_upload_dir()
    safe_name = Path(filename).name.replace(" ", "_")
    target = upload_dir / safe_name
    if target.exists():
        stem = target.stem
        suffix = target.suffix
        ts = int(datetime.now(timezone.utc).timestamp() * 1000)
        target = upload_dir / f"{stem}_{ts}{suffix}"
    target.write_bytes(content)

    storage_url: Optional[str] = None
    client = _get_supabase_client()
    if client is not None:
        bucket = os.getenv("SUPABASE_STORAGE_BUCKET", "bidsure-uploads")
        try:
            client.storage.from_(bucket).upload(
                path=target.name,
                file=content,
                file_options={"content-type": "application/pdf", "upsert": "true"},
            )
            storage_url = client.storage.from_(bucket).get_public_url(target.name)
        except Exception:
            storage_url = None

    return str(target), storage_url


def parse_iso_date(val: Optional[str], fallback: Optional[date] = None) -> Optional[date]:
    if not val:
        return fallback
    return date.fromisoformat(str(val)[:10])
