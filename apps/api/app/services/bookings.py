from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import Booking, BookingStatus, Customer, Slot


class SlotUnavailableError(Exception):
    """The slot is missing, closed, or already at capacity."""


def create_booking(
    session: Session,
    *,
    tenant_id: UUID,
    slot_id: UUID,
    customer_name: str,
    customer_email: str | None = None,
    customer_phone: str | None = None,
    external_order_id: str | None = None,
) -> Booking:
    """Reserve one place and write the booking atomically.

    tenant_id must come from an authenticated principal or verified API key,
    never directly from untrusted request input.
    """
    with session.begin():
        if external_order_id is not None:
            existing = session.scalar(
                select(Booking).where(
                    Booking.tenant_id == tenant_id,
                    Booking.external_order_id == external_order_id,
                )
            )
            if existing is not None:
                return existing

        reserved_slot_id = session.scalar(
            update(Slot)
            .where(
                Slot.id == slot_id,
                Slot.tenant_id == tenant_id,
                Slot.is_open.is_(True),
                Slot.booked_count < Slot.capacity,
            )
            .values(booked_count=Slot.booked_count + 1)
            .returning(Slot.id)
        )
        if reserved_slot_id is None:
            raise SlotUnavailableError

        customer = Customer(
            tenant_id=tenant_id,
            name=customer_name,
            email=customer_email,
            phone=customer_phone,
        )
        session.add(customer)
        session.flush()

        booking = Booking(
            tenant_id=tenant_id,
            slot_id=reserved_slot_id,
            customer_id=customer.id,
            external_order_id=external_order_id,
            status=BookingStatus.CONFIRMED,
        )
        session.add(booking)
        session.flush()
        return booking
