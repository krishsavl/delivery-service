import re
from uuid import uuid4

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.security import create_access_token, hash_password, verify_password
from app.dependencies import CurrentTenant, CurrentUser, DbSession
from app.models import Tenant, User, UserRole
from app.schemas_auth import AuthResponse, LoginRequest, MerchantOut, MerchantRegister, UserOut

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _slug_base(name: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return (cleaned[:55].rstrip("-") or "merchant")


def _auth_response(user: User, tenant: Tenant) -> AuthResponse:
    return AuthResponse(
        access_token=create_access_token(user),
        merchant=MerchantOut(
            id=tenant.id,
            name=tenant.name,
            slug=tenant.slug,
            timezone=tenant.timezone,
        ),
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(data: MerchantRegister, session: DbSession) -> AuthResponse:
    email = str(data.email).lower()
    tenant_id = uuid4()
    tenant = Tenant(
        id=tenant_id,
        name=data.business_name.strip(),
        slug=f"{_slug_base(data.business_name)}-{uuid4().hex[:8]}",
        timezone=data.timezone,
    )
    user = User(
        tenant_id=tenant_id,
        email=email,
        password_hash=hash_password(data.password),
        role=UserRole.OWNER,
    )
    try:
        with session.begin():
            if session.scalar(select(User.id).where(User.email == email)) is not None:
                raise HTTPException(
                    status_code=409,
                    detail="An account with this email already exists",
                )
            session.add(tenant)
            session.add(user)
            session.flush()
    except HTTPException:
        raise
    except IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists",
        ) from None
    return _auth_response(user, tenant)


@router.post("/login", response_model=AuthResponse)
def login(data: LoginRequest, session: DbSession) -> AuthResponse:
    user = session.scalar(select(User).where(User.email == str(data.email).lower()))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect",
        )
    tenant = session.get(Tenant, user.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=401, detail="Merchant account is unavailable")
    return _auth_response(user, tenant)


@router.get("/me", response_model=AuthResponse)
def me(user: CurrentUser, tenant: CurrentTenant) -> AuthResponse:
    return _auth_response(user, tenant)
