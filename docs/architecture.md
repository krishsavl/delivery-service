# Initial architecture

## First milestone

The API is a FastAPI application. PostgreSQL is the source of truth. Tenant is the merchant boundary; all customer, slot, and booking access must be filtered by its tenant ID. Times are persisted as timezone-aware UTC timestamps, while recurring template times are interpreted in the merchant's IANA timezone.

## Capacity safety

Booking creation must use one database transaction and an atomic conditional update:

    UPDATE slots
    SET booked_count = booked_count + 1
    WHERE id = :slot_id
      AND tenant_id = :tenant_id
      AND is_open = true
      AND booked_count < capacity
    RETURNING id

If the update returns no row, the slot is unavailable. Insert the booking in the same transaction so a failed insert rolls back the capacity increment. An idempotency key or tenant-scoped external order ID prevents retries from creating duplicate bookings. Cancellation and rescheduling must adjust counts in transactions too.

## Security boundary

Tenant IDs supplied by a browser are not proof of access. Dashboard endpoints must derive the tenant from an authenticated user; integrations must derive it from a verified API key. Public widget requests should use a restricted publishable key and an allowed-origin check. Never expose customer PII in slot availability responses.

## Deployment notes

Use a pooled PostgreSQL connection URL for serverless deployment. Do not create schema from application startup in production; use Alembic migrations. Scheduled work should use a secured external cron trigger or queue. Email and webhook jobs need retry records and idempotent handlers.
