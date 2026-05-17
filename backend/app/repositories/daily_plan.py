from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    DailyMealItem,
    DailyMealPlan,
    Food,
    MealTemplate,
)
from app.repositories.meal_template import FoodNotFoundError
from app.schemas.daily_plan import (
    DailyMealItemCreate,
    DailyPlanCreate,
    DailyPlanUpdate,
)


class PlanDateConflictError(ValueError):
    """A plan already exists for this date and the caller is trying to
    create another. Suggest using PATCH or generate(force=True) instead."""

    def __init__(self, target_date: date):
        self.target_date = target_date
        super().__init__(f"A daily plan already exists for {target_date}.")


class TemplateMissingError(ValueError):
    """Referenced template_id does not exist or is soft-deleted."""

    def __init__(self, template_id: int):
        self.template_id = template_id
        super().__init__(
            f"Meal template id={template_id} not found or deleted."
        )


class DailyMealPlanRepository:
    """Repository for DailyMealPlan. Date is the natural key; the underlying
    `id` is for internal joins only (e.g. items.plan_id).

    Source field is auto-maintained by `update()`:
    'auto_from_template' → 'edited' on any patch. 'manual' stays 'manual'.
    """

    def __init__(self, db: Session):
        self.db = db

    def _base_query(self):
        return select(DailyMealPlan).options(
            selectinload(DailyMealPlan.items).selectinload(DailyMealItem.food),
            selectinload(DailyMealPlan.template),
        )

    def get_by_date(self, target_date: date) -> Optional[DailyMealPlan]:
        return self.db.scalar(
            self._base_query().where(DailyMealPlan.date == target_date)
        )

    def list_in_range(
        self, start: date, end: date
    ) -> list[DailyMealPlan]:
        stmt = (
            self._base_query()
            .where(DailyMealPlan.date.between(start, end))
            .order_by(DailyMealPlan.date)
        )
        return list(self.db.scalars(stmt).all())

    # ------------------------------------------------------------------ #
    # Validation helpers
    # ------------------------------------------------------------------ #

    def _verify_foods(self, items: list[DailyMealItemCreate]) -> None:
        ids = list({it.food_id for it in items})
        if not ids:
            return
        stmt = select(Food.id).where(
            Food.id.in_(ids), Food.deleted_at.is_(None)
        )
        found = set(self.db.scalars(stmt).all())
        missing = set(ids) - found
        if missing:
            raise FoodNotFoundError(list(missing))

    def _verify_template(self, template_id: Optional[int]) -> None:
        if template_id is None:
            return
        exists = self.db.scalar(
            select(MealTemplate.id).where(
                MealTemplate.id == template_id,
                MealTemplate.deleted_at.is_(None),
            )
        )
        if exists is None:
            raise TemplateMissingError(template_id)

    # ------------------------------------------------------------------ #
    # Mutations
    # ------------------------------------------------------------------ #

    def create_manual(self, data: DailyPlanCreate) -> DailyMealPlan:
        if self.get_by_date(data.date) is not None:
            raise PlanDateConflictError(data.date)
        self._verify_template(data.template_id)
        self._verify_foods(data.items)

        plan = DailyMealPlan(
            date=data.date,
            day_type=data.day_type,
            source="manual",
            template_id=data.template_id,
            notes=data.notes,
        )
        for item_data in data.items:
            plan.items.append(DailyMealItem(**item_data.model_dump()))
        self.db.add(plan)
        self.db.commit()
        self.db.refresh(plan)
        return plan

    def update(
        self, plan: DailyMealPlan, data: DailyPlanUpdate
    ) -> DailyMealPlan:
        provided = data.model_fields_set

        scalar_updates = data.model_dump(
            exclude_unset=True, exclude={"items"}
        )
        for field, value in scalar_updates.items():
            setattr(plan, field, value)

        if "items" in provided:
            new_items = data.items or []
            self._verify_foods(new_items)
            plan.items.clear()
            for item_data in new_items:
                plan.items.append(
                    DailyMealItem(**item_data.model_dump())
                )

        # Auto-bump source from 'auto_from_template' → 'edited' on any patch.
        if provided and plan.source == "auto_from_template":
            plan.source = "edited"

        self.db.commit()
        self.db.refresh(plan)
        return plan

    def delete(self, plan: DailyMealPlan) -> None:
        """Hard delete: plans are derivative (regenerable from template
        + day_type) so we don't soft-delete them per DESIGN.md §4.3."""
        self.db.delete(plan)
        self.db.commit()

    def mark_consumed(
        self, item: DailyMealItem, consumed: bool
    ) -> DailyMealItem:
        item.is_consumed = consumed
        item.consumed_at = datetime.now(timezone.utc) if consumed else None
        # Consumption tracking is intentionally NOT a "source-bumping" edit:
        # it's data about what happened, not a modification of the plan
        # itself, so source stays as 'auto_from_template' (etc.).
        self.db.commit()
        self.db.refresh(item)
        return item
