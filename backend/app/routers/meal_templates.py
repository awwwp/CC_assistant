from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.deps import get_db
from app.repositories import FoodNotFoundError, MealTemplateRepository
from app.schemas import MealTemplateCreate, MealTemplateRead, MealTemplateUpdate

router = APIRouter(prefix="/api/meal-templates", tags=["meal-templates"])


@router.get("", response_model=list[MealTemplateRead])
def list_templates(db: Session = Depends(get_db)):
    return MealTemplateRepository(db).list_all()


@router.post(
    "", response_model=MealTemplateRead, status_code=status.HTTP_201_CREATED
)
def create_template(data: MealTemplateCreate, db: Session = Depends(get_db)):
    try:
        return MealTemplateRepository(db).create(data)
    except FoodNotFoundError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{template_id}", response_model=MealTemplateRead)
def get_template(template_id: int, db: Session = Depends(get_db)):
    template = MealTemplateRepository(db).get(template_id)
    if template is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Template not found"
        )
    return template


@router.patch("/{template_id}", response_model=MealTemplateRead)
def update_template(
    template_id: int, data: MealTemplateUpdate, db: Session = Depends(get_db)
):
    repo = MealTemplateRepository(db)
    template = repo.get(template_id)
    if template is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Template not found"
        )
    try:
        return repo.update(template, data)
    except FoodNotFoundError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(template_id: int, db: Session = Depends(get_db)):
    repo = MealTemplateRepository(db)
    template = repo.get(template_id)
    if template is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Template not found"
        )
    repo.soft_delete(template)
