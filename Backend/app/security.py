import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.config import get_settings

_settings = get_settings()
_hasher = PasswordHasher()


# --- Passwords -------------------------------------------------------------


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


# --- Access tokens (JWT) ----------------------------------------------------


@dataclass(frozen=True)
class AccessToken:
    token: str
    expires_in_seconds: int


def create_access_token(user_id: UUID, role: str) -> AccessToken:
    now = datetime.now(UTC)
    expires_at = now + timedelta(seconds=_settings.access_token_expire_seconds)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": expires_at,
        "type": "access",
    }
    token = jwt.encode(payload, _settings.jwt_secret_key, algorithm=_settings.jwt_algorithm)
    return AccessToken(token=token, expires_in_seconds=_settings.access_token_expire_seconds)


def decode_access_token(token: str) -> dict:
    # raises jwt.PyJWTError if the token is invalid or expired; caller handles it
    return jwt.decode(token, _settings.jwt_secret_key, algorithms=[_settings.jwt_algorithm])


# --- Refresh tokens (opaque, DB-backed) -------------------------------------


@dataclass(frozen=True)
class RefreshToken:
    raw: str
    hash: str
    expires_at: datetime
    expires_in_seconds: int


def issue_refresh_token() -> RefreshToken:
    raw = secrets.token_urlsafe(48)
    expires_at = datetime.now(UTC) + timedelta(
        seconds=_settings.refresh_token_expire_seconds
    )
    return RefreshToken(
        raw=raw,
        hash=hash_opaque_token(raw),
        expires_at=expires_at,
        expires_in_seconds=_settings.refresh_token_expire_seconds,
    )


def hash_refresh_token(raw_token: str) -> str:
    return hash_opaque_token(raw_token)


# --- Opaque single-use tokens (password reset, email verification) --------


@dataclass(frozen=True)
class OpaqueToken:
    raw: str
    hash: str
    expires_at: datetime


def issue_opaque_token(expire_seconds: int) -> OpaqueToken:
    raw = secrets.token_urlsafe(32)
    expires_at = datetime.now(UTC) + timedelta(seconds=expire_seconds)
    return OpaqueToken(raw=raw, hash=hash_opaque_token(raw), expires_at=expires_at)


def hash_opaque_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
