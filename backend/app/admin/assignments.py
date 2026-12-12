from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from app.appointments.models import Appointment
from app.auth.audit import record_audit
from app.auth.models import AdminUser
from app.auth.permissions import has_permission
from app.common import InputModel
from app.dependencies import AuthenticatedUser, Database, require_owner
from app.kitchen_configurations.models import KitchenConfiguration

router = APIRouter(prefix="/admin/assignments", dependencies=[Depends(require_owner)])


class AssignmentInput(InputModel):
    assigned_user_id: UUID | None


@router.get("/people")
def people(db: Database):
    return [
        {"id": str(user.id), "name": user.full_name}
        for user in db.scalars(select(AdminUser).where(AdminUser.is_active))
        if has_permission(user.role, user.permissions, "appointments.view")
        or has_permission(user.role, user.permissions, "kitchens.view")
    ]


@router.post("/{kind}/{id}")
def assign(
    kind: Literal["appointments", "kitchens"],
    id: UUID,
    payload: AssignmentInput,
    db: Database,
    actor: AuthenticatedUser,
):
    model = Appointment if kind == "appointments" else KitchenConfiguration
    item = db.scalar(select(model).where(model.id == id).with_for_update())
    if item is None:
        raise HTTPException(404, "Registro no encontrado")
    if payload.assigned_user_id:
        user = db.get(AdminUser, payload.assigned_user_id)
        if (
            not user
            or not user.is_active
            or not has_permission(
                user.role,
                user.permissions,
                "appointments.view" if kind == "appointments" else "kitchens.view",
            )
        ):
            raise HTTPException(422, "El responsable debe tener acceso a este módulo")
    item.assigned_user_id = payload.assigned_user_id
    record_audit(
        db,
        actor,
        "RESPONSIBLE_ASSIGNED",
        kind,
        item.id,
        {"assigned_user_id": str(payload.assigned_user_id) if payload.assigned_user_id else None},
    )
    db.commit()
    return {"ok": True}
