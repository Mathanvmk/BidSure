from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import ContractorModel, SessionModel, UserModel, get_db

_PBKDF2_ITERATIONS = 200_000


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt_hex, hash_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
    except Exception:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(candidate, expected)


def create_session(db: Session, user_id: str, remember_me: bool = True) -> SessionModel:
    token = secrets.token_urlsafe(36)
    ttl = timedelta(days=30 if remember_me else 1)
    session = SessionModel(
        token=token,
        user_id=user_id,
        remember_me=remember_me,
        expires_at=_utcnow() + ttl,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def extract_bearer_token(request: Request) -> Optional[str]:
    auth_header = request.headers.get("Authorization", "").strip()
    if auth_header.lower().startswith("bearer "):
        tok = auth_header[7:].strip()
        if tok:
            return tok
    query_tok = request.query_params.get("token", "").strip()
    return query_tok or None


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> UserModel:
    token = extract_bearer_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")

    session = db.get(SessionModel, token)
    if not session:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")

    if _as_utc(session.expires_at) <= _utcnow():
        db.delete(session)
        db.commit()
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")

    user = db.get(UserModel, session.user_id)
    if not user:
        raise HTTPException(status_code=401, detail="Account not found for session.")

    return user


def get_current_contractor(user: UserModel, db: Session) -> ContractorModel:
    contractor = db.get(ContractorModel, user.contractor_id)
    if not contractor:
        raise HTTPException(status_code=404, detail="Contractor workspace not found.")
    return contractor
