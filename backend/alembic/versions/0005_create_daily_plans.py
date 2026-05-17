"""create daily_meal_plans, daily_meal_items tables

Revision ID: 0005
Revises: 0004
Create Date: 2026-05-17

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "daily_meal_plans",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("day_type", sa.String(), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.Column("template_id", sa.Integer(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["template_id"], ["meal_templates.id"], ondelete="SET NULL"
        ),
        sa.UniqueConstraint("date", name="uq_daily_meal_plans_date"),
    )
    op.create_index(
        "ix_daily_meal_plans_date", "daily_meal_plans", ["date"]
    )

    op.create_table(
        "daily_meal_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("plan_id", sa.Integer(), nullable=False),
        sa.Column("meal_slot", sa.String(), nullable=False),
        sa.Column("food_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column(
            "is_consumed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column(
            "sort_order",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.ForeignKeyConstraint(
            ["plan_id"], ["daily_meal_plans.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["food_id"], ["food_items.id"], ondelete="RESTRICT"
        ),
    )
    op.create_index(
        "ix_daily_meal_items_plan_id", "daily_meal_items", ["plan_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_daily_meal_items_plan_id", table_name="daily_meal_items")
    op.drop_table("daily_meal_items")
    op.drop_index("ix_daily_meal_plans_date", table_name="daily_meal_plans")
    op.drop_table("daily_meal_plans")
