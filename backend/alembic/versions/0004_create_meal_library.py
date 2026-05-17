"""create food_items, meal_templates, meal_template_items tables

Revision ID: 0004
Revises: 0003
Create Date: 2026-05-17

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "food_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("category", sa.String(), nullable=True),
        sa.Column("serving_size", sa.Float(), nullable=False),
        sa.Column("serving_unit", sa.String(), nullable=False),
        sa.Column("calories", sa.Float(), nullable=False),
        sa.Column(
            "protein_g",
            sa.Float(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "carb_g", sa.Float(), nullable=False, server_default=sa.text("0")
        ),
        sa.Column(
            "fat_g", sa.Float(), nullable=False, server_default=sa.text("0")
        ),
        sa.Column(
            "fiber_g",
            sa.Float(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("gi_value", sa.Integer(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("1"),
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_table(
        "meal_templates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("day_type", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("1"),
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_table(
        "meal_template_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("template_id", sa.Integer(), nullable=False),
        sa.Column("meal_slot", sa.String(), nullable=False),
        sa.Column("food_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column(
            "sort_order",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.ForeignKeyConstraint(
            ["template_id"], ["meal_templates.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["food_id"], ["food_items.id"], ondelete="RESTRICT"
        ),
    )
    op.create_index(
        "ix_meal_template_items_template_id",
        "meal_template_items",
        ["template_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_meal_template_items_template_id",
        table_name="meal_template_items",
    )
    op.drop_table("meal_template_items")
    op.drop_table("meal_templates")
    op.drop_table("food_items")
