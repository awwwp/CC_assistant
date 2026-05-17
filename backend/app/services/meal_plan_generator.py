"""Auto-generate a DailyMealPlan from a MealTemplate.

Picks a template matching the day's inferred (or overridden) day_type,
copies its items into a new DailyMealPlan with `source='auto_from_template'`.
"""

from datetime import date
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    DailyMealItem,
    DailyMealPlan,
    MealTemplate,
    MealTemplateItem,
)
from app.schemas.meal_template import DayType
from app.services.day_type import infer_day_type


class PlanAlreadyExistsError(ValueError):
    """A plan already exists for the target date. Pass force=True to overwrite."""

    def __init__(self, target_date: date):
        self.target_date = target_date
        super().__init__(
            f"A daily plan already exists for {target_date}. "
            f"Pass force=true to regenerate (drops existing items)."
        )


class NoTemplateForDayTypeError(ValueError):
    """No active template matches the inferred day_type."""

    def __init__(self, day_type: str):
        self.day_type = day_type
        super().__init__(
            f"No active meal template found for day_type='{day_type}'. "
            f"Create one via POST /api/meal-templates first."
        )


class TemplateNotFoundError(ValueError):
    def __init__(self, template_id: int):
        self.template_id = template_id
        super().__init__(
            f"Meal template id={template_id} not found or deleted."
        )


class MealPlanGenerator:
    def __init__(self, db: Session):
        self.db = db

    def generate(
        self,
        target_date: date,
        *,
        force: bool = False,
        template_id: Optional[int] = None,
        day_type_override: Optional[DayType] = None,
    ) -> DailyMealPlan:
        # 1. Pre-check existing plan
        existing = self._get_plan_by_date(target_date)
        if existing is not None and not force:
            raise PlanAlreadyExistsError(target_date)

        # 2. Decide day_type
        day_type: str = day_type_override or infer_day_type(
            self.db, target_date
        )

        # 3. Pick template
        if template_id is not None:
            template = self._get_template(template_id)
            if template is None:
                raise TemplateNotFoundError(template_id)
        else:
            template = self._pick_template_for(day_type)
            if template is None:
                raise NoTemplateForDayTypeError(day_type)

        # 4. Drop existing if force
        if existing is not None:
            self.db.delete(existing)
            self.db.flush()

        # 5. Build new plan + items copied from template
        plan = DailyMealPlan(
            date=target_date,
            day_type=day_type,
            source="auto_from_template",
            template_id=template.id,
        )
        for t_item in template.items:
            plan.items.append(
                DailyMealItem(
                    meal_slot=t_item.meal_slot,
                    food_id=t_item.food_id,
                    quantity=t_item.quantity,
                    sort_order=t_item.sort_order,
                )
            )
        self.db.add(plan)
        self.db.commit()
        self.db.refresh(plan)
        return plan

    # ------------------------------------------------------------------ #

    def _get_plan_by_date(self, target_date: date) -> Optional[DailyMealPlan]:
        return self.db.scalar(
            select(DailyMealPlan).where(DailyMealPlan.date == target_date)
        )

    def _get_template(self, template_id: int) -> Optional[MealTemplate]:
        return self.db.scalar(
            select(MealTemplate)
            .where(
                MealTemplate.id == template_id,
                MealTemplate.deleted_at.is_(None),
            )
            .options(
                selectinload(MealTemplate.items).selectinload(
                    MealTemplateItem.food
                )
            )
        )

    def _pick_template_for(self, day_type: str) -> Optional[MealTemplate]:
        """Most recent active template whose day_type matches.

        Ties broken by `created_at DESC` then `id DESC`. If you want a
        specific template even when others match, pass `template_id` to
        `generate()` explicitly.
        """
        stmt = (
            select(MealTemplate)
            .where(
                MealTemplate.deleted_at.is_(None),
                MealTemplate.is_active.is_(True),
                MealTemplate.day_type == day_type,
            )
            .order_by(MealTemplate.created_at.desc(), MealTemplate.id.desc())
            .options(
                selectinload(MealTemplate.items).selectinload(
                    MealTemplateItem.food
                )
            )
        )
        return self.db.scalars(stmt).first()
