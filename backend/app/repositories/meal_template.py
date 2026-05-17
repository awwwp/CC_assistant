from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Food, MealTemplate, MealTemplateItem
from app.schemas.meal_template import (
    MealTemplateCreate,
    MealTemplateItemCreate,
    MealTemplateUpdate,
)


class FoodNotFoundError(ValueError):
    """A template item references a food id that doesn't exist or is
    soft-deleted."""

    def __init__(self, missing_ids: list[int]):
        self.missing_ids = missing_ids
        super().__init__(
            f"Food IDs not found or deleted: {sorted(missing_ids)}"
        )


class MealTemplateRepository:
    """Repository for MealTemplate. Items are owned by the parent template:
    wholesale-replaced on update when the `items` field is provided, and
    cascade-deleted via the parent's CASCADE FK at the SQL level."""

    def __init__(self, db: Session):
        self.db = db

    def _base_query(self):
        return (
            select(MealTemplate)
            .where(MealTemplate.deleted_at.is_(None))
            .options(
                selectinload(MealTemplate.items).selectinload(
                    MealTemplateItem.food
                )
            )
        )

    def list_all(self) -> list[MealTemplate]:
        stmt = self._base_query().order_by(MealTemplate.id)
        return list(self.db.scalars(stmt).all())

    def get(self, template_id: int) -> Optional[MealTemplate]:
        stmt = self._base_query().where(MealTemplate.id == template_id)
        return self.db.scalar(stmt)

    def _verify_foods(self, item_data: list[MealTemplateItemCreate]) -> None:
        ids = list({item.food_id for item in item_data})
        if not ids:
            return
        stmt = select(Food.id).where(
            Food.id.in_(ids), Food.deleted_at.is_(None)
        )
        found = set(self.db.scalars(stmt).all())
        missing = set(ids) - found
        if missing:
            raise FoodNotFoundError(list(missing))

    def create(self, data: MealTemplateCreate) -> MealTemplate:
        self._verify_foods(data.items)
        template_fields = data.model_dump(exclude={"items"})
        template = MealTemplate(**template_fields)
        for item_data in data.items:
            template.items.append(MealTemplateItem(**item_data.model_dump()))
        self.db.add(template)
        self.db.commit()
        self.db.refresh(template)
        return template

    def update(
        self, template: MealTemplate, data: MealTemplateUpdate
    ) -> MealTemplate:
        provided = data.model_fields_set
        scalar_updates = data.model_dump(
            exclude_unset=True, exclude={"items"}
        )
        for field, value in scalar_updates.items():
            setattr(template, field, value)

        if "items" in provided:
            new_items = data.items or []
            self._verify_foods(new_items)
            # Clearing the list triggers delete-orphan on the existing
            # MealTemplateItem rows (cascade configured on the relationship).
            template.items.clear()
            for item_data in new_items:
                template.items.append(
                    MealTemplateItem(**item_data.model_dump())
                )

        self.db.commit()
        self.db.refresh(template)
        return template

    def soft_delete(self, template: MealTemplate) -> MealTemplate:
        template.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(template)
        return template
