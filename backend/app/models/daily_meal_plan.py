from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

if TYPE_CHECKING:
    from app.models.food import Food
    from app.models.meal_template import MealTemplate


class DailyMealPlan(Base):
    """The concrete meal plan for one day. Derived from a MealTemplate via
    the auto-generator, or built manually. One row per date (UNIQUE).

    `source` is auto-maintained:
      - 'auto_from_template' — created by generate
      - 'manual'             — created by POST without a template
      - 'edited'             — was 'auto_from_template' and later patched
    DESIGN.md §4.3.
    """

    __tablename__ = "daily_meal_plans"
    __table_args__ = (UniqueConstraint("date", name="uq_daily_meal_plans_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    # Application-level CHECK: one of work | training | rest | compound
    day_type: Mapped[str] = mapped_column(String, nullable=False)
    # Application-level CHECK: 'auto_from_template' | 'manual' | 'edited'
    source: Mapped[str] = mapped_column(String, nullable=False)
    template_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("meal_templates.id", ondelete="SET NULL"),
        nullable=True,
    )
    notes: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    template: Mapped[Optional["MealTemplate"]] = relationship(lazy="selectin")
    items: Mapped[list["DailyMealItem"]] = relationship(
        back_populates="plan",
        cascade="all, delete-orphan",
        order_by="DailyMealItem.sort_order",
        lazy="selectin",
    )


class DailyMealItem(Base):
    """A single food entry inside a daily plan. `is_consumed` is freely
    toggleable (unlike task_instances.completed_at which is one-shot) —
    meal tracking is a low-ceremony checkbox, and users should be able to
    correct accidental ticks without consequence.
    """

    __tablename__ = "daily_meal_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    plan_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("daily_meal_plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Application-level CHECK: same six meal-slot literals as templates
    meal_slot: Mapped[str] = mapped_column(String, nullable=False)
    food_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("food_items.id", ondelete="RESTRICT"),
        nullable=False,
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    is_consumed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    consumed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    sort_order: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )

    plan: Mapped["DailyMealPlan"] = relationship(back_populates="items")
    food: Mapped["Food"] = relationship(lazy="selectin")
