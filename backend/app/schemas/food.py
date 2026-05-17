from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class FoodBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=50)
    serving_size: float = Field(gt=0)
    serving_unit: str = Field(min_length=1, max_length=20)
    calories: float = Field(ge=0)
    protein_g: float = Field(default=0, ge=0)
    carb_g: float = Field(default=0, ge=0)
    fat_g: float = Field(default=0, ge=0)
    fiber_g: float = Field(default=0, ge=0)
    gi_value: Optional[int] = Field(default=None, ge=0, le=200)
    notes: Optional[str] = Field(default=None, max_length=10000)
    is_active: bool = True


class FoodCreate(FoodBase):
    pass


class FoodUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=50)
    serving_size: Optional[float] = Field(default=None, gt=0)
    serving_unit: Optional[str] = Field(default=None, min_length=1, max_length=20)
    calories: Optional[float] = Field(default=None, ge=0)
    protein_g: Optional[float] = Field(default=None, ge=0)
    carb_g: Optional[float] = Field(default=None, ge=0)
    fat_g: Optional[float] = Field(default=None, ge=0)
    fiber_g: Optional[float] = Field(default=None, ge=0)
    gi_value: Optional[int] = Field(default=None, ge=0, le=200)
    notes: Optional[str] = Field(default=None, max_length=10000)
    is_active: Optional[bool] = None


class FoodRead(FoodBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
