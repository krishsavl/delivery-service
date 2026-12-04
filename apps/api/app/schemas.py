from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import BookingStatus


class SlotOut(BaseModel):
    id: UUID
    starts_at: datetime
    ends_at: datetime
    capacity: int
    booked_count: int
    is_open: bool

    model_config = ConfigDict(from_attributes=True)


class BookingCreate(BaseModel):
    slot_id: UUID
    customer_name: str = Field(min_length=1, max_length=160)
    customer_email: EmailStr | None = None
    customer_phone: str | None = Field(default=None, max_length=40)
    external_order_id: str | None = Field(default=None, max_length=160)


class BookingOut(BaseModel):
    id: UUID
    slot_id: UUID
    status: BookingStatus
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
