from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.deps import get_db
from app.repositories import (
    DailyMealPlanRepository,
    FoodNotFoundError,
    PlanDateConflictError,
    TemplateMissingError,
)
from app.schemas import (
    ConsumeRequest,
    DailyMealItemRead,
    DailyPlanCreate,
    DailyPlanRead,
    DailyPlanUpdate,
    GenerateRequest,
)
from app.services import (
    MealPlanGenerator,
    NoTemplateForDayTypeError,
    PlanAlreadyExistsError,
    TemplateNotFoundError,
)

router = APIRouter(prefix="/api/daily-plans", tags=["daily-plans"])


# --------------------------------------------------------------------------- #
# Plan CRUD
# --------------------------------------------------------------------------- #


@router.get("", response_model=list[DailyPlanRead])
def list_plans(
    start: date = Query(..., description="Inclusive start date (UTC)."),
    end: date = Query(..., description="Inclusive end date (UTC)."),
    db: Session = Depends(get_db),
):
    if start > end:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, detail="start must be <= end"
        )
    return DailyMealPlanRepository(db).list_in_range(start, end)


@router.post("", response_model=DailyPlanRead, status_code=status.HTTP_201_CREATED)
def create_manual_plan(data: DailyPlanCreate, db: Session = Depends(get_db)):
    """Manually create a plan with items. Use `/generate` instead when you
    want a template-derived plan based on inferred day_type."""
    repo = DailyMealPlanRepository(db)
    try:
        return repo.create_manual(data)
    except PlanDateConflictError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=str(e))
    except TemplateMissingError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))
    except FoodNotFoundError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post(
    "/generate",
    response_model=DailyPlanRead,
    status_code=status.HTTP_201_CREATED,
)
def generate_plan(
    target_date: date = Query(
        ..., alias="date", description="UTC date to generate the plan for."
    ),
    data: GenerateRequest = GenerateRequest(),
    db: Session = Depends(get_db),
):
    """Auto-generate a plan for `date` from a template matching the inferred
    day_type. Pass `force=true` in the body to overwrite an existing plan;
    pass `template_id` to pin a specific template; pass `day_type_override`
    to skip inference."""
    try:
        return MealPlanGenerator(db).generate(
            target_date,
            force=data.force,
            template_id=data.template_id,
            day_type_override=data.day_type_override,
        )
    except PlanAlreadyExistsError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=str(e))
    except NoTemplateForDayTypeError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))
    except TemplateNotFoundError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{plan_date}", response_model=DailyPlanRead)
def get_plan(plan_date: date, db: Session = Depends(get_db)):
    plan = DailyMealPlanRepository(db).get_by_date(plan_date)
    if plan is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Plan not found for this date"
        )
    return plan


@router.patch("/{plan_date}", response_model=DailyPlanRead)
def update_plan(
    plan_date: date, data: DailyPlanUpdate, db: Session = Depends(get_db)
):
    repo = DailyMealPlanRepository(db)
    plan = repo.get_by_date(plan_date)
    if plan is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Plan not found for this date"
        )
    try:
        return repo.update(plan, data)
    except FoodNotFoundError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete("/{plan_date}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan(plan_date: date, db: Session = Depends(get_db)):
    repo = DailyMealPlanRepository(db)
    plan = repo.get_by_date(plan_date)
    if plan is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Plan not found for this date"
        )
    repo.delete(plan)


# --------------------------------------------------------------------------- #
# Item consumption tracking
# --------------------------------------------------------------------------- #


@router.post(
    "/{plan_date}/items/{item_id}/consume", response_model=DailyMealItemRead
)
def consume_item(
    plan_date: date,
    item_id: int,
    data: ConsumeRequest = ConsumeRequest(),
    db: Session = Depends(get_db),
):
    """Toggle `is_consumed` on a single item. Body `{"consumed": false}`
    un-marks it (clears `consumed_at`). Unlike task-instance checkin, this
    operation is freely reversible — meal tracking is a low-ceremony flag.
    """
    repo = DailyMealPlanRepository(db)
    plan = repo.get_by_date(plan_date)
    if plan is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Plan not found for this date"
        )
    item = next((it for it in plan.items if it.id == item_id), None)
    if item is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            detail=f"Item id={item_id} not found in this plan",
        )
    return repo.mark_consumed(item, consumed=data.consumed)
