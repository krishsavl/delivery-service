from collections.abc import Generator
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Booking, Slot, Tenant
from app.services.bookings import SlotUnavailableError, create_booking


@pytest.fixture
def client_and_session() -> Generator[tuple[TestClient, sessionmaker[Session]], None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(engine)

    def override_db() -> Generator[Session, None, None]:
        with testing_sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as client:
            yield client, testing_sessions
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_register_login_and_protected_account(client_and_session) -> None:
    client, _ = client_and_session
    registered = client.post(
        "/api/v1/auth/register",
        json={
            "business_name": "Northside Bakery",
            "email": "owner@example.com",
            "password": "correct-horse-battery",
            "timezone": "Asia/Kolkata",
        },
    )
    assert registered.status_code == 201
    account = registered.json()
    assert account["merchant"]["name"] == "Northside Bakery"
    assert account["user"]["email"] == "owner@example.com"
    token = account["access_token"]

    protected = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert protected.status_code == 200
    assert protected.json()["merchant"]["id"] == account["merchant"]["id"]

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "OWNER@example.com", "password": "correct-horse-battery"},
    )
    assert login.status_code == 200


def test_auth_rejects_duplicate_email_and_bad_password(client_and_session) -> None:
    client, _ = client_and_session
    payload = {
        "business_name": "A Good Bakery",
        "email": "owner@example.com",
        "password": "correct-horse-battery",
    }
    assert client.post("/api/v1/auth/register", json=payload).status_code == 201
    assert client.post("/api/v1/auth/register", json=payload).status_code == 409
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": payload["email"], "password": "incorrect-password"},
    )
    assert bad_login.status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401


def test_atomic_booking_respects_capacity_and_idempotency(client_and_session) -> None:
    _, sessions = client_and_session
    with sessions() as session:
        with session.begin():
            tenant = Tenant(name="Cedar Bakery", slug="cedar-test")
            session.add(tenant)
            session.flush()
            tenant_id = tenant.id
            slot = Slot(
                tenant_id=tenant_id,
                starts_at=datetime.now(timezone.utc) + timedelta(days=1),
                ends_at=datetime.now(timezone.utc) + timedelta(days=1, hours=1),
                capacity=1,
                booked_count=0,
                is_open=True,
            )
            session.add(slot)
            session.flush()
            slot_id = slot.id

        first = create_booking(
            session,
            tenant_id=tenant_id,
            slot_id=slot_id,
            customer_name="Sam Lee",
            customer_email="sam@example.com",
            external_order_id="order-100",
        )
        retry = create_booking(
            session,
            tenant_id=tenant_id,
            slot_id=slot_id,
            customer_name="Sam Lee",
            customer_email="sam@example.com",
            external_order_id="order-100",
        )
        assert retry.id == first.id
        assert session.scalar(select(Slot.booked_count).where(Slot.id == slot_id)) == 1
        assert session.scalar(select(Booking).where(Booking.slot_id == slot_id)) is not None

        with pytest.raises(SlotUnavailableError):
            create_booking(
                session,
                tenant_id=tenant_id,
                slot_id=slot_id,
                customer_name="Taylor",
                external_order_id="order-101",
            )
        assert session.scalar(select(Slot.booked_count).where(Slot.id == slot_id)) == 1


def test_booking_cannot_cross_merchant_boundary(client_and_session) -> None:
    _, sessions = client_and_session
    with sessions() as session:
        with session.begin():
            tenant = Tenant(name="One Shop", slug="one-shop-test")
            other_tenant = Tenant(name="Other Shop", slug="other-shop-test")
            session.add_all([tenant, other_tenant])
            session.flush()
            slot = Slot(
                tenant_id=tenant.id,
                starts_at=datetime.now(timezone.utc) + timedelta(days=1),
                ends_at=datetime.now(timezone.utc) + timedelta(days=1, hours=1),
                capacity=3,
                booked_count=0,
                is_open=True,
            )
            session.add(slot)
            session.flush()
            other_tenant_id = other_tenant.id
            slot_id = slot.id

        with pytest.raises(SlotUnavailableError):
            create_booking(
                session,
                tenant_id=other_tenant_id,
                slot_id=slot_id,
                customer_name="Unauthorized",
            )
        assert session.scalar(select(Slot.booked_count).where(Slot.id == slot_id)) == 0
