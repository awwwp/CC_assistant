from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.food import FoodRead
from app.schemas.meal_template import DayType, MealSlot

PlanSource = Literal["auto_from_template", "manual", "edited"]


# --------------------------------------------------------------------------- #
# DailyMealItem schemas
# --------------------------------------------------------------------------- #


class DailyMealItemBase(BaseModel):
    meal_slot: MealSlot
    food_id: int
    quantity: float = Field(gt=0)
    notes: Optional[str] = Field(default=None, max_length=10000)
    sort_order: int = Field(default=0, ge=0)


class DailyMealItemCreate(DailyMealItemBase):
    pass


class DailyMealItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meal_slot: MealSlot
    food: FoodRead
    quantity: float
    is_consumed: bool
    consumed_at: Optional[datetime]
    notes: Optional[str]
    sort_order: int


# --------------------------------------------------------------------------- #
# DailyMealPlan schemas
# --------------------------------------------------------------------------- #


class DailyPlanCreate(BaseModel):
    """Manually create a plan for a date. Use POST /api/daily-plans/generate
    instead when you want auto-generation from a template based on the
    inferred day_type."""

    date: date
    day_type: DayType
    template_id: Optional[int] = None
    notes: Optional[str] = Field(default=None, max_length=10000)
    items: list[DailyMealItemCreate] = Field(default_factory=list)


class DailyPlanUpdate(BaseModel):
    """All fields optional. `items` follows the same semantics as
    MealTemplate.items:
      - omitted → existing items untouched (incl. is_consumed state)
      - `[]`    → all items removed
      - new list → wholesale replace (drops is_consumed tracking)

    Patching a plan with source='auto_from_template' bumps it to 'edited'.
    """

    day_type: Optional[DayType] = None
    notes: Optional[str] = Field(default=None, max_length=10000)
    items: Optional[list[DailyMealItemCreate]] = None


class DailyPlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: date
    day_type: DayType
    source: PlanSource
    template_id: Optional[int]
    notes: Optional[str]
    items: list[DailyMealItemRead]
    created_at: datetime
    updated_at: datetime


# --------------------------------------------------------------------------- #
# Action request schemas
# --------------------------------------------------------------------------- #


class GenerateRequest(BaseModel):
    """Force=true: regenerate even if a plan exists for this date (drops the
    existing plan + items). Use carefully — manual edits are lost.
    template_id: pin a specific template instead of letting the generator
    pick based on inferred day_type.
    """

    force: bool = False
    template_id: Optional[int] = None
    day_type_override: Optional[DayType] = None


class ConsumeRequest(BaseModel):
    consumed: bool = True
