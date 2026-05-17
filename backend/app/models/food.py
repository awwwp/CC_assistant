from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Food(Base):
    """A food in the user-curated nutrition library.

    Macros (`protein_g` etc.) are per `serving_size` units of
    `serving_unit`. Micronutrient detail is intentionally not modeled
    yet — stash that in `notes` until real usage shows we need
    structured fields (DESIGN.md §4.3).
    """

    __tablename__ = "food_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    category: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    serving_size: Mapped[float] = mapped_column(Float, nullable=False)
    serving_unit: Mapped[str] = mapped_column(String, nullable=False)
    calories: Mapped[float] = mapped_column(Float, nullable=False)
    protein_g: Mapped[float] = mapped_column(
        Float, nullable=False, default=0.0, server_default="0"
    )
    carb_g: Mapped[float] = mapped_column(
        Float, nullable=False, default=0.0, server_default="0"
    )
    fat_g: Mapped[float] = mapped_column(
        Float, nullable=False, default=0.0, server_default="0"
    )
    fiber_g: Mapped[float] = mapped_column(
        Float, nullable=False, default=0.0, server_default="0"
    )
    gi_value: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="1"
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
