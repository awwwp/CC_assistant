from sqlalchemy import CheckConstraint, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class UserSettings(Base):
    """The single confirmed set of preferences. Timestamps are UTC Unix seconds."""

    __tablename__ = "user_settings"
    __table_args__ = (
        CheckConstraint("id = 1"),
        CheckConstraint("length(trim(time_zone)) > 0"),
        CheckConstraint("week_starts_on IN (1, 7)"),
        CheckConstraint("block_minutes BETWEEN 1 AND 1440"),
        CheckConstraint(
            "weekly_capacity_minutes IS NULL OR weekly_capacity_minutes BETWEEN 0 AND 10080"
        ),
        CheckConstraint("version >= 1"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    time_zone: Mapped[str] = mapped_column(Text)
    week_starts_on: Mapped[int] = mapped_column(server_default="1")
    block_minutes: Mapped[int] = mapped_column(server_default="60")
    weekly_capacity_minutes: Mapped[int | None]
    version: Mapped[int] = mapped_column(server_default="1")
    created_at: Mapped[int]
    updated_at: Mapped[int]
