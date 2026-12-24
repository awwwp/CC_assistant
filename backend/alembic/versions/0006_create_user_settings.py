"""Create the single-user settings table. No existing row is changed.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-24

Back up SQLite before upgrading. The online environment checks foreign keys.
Export any confirmed settings before downgrade, which removes only this table.
"""
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

# SQLAlchemy 2.0.36 does not yet expose the SQLite STRICT table option.
CREATE_SETTINGS = """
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
"""


def upgrade() -> None:
    if not op.get_context().as_sql:
        bind = op.get_bind()
        existing = bind.exec_driver_sql(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='user_settings'"
        ).scalar_one_or_none()
        # Only accept the exact empty table left by an interrupted 0006.
        if existing is not None:
            if existing.split() != CREATE_SETTINGS.split():
                raise RuntimeError("user_settings exists with an unexpected schema")
            if bind.exec_driver_sql("SELECT 1 FROM user_settings LIMIT 1").first():
                raise RuntimeError("user_settings already contains data at revision 0005")
            return
    op.execute(CREATE_SETTINGS)


def downgrade() -> None:
    op.drop_table("user_settings")
