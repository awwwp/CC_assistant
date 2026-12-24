"""Create the single-user settings table. No existing row is changed.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-24

Back up SQLite before upgrading. The online environment checks foreign keys.
Export any confirmed settings before downgrade, which removes only this table.
"""
from alembic import op
import sqlalchemy as sa

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("user_settings"):
        # A previous interrupted local run may have created the empty table
        # while leaving alembic_version at 0005. Reuse it only when its shape
        # is the expected one. Never silently preserve unknown settings data.
        columns = {column["name"] for column in inspector.get_columns("user_settings")}
        expected = {
            "id",
            "time_zone",
            "week_starts_on",
            "block_minutes",
            "weekly_capacity_minutes",
            "version",
            "created_at",
            "updated_at",
        }
        if columns != expected:
            raise RuntimeError("user_settings already exists with an unexpected schema")
        strict = bind.execute(
            sa.text("SELECT strict FROM pragma_table_list WHERE name = 'user_settings'")
        ).scalar_one_or_none()
        table_sql = bind.execute(
            sa.text(
                "SELECT sql FROM sqlite_master "
                "WHERE type = 'table' AND name = 'user_settings'"
            )
        ).scalar_one_or_none()
        normalized_sql = "".join((table_sql or "").lower().split())
        required_fragments = (
            "check(id=1)",
            "check(length(trim(time_zone))>0)",
            "week_starts_onin(1,7)",
            "block_minutesbetween1and1440",
            "weekly_capacity_minutesbetween0and10080",
            "version>=1",
            "created_atintegernotnull",
            "updated_atintegernotnull",
        )
        if strict != 1 or any(fragment not in normalized_sql for fragment in required_fragments):
            raise RuntimeError("user_settings already exists with an unexpected schema")
        row_count = bind.execute(sa.text("SELECT COUNT(*) FROM user_settings")).scalar_one()
        if row_count:
            raise RuntimeError(
                "user_settings already contains rows while alembic_version is 0005; "
                "restore a backup or review the database before upgrading"
            )
        return

    # SQLAlchemy 2.0.36 does not yet expose the SQLite STRICT table option.
    op.execute("""
        CREATE TABLE user_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            time_zone TEXT NOT NULL CHECK (length(trim(time_zone)) > 0),
            week_starts_on INTEGER NOT NULL DEFAULT 1 CHECK (week_starts_on IN (1, 7)),
            block_minutes INTEGER NOT NULL DEFAULT 60 CHECK (block_minutes BETWEEN 1 AND 1440),
            weekly_capacity_minutes INTEGER CHECK (weekly_capacity_minutes BETWEEN 0 AND 10080),
            version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        ) STRICT
    """)


def downgrade() -> None:
    op.drop_table("user_settings")
