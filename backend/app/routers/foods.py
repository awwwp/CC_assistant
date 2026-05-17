from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.deps import get_db
from app.repositories import FoodRepository
from app.schemas import FoodCreate, FoodRead, FoodUpdate

router = APIRouter(prefix="/api/foods", tags=["foods"])


@router.get("", response_model=list[FoodRead])
def list_foods(
    include_inactive: bool = Query(
        default=True,
        description="Include foods with is_active=False. Soft-deleted foods are always excluded.",
    ),
    db: Session = Depends(get_db),
):
    return FoodRepository(db).list_all(include_inactive=include_inactive)


@router.post("", response_model=FoodRead, status_code=status.HTTP_201_CREATED)
def create_food(data: FoodCreate, db: Session = Depends(get_db)):
    return FoodRepository(db).create(data)


@router.get("/{food_id}", response_model=FoodRead)
def get_food(food_id: int, db: Session = Depends(get_db)):
    food = FoodRepository(db).get(food_id)
    if food is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Food not found")
    return food


@router.patch("/{food_id}", response_model=FoodRead)
def update_food(food_id: int, data: FoodUpdate, db: Session = Depends(get_db)):
    repo = FoodRepository(db)
    food = repo.get(food_id)
    if food is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Food not found")
    return repo.update(food, data)


@router.delete("/{food_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_food(food_id: int, db: Session = Depends(get_db)):
    repo = FoodRepository(db)
    food = repo.get(food_id)
    if food is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Food not found")
    repo.soft_delete(food)
