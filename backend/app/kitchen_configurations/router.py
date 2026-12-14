from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select

from app.auth.audit import record_audit
from app.auth.security import enforce_public_rate_limit
from app.common import InputModel
from app.dependencies import AuthenticatedUser, Configuration, Database, require_permission
from app.kitchen_configurations.models import KitchenConfiguration
from app.kitchen_configurations.schemas import KitchenCreate, KitchenOutput

router = APIRouter(prefix="/kitchen-configurations", tags=["Kitchen configurations"])


class WorkflowInput(InputModel):
    workflow_status: Literal["pending", "in_progress", "completed"]


@router.patch("/{id}/workflow", dependencies=[Depends(require_permission("kitchens.view"))])
def update_workflow(id: UUID, payload: WorkflowInput, db: Database, actor: AuthenticatedUser):
    item = db.scalar(
        select(KitchenConfiguration).where(KitchenConfiguration.id == id).with_for_update()
    )
    if not item:
        raise HTTPException(404, "Cotización no encontrada")
    if actor.role != "owner" and item.assigned_user_id != actor.id:
        raise HTTPException(403, "Sólo puedes modificar cotizaciones asignadas a ti")
    item.workflow_status = payload.workflow_status
    record_audit(db, actor, "KITCHEN_WORKFLOW_UPDATED", "kitchen", item.id, payload.model_dump())
    db.commit()
    return {"ok": True}


@router.post(
    "",
    response_model=KitchenOutput,
    status_code=201,
    description="Public submission. Selection snapshots are customer input, not authoritative pricing.",
)
def create_configuration(
    payload: KitchenCreate, request: Request, db: Database, settings: Configuration
):
    enforce_public_rate_limit(
        request,
        db,
        settings,
        "kitchen-configurations",
        settings.public_rate_limit_kitchen_configurations,
    )
    item = KitchenConfiguration(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.get(
    "/{id}",
    response_model=KitchenOutput,
    dependencies=[Depends(require_permission("kitchens.view"))],
    description="Authenticated administrative reader; contains personal data.",
)
def get_configuration(id: UUID, db: Database):
    item = db.get(KitchenConfiguration, id)
    if item is None:
        raise HTTPException(404, "Kitchen configuration not found")
    return item
