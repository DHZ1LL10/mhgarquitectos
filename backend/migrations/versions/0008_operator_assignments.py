"""Add nullable operational ownership and preserve previous project access."""

import sqlalchemy as sa
from alembic import op

revision = "0008_operator_assignments"
down_revision = "0007_managed_projects"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "kitchen_configurations", sa.Column("workflow_status", sa.String(20), nullable=True)
    )
    op.create_check_constraint(
        "ck_kitchen_workflow_status",
        "kitchen_configurations",
        "workflow_status IS NULL OR workflow_status IN ('pending', 'in_progress', 'completed')",
    )
    for table in ("appointments", "kitchen_configurations"):
        op.add_column(table, sa.Column("assigned_user_id", sa.UUID(), nullable=True))
        op.create_foreign_key(
            f"fk_{table}_assigned_user",
            table,
            "admin_users",
            ["assigned_user_id"],
            ["id"],
            ondelete="SET NULL",
        )
        op.create_index(f"ix_{table}_assigned_user_id", table, ["assigned_user_id"])
    op.execute("""UPDATE admin_users SET permissions =
        (SELECT jsonb_agg(DISTINCT value) FROM jsonb_array_elements(permissions || '["projects.view", "projects.publish"]'::jsonb))
        WHERE permissions ? 'projects.manage'""")


def downgrade():
    op.drop_constraint("ck_kitchen_workflow_status", "kitchen_configurations", type_="check")
    op.drop_column("kitchen_configurations", "workflow_status")
    op.execute(
        """UPDATE admin_users SET permissions = permissions - 'projects.view' - 'projects.publish' - 'appointments.manage_assigned'"""
    )
    for table in ("appointments", "kitchen_configurations"):
        op.drop_index(f"ix_{table}_assigned_user_id", table)
        op.drop_constraint(f"fk_{table}_assigned_user", table, type_="foreignkey")
        op.drop_column(table, "assigned_user_id")
