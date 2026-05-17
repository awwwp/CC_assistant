from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Food
from app.schemas.food import FoodCreate, FoodUpdate


class FoodRepository:
    """Repository for Food. Enforces the soft-delete invariant.

    Note: `is_active=False` does NOT hide a food from the default list
    (only `deleted_at` does). is_active is a separate "in current rotation"
    flag the UI can use as a filter.
    """

    def __init__(self, db: Session):
        self.db = db

    def list_all(self, *, include_inactive: bool = True) -> list[Food]:
        stmt = select(Food).where(Food.deleted_at.is_(None))
        if not include_inactive:
            stmt = stmt.where(Food.is_active.is_(True))
        stmt = stmt.order_by(Food.name)
        return list(self.db.scalars(stmt).all())

    def get(self, food_id: int) -> Optional[Food]:
        stmt = select(Food).where(
            Food.id == food_id, Food.deleted_at.is_(None)
        )
        return self.db.scalar(stmt)

    def create(self, data: FoodCreate) -> Food:
        food = Food(**data.model_dump())
        self.db.add(food)
        self.db.commit()
        self.db.refresh(food)
        return food

    def update(self, food: Food, data: FoodUpdate) -> Food:
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(food, field, value)
        self.db.commit()
        self.db.refresh(food)
        return food

    def soft_delete(self, food: Food) -> Food:
        food.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(food)
        return food
