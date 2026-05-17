from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

if TYPE_CHECKING:
    from app.models.food import Food


class MealTemplate(Base):
    """A reusable daily meal plan keyed by day type.

    Slice 6 will use these as the source from which `daily_meal_plans`
    is auto-populated based on the current day's inferred type.
    """

    __tablename__ = "meal_templates"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    # Application-level CHECK: one of work | training | rest | compound
    day_type: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String, nullable=True)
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

    items: Mapped[list["MealTemplateItem"]] = relationship(
        back_populates="template",
        cascade="all, delete-orphan",
        order_by="MealTemplateItem.sort_order",
        lazy="selectin",
    )


class MealTemplateItem(Base):
    """One food entry inside a meal template, scoped to a particular meal
    slot (breakfast / lunch / dinner / snack / pre_workout / post_workout)
    and quantity expressed in `food.serving_size` units.
    """

    __tablename__ = "meal_template_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    template_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("meal_templates.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Application-level CHECK: one of the six slot literals above
    meal_slot: Mapped[str] = mapped_column(String, nullable=False)
    food_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("food_items.id", ondelete="RESTRICT"),
        nullable=False,
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    sort_order: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )

    template: Mapped["MealTemplate"] = relationship(back_populates="items")
    food: Mapped["Food"] = relationship(lazy="selectin")
