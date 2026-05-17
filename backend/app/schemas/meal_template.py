from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.food import FoodRead

DayType = Literal["work", "training", "rest", "compound"]
MealSlot = Literal[
    "breakfast",
    "lunch",
    "dinner",
    "snack",
    "pre_workout",
    "post_workout",
]


# --------------------------------------------------------------------------- #
# MealTemplateItem schemas
# --------------------------------------------------------------------------- #


class MealTemplateItemBase(BaseModel):
    meal_slot: MealSlot
    food_id: int
    quantity: float = Field(gt=0)
    sort_order: int = Field(default=0, ge=0)


class MealTemplateItemCreate(MealTemplateItemBase):
    pass


class MealTemplateItemRead(BaseModel):
    """Read shape embeds the full Food so the frontend can render
    "200g rice (carb 45g)" without a second round-trip."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    meal_slot: MealSlot
    food: FoodRead
    quantity: float
    sort_order: int


# --------------------------------------------------------------------------- #
# MealTemplate schemas
# --------------------------------------------------------------------------- #


class MealTemplateBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    day_type: DayType
    description: Optional[str] = Field(default=None, max_length=10000)
    is_active: bool = True


class MealTemplateCreate(MealTemplateBase):
    items: list[MealTemplateItemCreate] = Field(default_factory=list)


class MealTemplateUpdate(BaseModel):
    """All fields optional. `items` semantics:
      - omitted → existing items untouched
      - `[]`    → all items removed
      - new list → wholesale replace
    """

    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    day_type: Optional[DayType] = None
    description: Optional[str] = Field(default=None, max_length=10000)
    is_active: Optional[bool] = None
    items: Optional[list[MealTemplateItemCreate]] = None


class MealTemplateRead(MealTemplateBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    items: list[MealTemplateItemRead]
    created_at: datetime
