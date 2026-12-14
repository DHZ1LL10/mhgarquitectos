from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import select

from app.appointments.models import Appointment
from app.appointments.schemas import (
    AppointmentCreate,
    AppointmentData,
    AppointmentOutput,
    AppointmentPatch,
)
from app.appointments.service import validate_transition
from app.auth.audit import record_audit
from app.auth.permissions import has_permission
from app.auth.security import enforce_public_rate_limit
from app.dependencies import AuthenticatedUser, Configuration, Database

router = APIRouter(prefix="/appointments", tags=["Appointments"])


@router.post(
    "",
    response_model=AppointmentOutput,
    status_code=201,
    description="Public appointment request. Does not reserve availability or confirm a booking.",
)
def create_appointment(
    payload: AppointmentCreate, request: Request, db: Database, settings: Configuration
):
    enforce_public_rate_limit(
        request, db, settings, "appointments", settings.public_rate_limit_appointments
    )
    item = Appointment(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.patch(
    "/{id}",
    response_model=AppointmentOutput,
    description="Authenticated administrator operation.",
)
def update_appointment(id: UUID, payload: AppointmentPatch, db: Database, actor: AuthenticatedUser):
    item = db.scalar(select(Appointment).where(Appointment.id == id).with_for_update())
    if item is None:
        raise HTTPException(404, "Appointment not found")
    if not has_permission(actor.role, actor.permissions, "appointments.manage") and not (
        has_permission(actor.role, actor.permissions, "appointments.manage_assigned")
        and item.assigned_user_id == actor.id
    ):
        raise HTTPException(403, "Only assigned appointments can be changed")
    previous_status = item.status
    existing = {name: getattr(item, name) for name in AppointmentData.model_fields}
    merged = AppointmentData.model_validate({**existing, **payload.model_dump(exclude_unset=True)})
    validate_transition(item.status, merged.status)
    for name, value in merged.model_dump().items():
        setattr(item, name, value)
    actions = {
        "confirmed": "APPOINTMENT_CONFIRMED",
        "cancelled": "APPOINTMENT_CANCELLED",
        "completed": "APPOINTMENT_COMPLETED",
    }
    action = (
        actions.get(merged.status, "APPOINTMENT_UPDATED")
        if merged.status != previous_status
        else "APPOINTMENT_UPDATED"
    )
    record_audit(
        db,
        actor,
        action,
        "appointment",
        item.id,
        {"status": merged.status},
    )
    db.commit()
    db.refresh(item)
    return item
