from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import settings
from app.models import User, UserRole

_password_hasher = PasswordHasher()
_JWT_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "sub": str(user.id),
        "tid": str(user.tenant_id),
        "role": user.role.value,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(claims, settings.app_secret, algorithm=_JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, str]:
    claims = jwt.decode(token, settings.app_secret, algorithms=[_JWT_ALGORITHM])
    if not all(key in claims for key in ("sub", "tid", "role")):
        raise jwt.InvalidTokenError("Required claims are missing")
    UUID(claims["sub"])
    UUID(claims["tid"])
    UserRole(claims["role"])
    return claims
